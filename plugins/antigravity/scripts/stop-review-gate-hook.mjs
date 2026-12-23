#!/usr/bin/env node
// Changed from upstream codex-plugin-cc (Apache-2.0), through copilot-plugin-cc: ported from
// stop-review-gate-hook.mjs for the Antigravity CLI. The prompt holds the working-tree context, or the
// context is staged as files when it does not fit in one message, and the prompt reaches the companion on
// stdin. The run limit is 840 s from the hook's start; on the limit, or when the hook itself is stopped, the
// hook stops the companion's process tree and cancels its job. The hook uses Claude Code's own
// CLAUDE_PLUGIN_DATA, not an inherited companion export, and writes nothing when that folder is refused.

import { spawn } from "node:child_process";
import fs from "node:fs";
import process from "node:process";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { cancelJob } from "./antigravity-companion.mjs";
import { assertCheckPlacement, fitsOneMessage, formatContextBlock, getAgyAvailability } from "./lib/antigravity.mjs";
import { readStdinSync, replaceApiKey } from "./lib/fs.mjs";
import { collectReviewContext, formatPatchList, resolveReviewTarget, writeReviewPatches } from "./lib/git.mjs";
import { sortJobsNewestFirst } from "./lib/job-control.mjs";
import { terminateProcessTree } from "./lib/process.mjs";
import { interpolateTemplate, loadPromptTemplate } from "./lib/prompts.mjs";
import {
  ensureOwnerOnlyDir,
  LAUNCHED_AT_ENV,
  loadState,
  processStartedAtMs,
  resolveRunDir,
  resolveRunsDir,
  useHookPluginData
} from "./lib/state.mjs";
import { SESSION_ID_ENV, STOP_GATE_RUN_ENV } from "./lib/tracked-jobs.mjs";
import { findGitMarkerRoot, resolveWorkspaceRoot } from "./lib/workspace.mjs";

// The hook's own timeout is 900 s. The rest is for the stop, the cleanup and the answer.
const STOP_REVIEW_TIMEOUT_MS = 14 * 60 * 1000;
const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(SCRIPT_DIR, "..");
const SIGNAL_EXIT_CODES = { SIGINT: 130, SIGTERM: 143 };
const GATE_FOLDER_PATTERN = /^stop-gate-(\d+)-[a-z0-9]+$/;
// Longer than each job id, which is part of the paths that the companion gives the context files.
const LONG_JOB_ID = "x".repeat(24);

function readHookInput() {
  // Claude's last message makes this input large.
  const raw = readStdinSync().trim();
  if (!raw) {
    return {};
  }
  return JSON.parse(raw);
}

function emitDecision(payload) {
  process.stdout.write(`${JSON.stringify(payload)}\n`);
}

function logNote(message) {
  if (!message) {
    return;
  }
  process.stderr.write(`${message}\n`);
}

function filterJobsForCurrentSession(jobs, input = {}) {
  const sessionId = input.session_id || process.env[SESSION_ID_ENV] || null;
  if (!sessionId) {
    return jobs;
  }
  return jobs.filter((job) => job.sessionId === sessionId);
}

function buildStopReviewPrompt(claudeResponse, reviewInput) {
  return interpolateTemplate(loadPromptTemplate(ROOT_DIR, "stop-review-gate"), {
    CLAUDE_RESPONSE_BLOCK: claudeResponse,
    REVIEW_INPUT: reviewInput
  });
}

function isPidAlive(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return error?.code !== "ESRCH";
  }
}

// No job record names the gate's folder, so pruning never removes it. A hook killed outright leaves it
// behind; its name holds the hook's pid, so a later gate removes it.
function removeStaleGateFolders() {
  const runsDir = resolveRunsDir();
  for (const name of fs.existsSync(runsDir) ? fs.readdirSync(runsDir) : []) {
    const match = GATE_FOLDER_PATTERN.exec(name);
    if (match && !isPidAlive(Number(match[1]))) {
      fs.rmSync(path.join(runsDir, name), { recursive: true, force: true });
    }
  }
}

