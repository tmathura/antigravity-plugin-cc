#!/usr/bin/env node
// Changed from upstream codex-plugin-cc (Apache-2.0), through copilot-plugin-cc: ported from
// codex-companion.mjs for the agy CLI. Setup checks the agy version and the sign-in route in use, and offers
// no npm install, because agy has no npm package; there is no transfer subcommand. A review gets
// its context in the prompt or in patch files, its JSON is checked against the schema here, and a failed run gives
// no verdict. An empty scope starts no review. The shown target has only its label, with no exact branch name. A
// job summary skips heading and bold label lines. The other subcommands are not ported yet.
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

import {
  assertCheckPlacement,
  getAgyAuthStatus,
  getAgyAvailability,
  getSessionRuntimeStatus,
  parseStructuredOutput,
  readOutputSchema,
  runPrintModeReview,
  validateReviewOutput
} from "./lib/antigravity.mjs";
import { parseArgs, splitRawArgumentString } from "./lib/args.mjs";
import { replaceApiKey, replaceCutApiKey } from "./lib/fs.mjs";
import { collectReviewContext, resolveReviewTarget } from "./lib/git.mjs";
import { binaryAvailable } from "./lib/process.mjs";
import { interpolateTemplate, loadPromptTemplate } from "./lib/prompts.mjs";
import { renderNativeReviewResult, renderReviewResult, renderSetupReport } from "./lib/render.mjs";
import { generateJobId, getConfig, resolveRunDir, setConfig } from "./lib/state.mjs";
import {
  createJobLogFile,
  createJobProgressUpdater,
  createJobRecord,
  createProgressReporter,
  guardAgyStart,
  runTrackedJob
} from "./lib/tracked-jobs.mjs";
import { resolveWorkspaceRoot } from "./lib/workspace.mjs";

const ROOT_DIR = path.resolve(fileURLToPath(new URL("..", import.meta.url)));
const REVIEW_SCHEMA = path.join(ROOT_DIR, "schemas", "review-output.schema.json");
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
      "  node scripts/antigravity-companion.mjs adversarial-review [--wait|--background] [--base <ref>] [--scope <auto|working-tree|branch>] [--model <model>] [--json] [focus text]"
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

function normalizeArgv(argv) {
  if (argv.length === 1) {
    const [raw] = argv;
    if (!raw || !raw.trim()) {
      return [];
    }
    return splitRawArgumentString(raw);
  }
  return argv;
}

function parseCommandInput(argv, config = {}) {
  return parseArgs(normalizeArgv(argv), {
    ...config,
    aliasMap: {
      C: "cwd",
      ...(config.aliasMap ?? {})
    }
  });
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
  // The branch names in the target are the exact ones for git, so they can hold the API key.
  const { fullBaseRef, ...shownTarget } = target;
  if (shownTarget.baseRef) {
    shownTarget.baseRef = replaceApiKey(shownTarget.baseRef);
  }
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

function createCompanionJob({ prefix, kind, title, workspaceRoot, jobClass, summary, write = false }) {
  const id = generateJobId(prefix);
  return createJobRecord({
    id,
    kind,
    kindLabel: kind,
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
  const { options, positionals } = parseCommandInput(argv, {
    valueOptions: ["base", "scope", "model", "cwd"],
    booleanOptions: ["json", "background", "wait"],
    aliasMap: {
      m: "model"
    }
  });

  const cwd = resolveCommandCwd(options);
  const workspaceRoot = resolveCommandWorkspace(options);
  const focusText = positionals.join(" ").trim();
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
    default:
      throw new Error(`Unknown subcommand: ${subcommand}`);
  }
}

main().catch((error) => {
  const message = error instanceof Error ? error.message : String(error);
  process.stderr.write(`${replaceApiKey(message)}\n`);
  process.exitCode = 1;
});
