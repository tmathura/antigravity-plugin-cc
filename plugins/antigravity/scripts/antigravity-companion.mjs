#!/usr/bin/env node
// Changed from upstream codex-plugin-cc (Apache-2.0), through copilot-plugin-cc: ported from
// codex-companion.mjs for the agy CLI. Setup checks the agy version and the sign-in route in use, and offers
// no npm install, because agy has no npm package; there is no transfer subcommand. A review gets
// its context in the prompt or in patch files, its JSON is checked against the schema here, and a failed run gives
// no verdict. An empty scope starts no review. The shown target has only its label, with no exact branch name. A
// job summary skips heading and bold label lines. A resume stays in the mode of its task and never takes a
// review gate job; a background task is refused before it is queued when it cannot start; the worker claims its
// job under the state lock and never leaves it queued or running; cancel stops the companion and agy, keeps the
// pids until both stopped, and removes the run folder; the key is removed before a job is stored. Each
// saved pid has a mark that names its process, and cancel stops no other process on that pid.
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

import {
  assertCheckPlacement,
  assertTaskCanStart,
  DEFAULT_CONTINUE_PROMPT,
  findLatestTaskThread,
  getAgyAuthStatus,
  getAgyAvailability,
  getSessionRuntimeStatus,
  interruptPrintModeTurn,
  parseStructuredOutput,
  readOutputSchema,
  runPrintModeReview,
  runPrintModeTask,
  VALID_EFFORTS,
  validateReviewOutput
} from "./lib/antigravity.mjs";
import { cutRawText, parseArgs, splitRawArguments } from "./lib/args.mjs";
import { createTextFilePath, readStdinIfPiped, replaceApiKey, replaceCutApiKey, takeTextFile } from "./lib/fs.mjs";
import { collectReviewContext, resolveReviewTarget } from "./lib/git.mjs";
import {
  buildSingleJobSnapshot,
  buildStatusSnapshot,
  readStoredJob,
  resolveCancelableJob,
  resolveResultJob,
  sortJobsNewestFirst
} from "./lib/job-control.mjs";
import { binaryAvailable, markProcess, markSelf, terminateProcessTree } from "./lib/process.mjs";
import { interpolateTemplate, loadPromptTemplate } from "./lib/prompts.mjs";
import {
  renderCancelReport,
  renderJobStatusReport,
  renderNativeReviewResult,
  renderReviewResult,
  renderSetupReport,
  renderStatusReport,
  renderStoredJobResult,
  renderTaskResult
} from "./lib/render.mjs";
import {
  assertPluginDataPlacement,
  generateJobId,
  getConfig,
  hasPendingStop,
  listJobs,
  removeJobRunDir,
  resolveJobLogFile,
  resolveRunDir,
  setConfig,
  updateState,
  upsertJob,
  writeJobFile
} from "./lib/state.mjs";
import {
  appendLogLine,
  createJobLogFile,
  createJobProgressUpdater,
  createJobRecord,
  createProgressReporter,
  guardAgyStart,
  nowIso,
  reusedPidNote,
  runTrackedJob,
  SESSION_ID_ENV,
  STOP_GATE_RUN_ENV,
  stopJobProcesses,
  stopMarks
} from "./lib/tracked-jobs.mjs";
import { resolveWorkspaceRoot } from "./lib/workspace.mjs";

const ROOT_DIR = path.resolve(fileURLToPath(new URL("..", import.meta.url)));
const REVIEW_SCHEMA = path.join(ROOT_DIR, "schemas", "review-output.schema.json");
const DEFAULT_STATUS_WAIT_TIMEOUT_MS = 240000;
const DEFAULT_STATUS_POLL_INTERVAL_MS = 2000;
const MODEL_ALIASES = new Map();
const STOP_REVIEW_TASK_MARKER = "Run a stop-gate review of the previous Claude turn.";
const SIGN_IN_STEPS = {
  google: [
    "Run `!agy login`.",
    "Or use Application Default Credentials: set `AGY_ADC_AUTH=true`, and `GOOGLE_APPLICATION_CREDENTIALS` when the credential file is not in its default place.",
    "Or use an API key: set `modelProvider` to `gemini` in `~/.gemini/antigravity-cli/settings.json`, and set `GEMINI_API_KEY`."
  ],
  adc: [
    "Set up Application Default Credentials (`!gcloud auth application-default login`), or set `GOOGLE_APPLICATION_CREDENTIALS` to the full path of a credential file. `CLOUDSDK_CONFIG`, when it is set, must be a full path too. To use your Google account instead, unset `AGY_ADC_AUTH` and run `!agy login`."
  ],
  "api-key": [
    "Set `GEMINI_API_KEY` to a valid Gemini API key and restart Claude Code. To use your Google account instead, remove `modelProvider` from `~/.gemini/antigravity-cli/settings.json`, unset `AGY_ADC_AUTH` if it is set, and run `!agy login`."
  ]
};

function printUsage() {
  console.log(
    [
      "Usage:",
      "  node scripts/antigravity-companion.mjs setup [--enable-review-gate|--disable-review-gate] [--json]",
      "  node scripts/antigravity-companion.mjs review [--wait|--background] [--base <ref>] [--scope <auto|working-tree|branch>] [--model <model>] [--json]",
      "  node scripts/antigravity-companion.mjs adversarial-review [--wait|--background] [--base <ref>] [--scope <auto|working-tree|branch>] [--model <model>] [--json] [focus text]",
      "  node scripts/antigravity-companion.mjs task [--background] [--write] [--resume-last|--resume|--fresh] [--model <model>] [--effort <low|medium|high|xhigh>] [--prompt-file <file>] [--json] [prompt]",
      "  node scripts/antigravity-companion.mjs status [job-id] [--all] [--wait] [--timeout-ms <ms>] [--poll-interval-ms <ms>] [--json]",
      "  node scripts/antigravity-companion.mjs result [job-id] [--json]",
      "  node scripts/antigravity-companion.mjs task-resume-candidate [--json]",
      "  node scripts/antigravity-companion.mjs cancel [job-id] [--json]"
    ].join("\n")
  );
}