// Git's own error text can be translated, so a folder counts as outside Git only when no folder above
// it holds .git. Any other git failure must block the stop, not pass as "no diff".
function isOutsideGit(cwd) {
  return !process.env.GIT_DIR && findGitMarkerRoot(cwd) === null;
}

// The review profile reads only the folder of its own run, and agy drops the end of a long message. So what
// does not fit in the prompt is staged as files, which the companion copies into that folder and names.
async function prepareStopReview(cwd, workspaceRoot, gateRunId, message) {
  const context = isOutsideGit(cwd)
    ? null
    : collectReviewContext(cwd, resolveReviewTarget(cwd, { scope: "working-tree" }));
  const claudeResponse = message ? `Previous Claude response:\n${message}` : "";
  let reviewInput = "The working folder is not a Git repository, so there is no diff.";
  if (!context || (context.inputMode === "inline-diff" && !context.omitsText)) {
    const inline = context ? `${context.collectionGuidance}\n\n${context.content}` : reviewInput;
    const prompt = buildStopReviewPrompt(claudeResponse, inline);
    if (fitsOneMessage(prompt)) {
      return { prompt, contextDir: null };
    }
  }

  const contextDir = ensureOwnerOnlyDir(workspaceRoot, path.join(resolveRunDir(gateRunId), "context"));
  const stage = (name, text) => fs.writeFileSync(path.join(contextDir, name), text, { flag: "wx", mode: 0o600 });
  if (context) {
    const patches = await writeReviewPatches(context, contextDir);
    // The companion copies the files, so only their names stay the same.
    const files = patches.files.map((patch) => ({ ...patch, file: path.basename(patch.file) }));
    stage("summary.txt", formatPatchList(context.repositorySummary, { ...patches, files }));
    reviewInput =
      "The whole change is in the context files that the end of this prompt names. Read `summary.txt` first: it holds the git status and says what each patch file is. Then read each patch file to its last line.";
  }
  const workDir = path.join(resolveRunDir(LONG_JOB_ID), "work");
  const paths = fs.readdirSync(contextDir).map((name) => path.join(workDir, name));
  const prompt = buildStopReviewPrompt(claudeResponse, reviewInput);
  if (fitsOneMessage(prompt + formatContextBlock(paths))) {
    return { prompt, contextDir };
  }
  stage("claude-response.txt", message);
  return {
    prompt: buildStopReviewPrompt("The previous Claude response is in the context file `claude-response.txt`.", reviewInput),
    contextDir
  };
}

function buildSetupNote(availability) {
  if (availability.available) {
    return null;
  }

  const detail = availability.detail ? ` ${availability.detail.replace(/\.$/, "")}.` : "";
  return `Antigravity is not set up for the review gate.${detail} Run /antigravity:setup.`;
}

// The task runs with --json, so a failed run gives its reason in the payload, not on stderr.
function readTaskFailure(stdout) {
  try {
    return JSON.parse(stdout)?.failureMessage ?? "";
  } catch {
    return "";
  }
}

function parseStopReviewOutput(rawOutput) {
  const text = String(rawOutput ?? "").trim();
  if (!text) {
    return {
      ok: false,
      reason:
        "The stop-time Antigravity review task returned no final output. Run /antigravity:review --wait manually or bypass the gate."
    };
  }

  const firstLine = text.split(/\r?\n/, 1)[0].trim();
  if (firstLine.startsWith("ALLOW:")) {
    return { ok: true, reason: null };
  }
  if (firstLine.startsWith("BLOCK:")) {
    const reason = firstLine.slice("BLOCK:".length).trim() || text;
    return {
      ok: false,
      reason: `Antigravity stop-time review found issues that still need fixes before ending the session: ${reason}`
    };
  }

  return {
    ok: false,
    reason:
      "The stop-time Antigravity review task returned an unexpected answer. Run /antigravity:review --wait manually or bypass the gate."
  };
}

// A companion that dies outright cannot stop its agy, and its record stays running, so its job is
// cancelled, which stops the agy of the record. The record is read once the companion is gone,
// when no new agy can start. It is found by the gate's run id, which a pid or a prompt cannot
// fake, and read strictly, so a state that cannot be read is an error, not "no job". When the gate
// stopped the companion itself (`overrideFailed`), a job that the companion saved as failed while it
// was being stopped is cancelled too, because the gate's stop is what ended it.
async function cancelCompanionJob(workspaceRoot, runId, reason, { overrideFailed = false } = {}) {
  const job = loadState(workspaceRoot, { strict: true }).jobs.find(
    (entry) =>
      entry.stopGateRunId === runId && (entry.status === "running" || (overrideFailed && entry.status === "failed"))
  );
  if (job) {
    await cancelJob(workspaceRoot, job.id, { reason, overrideFailed });
  }
}

// The prompt goes on stdin, because Claude's last message can pass the Windows command-line limit. On
// macOS and Linux the companion leads its own process group, so a stop reaches all it started. That
// group gets no signal sent to the hook's group, so the hook stops it itself.
async function runCompanionTask(cwd, prompt, options) {
  const terminate = options.terminateImpl ?? terminateProcessTree;
  const args = [path.join(SCRIPT_DIR, "antigravity-companion.mjs"), "task", "--json"];
  if (options.contextDir) {
    args.push("--context-dir", options.contextDir);
  }
  let stop;
  const stopped = new Promise((resolve) => {
    stop = resolve;
  });
  const onSignal = (signal) => stop({ signal });
  // The handlers come before the spawn, so no signal can leave the companion running, and they stay
  // until the cleanup is done, so a second signal cannot end the hook halfway.
  process.on("SIGTERM", onSignal);
  process.on("SIGINT", onSignal);
  try {
    const child = spawn(process.execPath, args, {
      cwd,
      env: options.env,
      detached: process.platform !== "win32",
      stdio: "pipe",
      windowsHide: true
    });
    let stdout = "";
    let stderr = "";
    child.stdout.setEncoding("utf8").on("data", (chunk) => {
      stdout += chunk;
    });
    child.stderr.setEncoding("utf8").on("data", (chunk) => {
      stderr += chunk;
    });
    // A companion that exits before it reads the whole prompt closes the pipe; its exit says why.
    child.stdin.on("error", () => {});
    child.stdin.end(prompt);

    const timer = setTimeout(() => stop({ timedOut: true }), options.timeoutMs);
    const outcome = await Promise.race([
      new Promise((resolve) => child.on("close", (status) => resolve({ status }))),
      new Promise((_, reject) => child.on("error", reject)),
      stopped
    ]).finally(() => clearTimeout(timer));

    if (outcome.timedOut || outcome.signal) {
      const reason = outcome.signal ? "The stop-time review was stopped." : "The stop-time review timed out.";
      // A companion that could not be stopped says nothing about its agy, so the job is cancelled
      // either way; the cancel stops the companion again too.
      const errors = [];
      const keepError = (error) => errors.push(error instanceof Error ? error.message : String(error));
      await terminate(child.pid).catch(keepError);
      await cancelCompanionJob(options.workspaceRoot, options.runId, reason, { overrideFailed: true }).catch(keepError);
      return errors.length > 0 ? { ...outcome, stopError: errors.join(" ") } : outcome;
    }
    try {
      await cancelCompanionJob(
        options.workspaceRoot,
        options.runId,
        "The stop-time review's companion ended before its job did."
      );
    } catch (error) {
      stderr += `\n${error instanceof Error ? error.message : String(error)}`;
    }
    return { status: outcome.status, stdout, stderr };
  } finally {
    process.off("SIGTERM", onSignal);
    process.off("SIGINT", onSignal);
  }
}