function outputResult(value, asJson) {
  if (asJson) {
    console.log(JSON.stringify(value, null, 2));
  } else {
    process.stdout.write(value);
  }
}

function outputCommandResult(payload, rendered, asJson) {
  outputResult(asJson ? payload : rendered, asJson);
}

// The slash commands pass the user's text in a file, because bash would run a "$(...)" in it.
function readRawArguments(argv) {
  if (argv.at(-2) === "--args-file") {
    return { before: argv.slice(0, -2), raw: takeTextFile(argv.at(-1)) };
  }
  return argv.length === 1 ? { before: [], raw: argv[0] } : { before: argv, raw: "" };
}

function parseCommandInput(argv, config = {}) {
  const { before, raw } = readRawArguments(argv);
  const parserConfig = {
    ...config,
    aliasMap: {
      C: "cwd",
      ...(config.aliasMap ?? {})
    }
  };
  const tokens = splitRawArguments(raw);
  const indexes = [];
  const first = parseArgs(before, parserConfig);
  const rest = parseArgs(tokens.map((token) => token.value), {
    ...parserConfig,
    // A focus text can name an option in quotes. A quoted value of an option is read before this check.
    isText: (index) => /["']/.test(raw[tokens[index].start]),
    onPositional: (index) => indexes.push(index)
  });
  return {
    options: { ...first.options, ...rest.options },
    positionals: [...first.positionals, ...rest.positionals],
    text: [...first.positionals, cutRawText(raw, tokens, indexes)].join(" ").trim()
  };
}

function resolveCommandCwd(options = {}) {
  return options.cwd ? path.resolve(process.cwd(), options.cwd) : process.cwd();
}

function resolveCommandWorkspace(options = {}) {
  return resolveWorkspaceRoot(resolveCommandCwd(options));
}

// A plugin data folder that is refused has no state; the agy check reports the refusal.
function isReviewGateEnabled(workspaceRoot) {
  try {
    return Boolean(getConfig(workspaceRoot).stopReviewGate);
  } catch {
    return false;
  }
}

async function buildSetupReport(cwd, actionsTaken = []) {
  const workspaceRoot = resolveWorkspaceRoot(cwd);
  // Not in cwd: a relative PATH entry would name a node in the folder of --cwd.
  const nodeStatus = binaryAvailable("node", ["--version"]);
  const agyStatus = await getAgyAvailability(cwd);
  const authStatus = await getAgyAuthStatus(cwd, { availability: agyStatus });
  const reviewGateEnabled = isReviewGateEnabled(workspaceRoot);

  const nextSteps = [];
  if (agyStatus.message && agyStatus.message !== agyStatus.detail) {
    nextSteps.push(agyStatus.message);
  }
  if (agyStatus.available && !authStatus.loggedIn && authStatus.requiresGoogleAuth !== null) {
    nextSteps.push(...SIGN_IN_STEPS[authStatus.authMethod]);
  }
  if (!reviewGateEnabled) {
    nextSteps.push("Optional: run `/antigravity:setup --enable-review-gate` to require a fresh review before stop.");
  }

  return {
    ready: nodeStatus.available && agyStatus.available && authStatus.loggedIn,
    node: { ...nodeStatus, detail: replaceCutApiKey(nodeStatus.detail) },
    agy: agyStatus,
    auth: authStatus,
    sessionRuntime: getSessionRuntimeStatus(),
    reviewGateEnabled,
    actionsTaken,
    nextSteps
  };
}

async function handleSetup(argv) {
  const { options } = parseCommandInput(argv, {
    valueOptions: ["cwd"],
    booleanOptions: ["json", "enable-review-gate", "disable-review-gate"]
  });

  if (options["enable-review-gate"] && options["disable-review-gate"]) {
    throw new Error("Choose either --enable-review-gate or --disable-review-gate.");
  }

  const cwd = resolveCommandCwd(options);
  const workspaceRoot = resolveCommandWorkspace(options);
  const actionsTaken = [];

  if (options["enable-review-gate"] || options["disable-review-gate"]) {
    // The report makes the same check, but only after the change is saved.
    assertCheckPlacement(workspaceRoot);
  }
  if (options["enable-review-gate"]) {
    setConfig(workspaceRoot, "stopReviewGate", true);
    actionsTaken.push(`Enabled the stop-time review gate for ${replaceApiKey(workspaceRoot)}.`);
  } else if (options["disable-review-gate"]) {
    setConfig(workspaceRoot, "stopReviewGate", false);
    actionsTaken.push(`Disabled the stop-time review gate for ${replaceApiKey(workspaceRoot)}.`);
  }

  const finalReport = await buildSetupReport(cwd, actionsTaken);
  outputResult(options.json ? finalReport : renderSetupReport(finalReport), options.json);
}

function normalizeReasoningEffort(effort) {
  if (effort == null) {
    return null;
  }
  const normalized = String(effort).trim().toLowerCase();
  if (!normalized) {
    return null;
  }
  if (!VALID_EFFORTS.includes(normalized)) {
    throw new Error(
      `Unsupported reasoning effort "${effort}". Use one of: ${VALID_EFFORTS.join(", ")}.`
    );
  }
  return normalized;
}

function normalizeRequestedModel(model) {
  if (model == null) {
    return null;
  }
  const normalized = String(model).trim();
  if (!normalized) {
    return null;
  }
  return replaceApiKey(MODEL_ALIASES.get(normalized.toLowerCase()) ?? normalized);
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function shorten(text, limit = 96) {
  const normalized = String(text ?? "").trim().replace(/\s+/g, " ");
  if (!normalized) {
    return "";
  }
  if (normalized.length <= limit) {
    return normalized;
  }
  return `${normalized.slice(0, limit - 3)}...`;
}

// A review often opens with a heading or a bold label, such as "## Review" or "**Findings**",
// which says nothing as a job summary. A bold line that ends like a sentence is a real summary.
function firstMeaningfulLine(text, fallback) {
  for (const value of String(text ?? "").split(/\r?\n/)) {
    const line = value.trim();
    // Headings, rules such as "---" and code fences.
    if (!line || /^#{1,6}(\s|$)/.test(line) || /^([-*_])(\s*\1){2,}$/.test(line) || /^(```|~~~)/.test(line)) {
      continue;
    }
    // Bold, also bold-italic such as "***Findings***".
    const bold = /^(\*\*\*?|___?)((?:(?!\1).)+)\1:?$/.exec(line)?.[2].trim();
    if (bold === undefined) {
      return line;
    }
    if (/[.!?]$/.test(bold)) {
      return bold;
    }
  }
  return fallback;
}

function buildReviewJobMetadata(reviewName, target) {
  return {
    kind: reviewName === "Adversarial Review" ? "adversarial-review" : "review",
    title: `Antigravity ${reviewName}`,
    summary: `${reviewName} ${target.label}`
  };
}

function buildNativeReviewPrompt(target, parts) {
  return interpolateTemplate(loadPromptTemplate(ROOT_DIR, "review"), {
    TARGET_LABEL: target.label,
    REVIEW_COLLECTION_GUIDANCE: parts.guidance,
    REVIEW_INPUT: parts.reviewInput
  });
}

function buildAdversarialReviewPrompt(target, focusText, schema, parts) {
  return interpolateTemplate(loadPromptTemplate(ROOT_DIR, "adversarial-review"), {
    TARGET_LABEL: target.label,
    USER_FOCUS: focusText || "No extra focus provided.",
    REVIEW_COLLECTION_GUIDANCE: parts.guidance,
    REVIEW_INPUT: parts.reviewInput,
    OUTPUT_SCHEMA: JSON.stringify(schema, null, 2)
  });
}

function validateNativeReviewRequest(focusText) {
  if (focusText) {
    throw new Error(
      `\`/antigravity:review\` does not support custom focus text. Retry with \`/antigravity:adversarial-review ${focusText}\` for focused review instructions.`
    );
  }
}

// The run's own error comes first; the stderr of agy is added unless the error already quotes it.
function describeRunFailure(result) {
  const message = result.error?.message ?? "";
  return message.includes(result.stderr) ? message : [message, result.stderr].filter(Boolean).join("\n");
}

async function executeReviewRun(request) {
  const { target, focusText, reviewName } = request;
  const context = collectReviewContext(request.cwd, target);
  if (context.fileCount === 0) {
    throw new Error(`Nothing to review: the ${target.label} is empty.`);
  }
  // The branch names in the target are the exact ones for git and can hold the API key, so only its label is shown.
  const shownTarget = { mode: target.mode, label: target.label, explicit: target.explicit };
  const isAdversarial = reviewName === "Adversarial Review";
  const schema = isAdversarial ? readOutputSchema(REVIEW_SCHEMA) : null;
  const result = await runPrintModeReview(context.repoRoot, {
    context,
    buildPrompt: (parts) =>
      isAdversarial ? buildAdversarialReviewPrompt(target, focusText, schema, parts) : buildNativeReviewPrompt(target, parts),
    runId: request.jobId,
    model: request.model,
    onProgress: request.onProgress,
    guardStart: guardAgyStart(request.workspaceRoot, request.jobId)
  });
  const failureMessage = describeRunFailure(result);
  const common = { threadId: result.threadId, turnId: result.turnId, jobTitle: buildReviewJobMetadata(reviewName, target).title, jobClass: "review", targetLabel: target.label };
  const renderMeta = { reviewLabel: reviewName, targetLabel: target.label, reasoningSummary: result.reasoningSummary };

  if (!isAdversarial) {
    return {
      ...common,
      exitStatus: result.status,
      payload: {
        review: reviewName,
        target: shownTarget,
        threadId: result.threadId,
        // agy has no separate review thread.
        sourceThreadId: result.threadId,
        antigravity: {
          status: result.status,
          stderr: failureMessage,
          stdout: result.reviewText,
          reasoning: result.reasoningSummary
        }
      },
      rendered: renderNativeReviewResult({ status: result.status, stdout: result.reviewText, stderr: failureMessage }, renderMeta),
      summary:
        result.status === 0
          ? firstMeaningfulLine(result.reviewText, `${reviewName} completed.`)
          : firstMeaningfulLine(failureMessage, `${reviewName} failed.`)
    };
  }

  let parsed = parseStructuredOutput(result.reviewText, {
    status: result.status,
    failureMessage: failureMessage || "Antigravity ended without an answer, so the review has no verdict. Run the review again."
  });
  // A failed or stopped run failed, even if it sent JSON first. Codex enforced the schema; here an
  // answer of the wrong shape fails the job like broken JSON.
  let reviewError = parsed.parseError;
  if (result.status !== 0) {
    reviewError = failureMessage;
  } else if (!reviewError) {
    const schemaError = validateReviewOutput(parsed.parsed, schema);
    reviewError = schemaError && `The JSON does not match the review schema: ${schemaError}`;
  }
  if (reviewError !== parsed.parseError) {
    parsed = { ...parsed, parsed: null, parseError: reviewError };
  }
  return {
    ...common,
    exitStatus: parsed.parseError ? 1 : 0,
    payload: {
      review: reviewName,
      target: shownTarget,
      threadId: result.threadId,
      context: {
        repoRoot: context.repoRoot,
        branch: context.branch,
        summary: context.summary
      },
      antigravity: {
        status: result.status,
        stderr: result.stderr,
        stdout: result.reviewText,
        reasoning: result.reasoningSummary
      },
      result: parsed.parsed,
      rawOutput: parsed.rawOutput,
      parseError: parsed.parseError,
      reasoningSummary: result.reasoningSummary
    },
    rendered: renderReviewResult(parsed, renderMeta),
    summary: parsed.parsed?.summary ?? parsed.parseError
  };
}

function isActiveJobStatus(status) {
  return status === "queued" || status === "running";
}

function getCurrentClaudeSessionId() {
  return process.env[SESSION_ID_ENV] ?? null;
}

function filterJobsForCurrentClaudeSession(jobs) {
  const sessionId = getCurrentClaudeSessionId();
  if (!sessionId) {
    return jobs;
  }
  return jobs.filter((job) => job.sessionId === sessionId);
}

// A session stays in the agy home of the mode that made it, so a resume only picks a task of the
// same mode. Without a mode, any finished task counts.
function findLatestResumableTaskJob(jobs, write = null) {
  return (
    jobs.find(
      (job) =>
        job.jobClass === "task" &&
        !job.stopGateRunId &&
        job.threadId &&
        job.status !== "queued" &&
        job.status !== "running" &&
        !hasPendingStop(job) &&
        (write === null || Boolean(job.write) === write)
    ) ?? null
  );
}

async function waitForSingleJobSnapshot(cwd, reference, options = {}) {
  const timeoutMs = Math.max(0, Number(options.timeoutMs) || DEFAULT_STATUS_WAIT_TIMEOUT_MS);
  const pollIntervalMs = Math.max(100, Number(options.pollIntervalMs) || DEFAULT_STATUS_POLL_INTERVAL_MS);
  const deadline = Date.now() + timeoutMs;
  let snapshot = buildSingleJobSnapshot(cwd, reference);

  while (isActiveJobStatus(snapshot.job.status) && Date.now() < deadline) {
    await sleep(Math.min(pollIntervalMs, Math.max(0, deadline - Date.now())));
    snapshot = buildSingleJobSnapshot(cwd, reference);
  }

  return {
    ...snapshot,
    waitTimedOut: isActiveJobStatus(snapshot.job.status),
    timeoutMs
  };
}

async function resolveLatestTrackedTaskThread(cwd, options = {}) {
  const workspaceRoot = resolveWorkspaceRoot(cwd);
  const sessionId = getCurrentClaudeSessionId();
  const jobs = sortJobsNewestFirst(listJobs(workspaceRoot)).filter((job) => job.id !== options.excludeJobId);
  const visibleJobs = filterJobsForCurrentClaudeSession(jobs);
  // A cancelled task whose processes may still run counts too: a resume would share its session.
  const activeTask = visibleJobs.find(
    (job) =>
      job.jobClass === "task" &&
      !job.stopGateRunId &&
      (job.status === "queued" || job.status === "running" || hasPendingStop(job))
  );
  if (activeTask) {
    throw new Error(`Task ${activeTask.id} is still running. Use /antigravity:status before continuing it.`);
  }

  const trackedTask = findLatestResumableTaskJob(visibleJobs, Boolean(options.write));
  if (trackedTask) {
    return { id: trackedTask.threadId };
  }

  if (sessionId) {
    return null;
  }

  return findLatestTaskThread(workspaceRoot, { write: options.write });
}

function isStopGateRun() {
  return Boolean(process.env[STOP_GATE_RUN_ENV]);
}

// The files in this folder go to agy, so it can only be the one that the review gate made for this run.
function resolveContextDir(cwd, workspaceRoot, value) {
  if (!value) {
    return null;
  }
  if (!isStopGateRun()) {
    throw new Error("--context-dir is only for the review gate.");
  }
  const allowed = path.join(resolveRunDir(process.env[STOP_GATE_RUN_ENV]), "context");
  assertPluginDataPlacement(workspaceRoot, allowed);
  const contextDir = fs.realpathSync.native(path.resolve(cwd, value));
  const relative = path.relative(fs.realpathSync.native(allowed), contextDir);
  if (relative.split(path.sep)[0] === ".." || path.isAbsolute(relative)) {
    throw new Error("--context-dir is not in the context folder of this review gate run.");
  }
  return contextDir;
}

async function executeTaskRun(request) {
  const workspaceRoot = resolveWorkspaceRoot(request.cwd);

  const taskMetadata = buildTaskRunMetadata({
    prompt: request.prompt,
    resumeLast: request.resumeLast
  });

  let resumeThreadId = null;
  if (request.resumeLast) {
    const latestThread = await resolveLatestTrackedTaskThread(workspaceRoot, {
      excludeJobId: request.jobId,
      write: request.write
    });
    if (!latestThread) {
      throw new Error(
        `No previous Antigravity task thread was found for this repository. A ${request.write ? "--write" : "read-only"} task resumes only a ${request.write ? "--write" : "read-only"} task; use --fresh to start a new task.`
      );
    }
    resumeThreadId = latestThread.id;
  }

  if (!request.prompt && !resumeThreadId) {
    throw new Error("Provide a prompt, a prompt file, piped stdin, or use --resume-last.");
  }

  const result = await runPrintModeTask(workspaceRoot, {
    runId: request.jobId,
    conversationId: resumeThreadId,
    prompt: request.prompt,
    defaultPrompt: resumeThreadId ? DEFAULT_CONTINUE_PROMPT : "",
    model: request.model,
    effort: request.effort,
    write: Boolean(request.write),
    gate: isStopGateRun(),
    contextDir: request.contextDir,
    onProgress: request.onProgress,
    guardStart: guardAgyStart(workspaceRoot, request.jobId)
  });

  const rawOutput = typeof result.finalMessage === "string" ? result.finalMessage : "";
  const failureMessage = describeRunFailure(result);
  // A run can fail after agy answered, for example when a read-only run starts a write tool, and
  // the answer alone would read like a success.
  const failureNote =
    result.status !== 0 && rawOutput ? `\nThe Antigravity run failed${failureMessage ? `: ${failureMessage}` : "."}\n` : "";
  const rendered =
    renderTaskResult(
      {
        rawOutput,
        failureMessage,
        reasoningSummary: result.reasoningSummary
      },
      {
        title: taskMetadata.title,
        jobId: request.jobId ?? null,
        write: Boolean(request.write)
      }
    ) + failureNote;
  const payload = {
    status: result.status,
    threadId: result.threadId,
    rawOutput,
    failureMessage:
      result.status !== 0
        ? failureMessage || "Antigravity reported a failed run."
        : null,
    touchedFiles: result.touchedFiles,
    reasoningSummary: result.reasoningSummary
  };

  return {
    exitStatus: result.status,
    threadId: result.threadId,
    turnId: result.turnId,
    payload,
    rendered,
    summary: firstMeaningfulLine(rawOutput, firstMeaningfulLine(failureMessage, `${taskMetadata.title} finished.`)),
    jobTitle: taskMetadata.title,
    jobClass: "task",
    write: Boolean(request.write)
  };
}

function createCompanionJob({ prefix, kind, title, workspaceRoot, jobClass, summary, write = false }) {
  const id = generateJobId(prefix);
  return createJobRecord({
    id,
    kind,
    kindLabel: jobClass === "task" ? "rescue" : kind,
    title,
    workspaceRoot,
    jobClass,
    summary,
    write,
    runDir: resolveRunDir(id)
  });
}

function createTrackedProgress(job, options = {}) {
  const logFile = options.logFile ?? createJobLogFile(job.workspaceRoot, job.id, job.title);
  return {
    logFile,
    progress: createProgressReporter({
      stderr: Boolean(options.stderr),
      logFile,
      onEvent: createJobProgressUpdater(job.workspaceRoot, job.id)
    })
  };
}

function buildTaskRunMetadata({ prompt, resumeLast = false }) {
  if (!resumeLast && String(prompt ?? "").includes(STOP_REVIEW_TASK_MARKER)) {
    return {
      title: "Antigravity Stop Gate Review",
      summary: "Stop-gate review of previous Claude turn"
    };
  }

  const title = resumeLast ? "Antigravity Resume" : "Antigravity Task";
  const fallbackSummary = resumeLast ? DEFAULT_CONTINUE_PROMPT : "Task";
  return {
    title,
    summary: shorten(prompt || fallbackSummary)
  };
}

function renderQueuedTaskLaunch(payload) {
  return `${payload.title} started in the background as ${payload.jobId}. Check /antigravity:status ${payload.jobId} for progress.\n`;
}

function buildTaskJob(workspaceRoot, taskMetadata, write) {
  return createCompanionJob({
    prefix: "task",
    kind: "task",
    title: taskMetadata.title,
    workspaceRoot,
    jobClass: "task",
    summary: taskMetadata.summary,
    write
  });
}

function buildTaskRequest({ cwd, model, effort, prompt, write, resumeLast, jobId, contextDir }) {
  return {
    cwd,
    model,
    effort,
    prompt,
    write,
    resumeLast,
    jobId,
    contextDir
  };
}

function readTaskPrompt(cwd, options, positionals) {
  if (options["prompt-file"]) {
    return takeTextFile(path.resolve(cwd, options["prompt-file"]));
  }

  const positionalPrompt = positionals.join(" ");
  return positionalPrompt || readStdinIfPiped();
}

function requireTaskRequest(prompt, resumeLast) {
  if (!prompt && !resumeLast) {
    throw new Error("Provide a prompt, a prompt file, piped stdin, or use --resume-last.");
  }
}

function spawnDetachedTaskWorker(cwd, jobId) {
  const scriptPath = path.join(ROOT_DIR, "scripts", "antigravity-companion.mjs");
  const child = spawn(process.execPath, [scriptPath, "task-worker", "--cwd", cwd, "--job-id", jobId], {
    cwd,
    env: process.env,
    detached: true,
    stdio: "ignore",
    windowsHide: true
  });
  child.unref();
  return child;
}

// The record is written before the worker starts, because a worker that finds no record exits and the
// job would stay queued. The worker can claim and even finish the job before its pid is saved here, so
// the pid is saved only while the job is still queued.
export async function enqueueBackgroundTask(cwd, job, request, options = {}) {
  const spawnWorker = options.spawnWorkerImpl ?? spawnDetachedTaskWorker;
  const { logFile } = createTrackedProgress(job);
  appendLogLine(logFile, "Queued for background execution.");

  const queuedRecord = {
    ...job,
    status: "queued",
    phase: "queued",
    pid: null,
    logFile,
    request
  };
  writeJobFile(job.workspaceRoot, job.id, queuedRecord);
  upsertJob(job.workspaceRoot, queuedRecord);

  let startError = null;
  let child = null;
  try {
    child = spawnWorker(cwd, job.id);
    if (!child.pid) {
      startError = await new Promise((resolve) => child.once("error", resolve));
    }
  } catch (error) {
    startError = error;
  }

  const errorMessage = startError
    ? `The background worker could not start: ${startError instanceof Error ? startError.message : String(startError)}`
    : null;
  const patch = errorMessage
    ? { status: "failed", phase: "failed", pid: null, errorMessage, completedAt: nowIso() }
    : { pid: child.pid, pidMark: markProcess(child.pid) };
  try {
    updateState(job.workspaceRoot, (state) => {
      const index = state.jobs.findIndex((entry) => entry.id === job.id);
      if (index === -1 || state.jobs[index].status !== "queued") {
        return;
      }
      writeJobFile(job.workspaceRoot, job.id, { ...queuedRecord, ...patch });
      state.jobs[index] = { ...state.jobs[index], ...patch, updatedAt: nowIso() };
    });
  } catch (saveError) {
    // A started worker runs the queued job and saves its own pid when it claims it, so the launch
    // still counts; only a worker that never started must be reported.
    if (!errorMessage) {
      try {
        appendLogLine(logFile, `Could not save the worker pid: ${saveError.message}`);
      } catch {
        // The log can fail with the state; the launch has still happened.
      }
    } else {
      throw new Error(`${errorMessage} The job could not be marked failed either: ${saveError.message}`);
    }
  }
  if (errorMessage) {
    appendLogLine(logFile, errorMessage);
    throw new Error(errorMessage);
  }

  return {
    payload: {
      jobId: job.id,
      status: "queued",
      title: job.title,
      summary: job.summary,
      logFile
    },
    logFile
  };
}

async function runForegroundCommand(job, runner, options = {}) {
  const { logFile, progress } = createTrackedProgress(job, {
    logFile: options.logFile,
    stderr: !options.json
  });
  const execution = await runTrackedJob(job, () => runner(progress), { logFile });
  outputResult(options.json ? execution.payload : execution.rendered, options.json);
  if (execution.exitStatus !== 0) {
    process.exitCode = execution.exitStatus;
  }
  return execution;
}

async function handleReviewCommand(argv, config) {
  const { options, text: focusText } = parseCommandInput(argv, {
    valueOptions: ["base", "scope", "model", "cwd"],
    booleanOptions: ["json", "background", "wait"],
    aliasMap: {
      m: "model"
    }
  });

  const cwd = resolveCommandCwd(options);
  const workspaceRoot = resolveCommandWorkspace(options);
  const target = resolveReviewTarget(cwd, {
    base: options.base,
    scope: options.scope
  });

  config.validateRequest?.(focusText);
  const job = createCompanionJob({
    prefix: "review",
    ...buildReviewJobMetadata(config.reviewName, target),
    workspaceRoot,
    jobClass: "review"
  });
  await runForegroundCommand(
    job,
    (progress) =>
      executeReviewRun({
        cwd,
        target,
        model: options.model,
        focusText,
        reviewName: config.reviewName,
        workspaceRoot,
        jobId: job.id,
        onProgress: progress
      }),
    { json: options.json }
  );
}

async function handleTask(argv) {
  // A lone prompt is not split: a "--write" in its text must not give a read-only task write access.
  const isLonePrompt = argv.length === 1 && /\s/.test(argv[0].trim());
  const { options, positionals } = parseCommandInput(isLonePrompt ? ["--", argv[0]] : argv, {
    // --context-dir is internal: the review gate passes the folder with its context files.
    valueOptions: ["model", "effort", "cwd", "prompt-file", "context-dir"],
    booleanOptions: ["json", "write", "resume-last", "resume", "fresh", "background"],
    aliasMap: {
      m: "model"
    }
  });

  const cwd = resolveCommandCwd(options);
  const workspaceRoot = resolveCommandWorkspace(options);
  const model = normalizeRequestedModel(options.model);
  const effort = normalizeReasoningEffort(options.effort);
  // Before the job is made, because its record holds the prompt.
  const prompt = replaceApiKey(readTaskPrompt(cwd, options, positionals));

  const resumeLast = Boolean(options["resume-last"] || options.resume);
  const fresh = Boolean(options.fresh);
  if (resumeLast && fresh) {
    throw new Error("Choose either --resume/--resume-last or --fresh.");
  }
  const write = Boolean(options.write);
  const contextDir = resolveContextDir(cwd, workspaceRoot, options["context-dir"]);
  const taskMetadata = buildTaskRunMetadata({
    prompt,
    resumeLast
  });

  if (options.background) {
    requireTaskRequest(prompt, resumeLast);
    await assertTaskCanStart(cwd, prompt || DEFAULT_CONTINUE_PROMPT);

    const job = buildTaskJob(workspaceRoot, taskMetadata, write);
    const request = buildTaskRequest({
      cwd,
      model,
      effort,
      prompt,
      write,
      resumeLast,
      jobId: job.id,
      contextDir
    });
    const { payload } = await enqueueBackgroundTask(cwd, job, request);
    outputCommandResult(payload, renderQueuedTaskLaunch(payload), options.json);
    return;
  }

  const job = buildTaskJob(workspaceRoot, taskMetadata, write);
  await runForegroundCommand(
    job,
    (progress) =>
      executeTaskRun({
        cwd,
        model,
        effort,
        prompt,
        write,
        resumeLast,
        jobId: job.id,
        contextDir,
        onProgress: progress
      }),
    { json: options.json }
  );
}

async function handleTaskWorker(argv) {
  const { options } = parseCommandInput(argv, {
    valueOptions: ["cwd", "job-id"]
  });

  if (!options["job-id"]) {
    throw new Error("Missing required --job-id for task-worker.");
  }

  const workspaceRoot = resolveCommandWorkspace(options);
  const jobId = options["job-id"];
  try {
    await runClaimedTask(workspaceRoot, jobId);
  } catch (error) {
    failWorkerJob(workspaceRoot, jobId, error);
    throw error;
  }
  // The run's final status write can fail and be logged only; the job must not stay running.
  failWorkerJob(workspaceRoot, jobId, new Error("its final status could not be saved; the job log has its output"));
}

async function runClaimedTask(workspaceRoot, jobId) {
  const storedJob = readStoredJob(workspaceRoot, jobId);
  if (!storedJob) {
    throw new Error(`No stored job found for ${jobId}.`);
  }

  const request = storedJob.request;
  if (!request || typeof request !== "object") {
    throw new Error(`Stored job ${jobId} is missing its task request payload.`);
  }

  const logFile = resolveJobLogFile(workspaceRoot, jobId);
  // A cancel and this claim both change the job under the state lock, so only one of them wins.
  let claimed = false;
  updateState(workspaceRoot, (state) => {
    const index = state.jobs.findIndex((job) => job.id === jobId);
    if (index === -1 || state.jobs[index].status !== "queued") {
      return;
    }
    state.jobs[index] = {
      ...state.jobs[index],
      status: "running",
      pid: process.pid,
      pidMark: markSelf(),
      updatedAt: nowIso()
    };
    claimed = true;
  });
  if (!claimed) {
    appendLogLine(logFile, "Not started: the job was cancelled or removed before its worker claimed it.");
    return;
  }

  const { progress } = createTrackedProgress({ ...storedJob, workspaceRoot }, { logFile });
  await runTrackedJob(
    {
      ...storedJob,
      workspaceRoot,
      logFile
    },
    () =>
      executeTaskRun({
        ...request,
        onProgress: progress
      }),
    { logFile }
  );
}

// The worker's output goes nowhere, and nothing else watches it. A worker that stops early must not
// leave its job queued or running, but a cancel or a finished run stays as it is.
function failWorkerJob(workspaceRoot, jobId, error) {
  const errorMessage = replaceApiKey(`The background worker stopped: ${error instanceof Error ? error.message : String(error)}`);
  try {
    updateJobRecord(workspaceRoot, jobId, (job) =>
      job?.status === "queued" || (job?.status === "running" && job.pid === process.pid)
        ? {
            ...job,
            status: "failed",
            phase: "failed",
            pid: null,
            agyPid: error?.agyStillRunning ? job.agyPid : null,
            errorMessage,
            completedAt: nowIso()
          }
        : null
    );
  } catch {
    // The job stays active; /antigravity:cancel still clears it.
  }
}

async function handleStatus(argv) {
  const { options, positionals } = parseCommandInput(argv, {
    valueOptions: ["cwd", "timeout-ms", "poll-interval-ms"],
    booleanOptions: ["json", "all", "wait"]
  });

  const cwd = resolveCommandCwd(options);
  const reference = positionals[0] ?? "";
  if (reference) {
    const snapshot = options.wait
      ? await waitForSingleJobSnapshot(cwd, reference, {
          timeoutMs: options["timeout-ms"],
          pollIntervalMs: options["poll-interval-ms"]
        })
      : buildSingleJobSnapshot(cwd, reference);
    outputCommandResult(snapshot, renderJobStatusReport(snapshot.job), options.json);
    return;
  }

  if (options.wait) {
    throw new Error("`status --wait` requires a job id.");
  }

  const report = buildStatusSnapshot(cwd, { all: options.all });
  outputCommandResult(report, renderStatusReport(report), options.json);
}

function handleResult(argv) {
  const { options, positionals } = parseCommandInput(argv, {
    valueOptions: ["cwd"],
    booleanOptions: ["json"]
  });

  const cwd = resolveCommandCwd(options);
  const reference = positionals[0] ?? "";
  const { workspaceRoot, job: selected } = resolveResultJob(cwd, reference);
  let job = selected;
  let storedJob = null;
  try {
    storedJob = readStoredJob(workspaceRoot, job.id);
  } catch (error) {
    const note = `The job file cannot be read: ${error.message}\nThe job log can still have the output: ${resolveJobLogFile(workspaceRoot, job.id)}`;
    job = { ...job, errorMessage: [job.errorMessage, note].filter(Boolean).join("\n") };
  }
  const payload = {
    job,
    storedJob
  };

  outputCommandResult(payload, renderStoredJobResult(job, storedJob), options.json);
}

function handleTaskResumeCandidate(argv) {
  const { options } = parseCommandInput(argv, {
    valueOptions: ["cwd"],
    booleanOptions: ["json"]
  });

  const workspaceRoot = resolveCommandWorkspace(options);
  const sessionId = getCurrentClaudeSessionId();
  const jobs = filterJobsForCurrentClaudeSession(sortJobsNewestFirst(listJobs(workspaceRoot)));
  // The mode of the next run is not known yet, so any mode counts; the caller sees which one it is.
  const candidate = findLatestResumableTaskJob(jobs);

  const payload = {
    available: Boolean(candidate),
    sessionId,
    candidate:
      candidate == null
        ? null
        : {
            id: candidate.id,
            status: candidate.status,
            title: candidate.title ?? null,
            summary: candidate.summary ?? null,
            threadId: candidate.threadId,
            write: Boolean(candidate.write),
            completedAt: candidate.completedAt ?? null,
            updatedAt: candidate.updatedAt ?? null
          }
  };

  const rendered = candidate
    ? `Resumable task found: ${candidate.id} (${candidate.status}).\n`
    : "No resumable task found for this session.\n";
  outputCommandResult(payload, rendered, options.json);
}

function readStoredJobOrEmpty(workspaceRoot, jobId) {
  try {
    return readStoredJob(workspaceRoot, jobId) ?? {};
  } catch {
    return {};
  }
}

// Changes the job record and its state entry in one locked step. The state entry decides, so a job file
// that cannot be written, such as on a full disk, must not keep a cancel from stopping the job.
function updateJobRecord(workspaceRoot, jobId, change) {
  updateState(workspaceRoot, (state) => {
    const index = state.jobs.findIndex((job) => job.id === jobId);
    const next = change(index === -1 ? null : state.jobs[index]);
    if (next) {
      try {
        writeJobFile(workspaceRoot, jobId, { ...readStoredJobOrEmpty(workspaceRoot, jobId), ...next });
      } catch {
        // The state entry has the status and the pids.
      }
      state.jobs[index] = { ...next, updatedAt: nowIso() };
    }
  });
}

// The job is marked cancelled and its pids are read in one locked step, as the worker claim and the
// agy start use the same lock: a job either started before this step, and its pids are stopped, or
// finds itself cancelled and never starts. The signals come only after the lock is released. The pids
// stay in the record until every signal is sent, so a cancel that fails or is stopped can run again.
// `overrideFailed` is for the Stop gate only: a job whose companion the gate stopped can save itself as
// failed first, and the gate's stop is still what ended it.
export async function cancelJob(workspaceRoot, jobId, options = {}) {
  const terminate = options.terminateImpl ?? terminateProcessTree;
  const reason = options.reason ?? "Cancelled by user.";
  const completedAt = nowIso();
  const cancels = (status) => isActiveJobStatus(status) || (options.overrideFailed && status === "failed");
  let cancelled = null;
  updateJobRecord(workspaceRoot, jobId, (current) => {
    if (!current || !(cancels(current.status) || hasPendingStop(current))) {
      throw new Error(
        current
          ? `Job ${jobId} is already ${current.status}, so there is nothing to cancel.`
          : `No job found for "${jobId}". Run /antigravity:status to list known jobs.`
      );
    }
    // A finished job whose stop did not finish keeps its outcome; only its processes are stopped.
    cancelled = {
      ...current,
      ...stopMarks(current),
      ...(cancels(current.status)
        ? {
            status: "cancelled",
            phase: "cancelled",
            completedAt,
            cancelledAt: completedAt,
            errorMessage: reason
          }
        : {})
    };
    return cancelled;
  });

  const interrupt = interruptPrintModeTurn();
  const { keys, outcomes } = await stopJobProcesses(cancelled, async (key) =>
    terminate(cancelled[key], { mark: cancelled[`${key}Mark`] })
  );
  // The pids are cleared only after all stops: the wait for the state lock blocks, and on Windows it
  // would hold back the agy stop. A pid that has exited and left only children is cleared too, because
  // keeping it would only block a resume.
  const done = keys.filter((_, index) => outcomes[index].status === "fulfilled" || outcomes[index].reason?.orphans);
  const notes = keys.filter((_, index) => outcomes[index].value?.reused).map((key) => reusedPidNote(cancelled[key]));
  const errorMessage =
    notes.length > 0 ? [cancelled.errorMessage, ...notes].filter(Boolean).join(" ") : cancelled.errorMessage;
  let clearError = null;
  try {
    if (done.length > 0) {
      updateJobRecord(workspaceRoot, jobId, (current) => {
        const cleared = done.filter((key) => current?.[key] === cancelled[key]);
        return cleared.length > 0
          ? { ...current, ...Object.fromEntries(cleared.map((key) => [key, null])), ...(notes.length > 0 ? { errorMessage } : {}) }
          : null;
      });
    }
  } catch (error) {
    clearError = error;
  }
  const log = (message) => {
    try {
      appendLogLine(resolveJobLogFile(workspaceRoot, jobId), message);
    } catch {
      // The log is only a record; the processes are what matter.
    }
  };
  log(reason);
  // A new cancel signals the job's own pids. A stored pid that is still alive fails its own stop
  // without `orphans`, which asks for the retry below; one that is gone needs nothing. So a stop that
  // left only the job's other pid is covered by that pid's own stop. Any other child whose parent has
  // exited is out of a new cancel's reach.
  const stored = [cancelled.pid, cancelled.agyPid];
  const untracked = (reason) => (reason?.orphans ? reason.stillRunning.filter((pid) => !stored.includes(pid)) : []);
  const failures = outcomes
    .flatMap(({ status, reason }) => {
      if (status === "fulfilled") {
        return clearError ? [clearError] : [];
      }
      if (!clearError || !reason?.orphans) {
        return [reason];
      }
      // The record keeps the pid, so a retry is needed to clear it; the children are still named.
      return [
        Object.assign(new Error(`${reason.message}\nThe job record could not be updated: ${clearError.message}`), {
          orphans: true,
          stillRunning: reason.stillRunning,
          retry: true
        })
      ];
    })
    // One failed update can stand for both stops, but it is named once.
    .filter((reason, index, all) => reason !== clearError || all.indexOf(reason) === index)
    .filter((reason) => !reason?.orphans || reason.retry || untracked(reason).length > 0);
  if (failures.length > 0) {
    const parts = [
      `Job ${jobId} is ${cancelled.status}, but a process could not be stopped (${failures.map((reason) => reason?.message ?? String(reason ?? "no error detail")).join("; ")}).`
    ];
    const orphans = [...new Set(failures.flatMap(untracked))];
    if (orphans.length === 1) {
      parts.push(
        `The parent of PID ${orphans[0]} has exited, so a new cancel cannot reach it. If Task Manager still shows it as an agy process, end it there.`
      );
    } else if (orphans.length > 1) {
      parts.push(
        `The parents of ${orphans.map((pid) => `PID ${pid}`).join(", ")} have exited, so a new cancel cannot reach them. If Task Manager still shows them as agy processes, end them there.`
      );
    }
    if (failures.some((reason) => !reason?.orphans || reason.retry)) {
      parts.push(`Run /antigravity:cancel ${jobId} again.`);
    }
    throw new Error(parts.join(" "));
  }
  // A killed companion cannot remove the folder of its run. Pruning tries again when this fails.
  try {
    removeJobRunDir(workspaceRoot, jobId);
    updateJobRecord(workspaceRoot, jobId, (current) => (current?.runDir ? { ...current, runDir: null } : null));
  } catch (error) {
    log(`The run folder could not be removed: ${error.message}`);
  }
  return { job: { ...cancelled, errorMessage, pid: null, agyPid: null, runDir: null }, interrupt };
}

async function handleCancel(argv) {
  const { options, positionals } = parseCommandInput(argv, {
    valueOptions: ["cwd"],
    booleanOptions: ["json"]
  });

  const cwd = resolveCommandCwd(options);
  const reference = positionals[0] ?? "";
  const { workspaceRoot, job: selected } = resolveCancelableJob(cwd, reference, { env: process.env });
  const { job, interrupt } = await cancelJob(workspaceRoot, selected.id);

  const payload = {
    jobId: job.id,
    status: job.status,
    title: job.title,
    turnInterruptAttempted: interrupt.attempted,
    turnInterrupted: interrupt.interrupted
  };

  outputCommandResult(payload, renderCancelReport(job), options.json);
}

async function main() {
  const [subcommand, ...argv] = process.argv.slice(2);
  if (!subcommand || subcommand === "help" || subcommand === "--help") {
    printUsage();
    return;
  }

  switch (subcommand) {
    case "setup":
      await handleSetup(argv);
      break;
    case "review":
      await handleReviewCommand(argv, { reviewName: "Review", validateRequest: validateNativeReviewRequest });
      break;
    case "adversarial-review":
      await handleReviewCommand(argv, { reviewName: "Adversarial Review" });
      break;
    case "task":
      await handleTask(argv);
      break;
    case "task-worker":
      await handleTaskWorker(argv);
      break;
    case "status":
      await handleStatus(argv);
      break;
    case "result":
      handleResult(argv);
      break;
    case "args-file":
      console.log(createTextFilePath());
      break;
    case "task-resume-candidate":
      handleTaskResumeCandidate(argv);
      break;
    case "cancel":
      await handleCancel(argv);
      break;
    default:
      throw new Error(`Unknown subcommand: ${subcommand}`);
  }
}

// Tests import this module to give the background start a stand-in worker. Both paths are resolved,
// because Node runs the script from its real path when the plugin folder is a link.
function isMainModule() {
  try {
    return fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url));
  } catch {
    return false;
  }
}

if (isMainModule()) {
  main().catch((error) => {
    const message = error instanceof Error ? error.message : String(error);
    process.stderr.write(`${replaceApiKey(message)}\n`);
    process.exitCode = 1;
  });
}