export async function runStopReview(cwd, input = {}, options = {}) {
  const deadline = Date.now() + (options.timeoutMs ?? STOP_REVIEW_TIMEOUT_MS);
  const workspaceRoot = resolveWorkspaceRoot(cwd);
  removeStaleGateFolders();
  const runId = `stop-gate-${process.pid}-${Math.random().toString(36).slice(2, 8)}`;
  let result;
  try {
    const message = replaceApiKey(String(input.last_assistant_message ?? "").trim());
    const { prompt, contextDir } = await prepareStopReview(cwd, workspaceRoot, runId, message);
    result = await runCompanionTask(cwd, prompt, {
      contextDir,
      env: {
        ...process.env,
        ...(input.session_id ? { [SESSION_ID_ENV]: input.session_id } : {}),
        [LAUNCHED_AT_ENV]: String(processStartedAtMs()),
        [STOP_GATE_RUN_ENV]: runId
      },
      timeoutMs: Math.max(0, deadline - Date.now()),
      workspaceRoot,
      runId,
      terminateImpl: options.terminateImpl
    });
  } finally {
    fs.rmSync(resolveRunDir(runId), { recursive: true, force: true });
  }

  if (result.signal) {
    return { ok: false, signal: result.signal, reason: result.stopError ?? null };
  }

  if (result.timedOut) {
    const stopNote = result.stopError ? ` ${result.stopError}` : "";
    return {
      ok: false,
      reason: `The stop-time Antigravity review task timed out after 14 minutes.${stopNote} Run /antigravity:review --wait manually or bypass the gate.`
    };
  }

  if (result.status !== 0) {
    const detail = String(readTaskFailure(result.stdout) || result.stderr || result.stdout || "").trim();
    return {
      ok: false,
      reason: detail
        ? `The stop-time Antigravity review task failed: ${detail}${detail.includes("/antigravity:setup") ? "" : " Run /antigravity:setup."}`
        : "The stop-time Antigravity review task failed. Run /antigravity:review --wait manually or bypass the gate."
    };
  }

  try {
    const payload = JSON.parse(result.stdout);
    return parseStopReviewOutput(payload?.rawOutput);
  } catch {
    return {
      ok: false,
      reason:
        "The stop-time Antigravity review task returned invalid JSON. Run /antigravity:review --wait manually or bypass the gate."
    };
  }
}

// Tests pass a short limit to run the whole hook in a child process.
export async function main(options = {}) {
  const startedAt = Date.now();
  useHookPluginData();
  const timeoutMs = options.timeoutMs ?? STOP_REVIEW_TIMEOUT_MS;
  const input = readHookInput();
  const cwd = input.cwd || process.env.CLAUDE_PROJECT_DIR || process.cwd();
  const workspaceRoot = resolveWorkspaceRoot(cwd);
  // Whether the gate is on is unknown when the plugin data folder is refused or the state cannot be read.
  // Blocking would stop every user, also those who never turned the gate on, so the hook says why it did not run.
  let state;
  try {
    assertCheckPlacement(workspaceRoot);
    state = loadState(workspaceRoot, { strict: true });
  } catch (error) {
    logNote(`The review gate did not run. ${error instanceof Error ? error.message : String(error)}`);
    return;
  }

  const jobs = sortJobsNewestFirst(filterJobsForCurrentSession(state.jobs, input));
  const runningJob = jobs.find((job) => job.status === "queued" || job.status === "running");
  const runningTaskNote = runningJob
    ? `Antigravity task ${runningJob.id} is still running. Check /antigravity:status and use /antigravity:cancel ${runningJob.id} if you want to stop it before ending the session.`
    : null;

  if (!state.config.stopReviewGate) {
    logNote(runningTaskNote);
    return;
  }

  const availability = await getAgyAvailability(cwd);
  const setupNote = buildSetupNote(availability);
  if (setupNote && !availability.refused) {
    logNote(setupNote);
    logNote(runningTaskNote);
    return;
  }

  // The gate is on, so a run that cannot even start must block, not let Claude stop unreviewed.
  const review = setupNote
    ? { ok: false, reason: setupNote }
    : await runStopReview(cwd, input, { timeoutMs: timeoutMs - (Date.now() - startedAt) }).catch((error) => ({
        ok: false,
        reason: `The stop-time Antigravity review task failed: ${error instanceof Error ? error.message : String(error)}`
      }));
  if (review.signal) {
    logNote(review.reason);
    process.exitCode = SIGNAL_EXIT_CODES[review.signal];
    return;
  }
  if (!review.ok) {
    emitDecision({
      decision: "block",
      reason: runningTaskNote ? `${runningTaskNote} ${review.reason}` : review.reason
    });
    return;
  }

  logNote(runningTaskNote);
}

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
    process.stderr.write(`${message}\n`);
    process.exitCode = 1;
  });
}
