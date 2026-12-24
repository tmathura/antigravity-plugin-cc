// Changed from upstream codex-plugin-cc (Apache-2.0), through copilot-plugin-cc: renamed for the
// antigravity plugin; job status and progress writes go through one locked update and never revive a
// cancelled or missing job; a job starts agy inside a locked update and saves its pid there; a job record
// keeps the review gate's run id; the job log is owner-only on macOS and Linux; a job record keeps its run
// folder while agy may still run; the value of GEMINI_API_KEY is replaced in progress, logs and job
// records; a run that ended is saved in the state also when its job file cannot be written; each saved
// pid has a mark that names its process, and cancel and SessionEnd share how a job's processes are stopped.
import fs from "node:fs";
import process from "node:process";

import { holdsApiKey, readApiKey, replaceApiKey, replaceApiKeyDeep } from "./fs.mjs";
import { markProcess, markSelf } from "./process.mjs";
import {
  assertSessionOpen,
  makeOwnerOnly,
  readJobFile,
  resolveJobFile,
  resolveJobLogFile,
  updateState,
  writeJobFile
} from "./state.mjs";

// The log holds the job's progress; the mode applies only when a write creates the file.
const LOG_WRITE = { encoding: "utf8", mode: 0o600 };

// So a stop that hangs cannot use up the time for agy.
const COMPANION_STOP_WAIT_MS = 1000;

export const SESSION_ID_ENV = "ANTIGRAVITY_COMPANION_SESSION_ID";
// The review gate names its run, so its job is found by this id, not by its pid or its prompt.
export const STOP_GATE_RUN_ENV = "ANTIGRAVITY_COMPANION_STOP_GATE_RUN_ID";

export function nowIso() {
  return new Date().toISOString();
}

function normalizeProgressEvent(rawValue) {
  const value = replaceApiKeyDeep(rawValue);
  if (value && typeof value === "object" && !Array.isArray(value)) {
    return {
      message: String(value.message ?? "").trim(),
      phase: typeof value.phase === "string" && value.phase.trim() ? value.phase.trim() : null,
      threadId: typeof value.threadId === "string" && value.threadId.trim() ? value.threadId.trim() : null,
      turnId: typeof value.turnId === "string" && value.turnId.trim() ? value.turnId.trim() : null,
      stderrMessage: value.stderrMessage == null ? null : String(value.stderrMessage).trim(),
      logTitle: typeof value.logTitle === "string" && value.logTitle.trim() ? value.logTitle.trim() : null,
      logBody: value.logBody == null ? null : String(value.logBody).trimEnd()
    };
  }

  return {
    message: String(value ?? "").trim(),
    phase: null,
    threadId: null,
    turnId: null,
    stderrMessage: String(value ?? "").trim(),
    logTitle: null,
    logBody: null
  };
}

// Every other job file is replaced by a rename. The log is written in place, so a link there would send
// the text to its target, such as a file of the workspace. A hard link shows only as a second name.
function writeLog(logFile, text, flag) {
  const stat = fs.lstatSync(logFile, { throwIfNoEntry: false });
  if (stat && (stat.isSymbolicLink() || stat.nlink > 1)) {
    throw new Error(`The job log ${logFile} is a link, so nothing was written to it. Delete the link and retry.`);
  }
  fs.writeFileSync(logFile, text, { ...LOG_WRITE, flag });
}

export function appendLogLine(logFile, message) {
  const normalized = replaceApiKey(String(message ?? "").trim());
  if (!logFile || !normalized) {
    return;
  }
  writeLog(logFile, `[${nowIso()}] ${normalized}\n`, "a");
}

export function appendLogBlock(logFile, title, body) {
  if (!logFile || !body) {
    return;
  }
  writeLog(logFile, `\n[${nowIso()}] ${replaceApiKey(title)}\n${replaceApiKey(String(body).trimEnd())}\n`, "a");
}

export function createJobLogFile(workspaceRoot, jobId, title) {
  const logFile = resolveJobLogFile(workspaceRoot, jobId);
  writeLog(logFile, "", "w");
  // A log from an older version exists already, so the write above keeps its mode.
  makeOwnerOnly(logFile, 0o600);
  if (title) {
    appendLogLine(logFile, `Starting ${title}.`);
  }
  return logFile;
}

export function createJobRecord(base, options = {}) {
  const env = options.env ?? process.env;
  const sessionId = env[options.sessionIdEnv ?? SESSION_ID_ENV];
  const stopGateRunId = env[STOP_GATE_RUN_ENV];
  return {
    ...base,
    createdAt: nowIso(),
    ...(sessionId ? { sessionId } : {}),
    ...(stopGateRunId ? { stopGateRunId } : {})
  };
}

// A missing or broken job file must not stop the final status write; it is rebuilt from the run.
function readJobFileOrNull(jobFile) {
  try {
    return readJobFile(jobFile);
  } catch {
    return null;
  }
}

// Writes the job file and its state entry only while the job is still running, so a cancel stays.
function updateRunningJob(workspaceRoot, jobId, buildRecord, statePatch, options = {}) {
  let jobFileError = null;
  updateState(workspaceRoot, (state) => {
    const index = state.jobs.findIndex((job) => job.id === jobId);
    if (index === -1 || state.jobs[index].status !== "running") {
      return;
    }
    const jobFile = resolveJobFile(workspaceRoot, jobId);
    const record = buildRecord(readJobFileOrNull(jobFile), state.jobs[index]);
    if (record) {
      try {
        writeJobFile(workspaceRoot, jobId, record);
      } catch (error) {
        if (!options.ended) {
          throw error;
        }
        // An ended run must not stay "running" with pids that another program can get.
        jobFileError = error;
      }
    }
    state.jobs[index] = {
      ...state.jobs[index],
      // Only the job file holds the result, so the user must learn where else it is.
      ...(jobFileError && {
        errorMessage: replaceApiKey(
          `The result could not be saved: ${messageOf(jobFileError)}${options.outputLog ? `\nThe final output is in the job log: ${options.outputLog}` : ""}`
        )
      }),
      ...statePatch,
      updatedAt: nowIso()
    };
  });
  if (jobFileError) {
    throw jobFileError;
  }
}

// Cancel reads a job's pids under the same lock, so it either sees the agy pid or finds a job that
// never starts agy. The check, the start and the save run as one synchronous step.
export function guardAgyStart(workspaceRoot, jobId) {
  return (start) => {
    updateState(workspaceRoot, (state) => {
      const index = state.jobs.findIndex((job) => job.id === jobId);
      if (index === -1 || state.jobs[index].status !== "running") {
        return;
      }
      assertSessionOpen(state, state.jobs[index].sessionId);
      const agyPid = start();
      const patch = { agyPid, agyPidMark: agyPid ? markProcess(agyPid) : null };
      const storedJob = readJobFileOrNull(resolveJobFile(workspaceRoot, jobId));
      if (storedJob) {
        writeJobFile(workspaceRoot, jobId, { ...storedJob, ...patch });
      }
      state.jobs[index] = { ...state.jobs[index], ...patch, updatedAt: nowIso() };
    });
  };
}

// The marks to stop a job's pids by. A record of an older version has none, but the plugin saved it
// while its processes lived, so that time stands in; for a failed record it is the end, because a later
// cancel changes updatedAt. A cancel by that version can have come after the pid was used again, so for
// a cancelled record the time proves only that a later process is another one. A caller that saves the
// record saves these too, because the save changes the time; null says that there was no time.
export function stopMarks(job) {
  const unsure = job.status === "cancelled";
  const savedAt = Date.parse(unsure ? job.updatedAt : (job.completedAt ?? job.updatedAt));
  const timeMark = savedAt ? { savedAt, ...(unsure ? { unsure } : {}) } : null;
  const marks = {};
  for (const key of ["pid", "agyPid"]) {
    if (job[key]) {
      const saved = job[`${key}Mark`];
      marks[`${key}Mark`] = saved === undefined ? timeMark : saved;
    }
  }
  return marks;
}

export function reusedPidNote(pid) {
  return `PID ${pid} now belongs to another program, so it was not stopped.`;
}

async function settledWithin(promise, ms) {
  let timer;
  await Promise.race([promise.catch(() => {}), new Promise((resolve) => (timer = setTimeout(resolve, ms)))]);
  clearTimeout(timer);
}

// Runs stop(key) for each pid of the job and gives the keys with their outcomes. agy is stopped as
// well as the companion, because a companion killed outright cannot stop its agy. On Windows the
// companion's taskkill normally ends agy too, so a second one started at the same time could meet
// a new process on that pid. Elsewhere both run at once, so a process that ignores SIGTERM costs one
// wait, not two. The wait for the companion leaves agy at least half of the time to the deadline.
export async function stopJobProcesses(job, stop, deadline = Infinity) {
  const keys = ["pid", "agyPid"].filter((key) => job[key]);
  const waitMs = Math.min(COMPANION_STOP_WAIT_MS, (deadline - Date.now()) / 2);
  const stops = [];
  for (const key of keys) {
    const [companionStop] = stops;
    stops.push(
      companionStop && process.platform === "win32"
        ? settledWithin(companionStop, waitMs).then(() => stop(key))
        : stop(key)
    );
  }
  return { keys, outcomes: await Promise.allSettled(stops) };
}

// The save at the start can fail, and a cancel can come before the run reports it, so the pid is saved
// whatever the job's status is; a later cancel then finds it.
function saveSurvivingAgy(job, agyPid) {
  updateState(job.workspaceRoot, (state) => {
    const index = state.jobs.findIndex((entry) => entry.id === job.id);
    if (index === -1) {
      return;
    }
    const kept = { agyPid, agyPidMark: markProcess(agyPid), runDir: job.runDir ?? null };
    const storedJob = readJobFileOrNull(resolveJobFile(job.workspaceRoot, job.id)) ?? state.jobs[index];
    try {
      writeJobFile(job.workspaceRoot, job.id, { ...storedJob, ...kept });
    } catch {
      // Cancel finds the pid in the state entry, which is saved next.
    }
    state.jobs[index] = { ...state.jobs[index], ...kept, updatedAt: nowIso() };
  });
}

export function createJobProgressUpdater(workspaceRoot, jobId) {
  const saved = { phase: null, threadId: null, turnId: null };

  return (event) => {
    const normalized = normalizeProgressEvent(event);
    const patch = {};
    for (const key of Object.keys(saved)) {
      if (normalized[key] && normalized[key] !== saved[key]) {
        patch[key] = normalized[key];
      }
    }

    if (Object.keys(patch).length === 0) {
      return;
    }

    try {
      updateRunningJob(workspaceRoot, jobId, (storedJob) => storedJob && { ...storedJob, ...patch }, patch);
      // Only a saved value is skipped next time, so a failed write is retried by the next event.
      Object.assign(saved, patch);
    } catch {
      // A status write that cannot take the state lock must not fail the run; the log keeps the line.
    }
  };
}

export function createProgressReporter({ stderr = false, logFile = null, onEvent = null } = {}) {
  if (!stderr && !logFile && !onEvent) {
    return null;
  }

  let logErrorShown = false;
  return (eventOrMessage) => {
    const event = normalizeProgressEvent(eventOrMessage);
    const stderrMessage = event.stderrMessage ?? event.message;
    if (stderr && stderrMessage) {
      process.stderr.write(`[antigravity] ${stderrMessage}\n`);
    }
    try {
      appendLogLine(logFile, event.message);
      appendLogBlock(logFile, event.logTitle, event.logBody);
    } catch (error) {
      // A log that cannot be written, such as on a full disk, must not fail a healthy run.
      if (stderr && !logErrorShown) {
        logErrorShown = true;
        process.stderr.write(`[antigravity] The job log is not complete: ${replaceApiKey(messageOf(error))}\n`);
      }
    }
    onEvent?.(event);
  };
}

function messageOf(error) {
  return error instanceof Error ? error.message : String(error);
}

// The log lives on the same storage as the state, so it can fail with it; the run's outcome matters more.
function logQuietly(logFile, message) {
  try {
    appendLogLine(logFile, message);
  } catch {
    // Nothing more to do.
  }
}

// A new foreground job has no status yet. A stored job runs only while queued, or once this process
// has claimed it; a cancelled or removed job must never start.
function canStartJob(job, existing) {
  if (!existing) {
    return job.status === undefined;
  }
  return existing.status === "queued" || (existing.status === "running" && existing.pid === process.pid);
}

// Cancel and the cleanup use these fields to find the job and its files, so they stay exact.
const EXACT_FIELDS = ["id", "workspaceRoot", "logFile", "runDir"];

function cleanRecord(record) {
  const exact = EXACT_FIELDS.filter((name) => name in record).map((name) => [name, record[name]]);
  return { ...replaceApiKeyDeep(record), ...Object.fromEntries(exact) };
}

export async function runTrackedJob(job, runner, options = {}) {
  const runningRecord = cleanRecord({
    ...job,
    status: "running",
    startedAt: nowIso(),
    phase: "starting",
    pid: process.pid,
    pidMark: markSelf(),
    logFile: options.logFile ?? job.logFile ?? null
  });
  let started = false;
  updateState(job.workspaceRoot, (state) => {
    const index = state.jobs.findIndex((entry) => entry.id === job.id);
    const existing = index === -1 ? null : state.jobs[index];
    if (!canStartJob(job, existing)) {
      return;
    }
    // The stored record can hold the session even when the caller's copy of the job does not.
    assertSessionOpen(state, existing?.sessionId);
    assertSessionOpen(state, job.sessionId);
    writeJobFile(job.workspaceRoot, job.id, runningRecord);
    const timestamp = nowIso();
    if (existing) {
      state.jobs[index] = { ...existing, ...runningRecord, updatedAt: timestamp };
    } else {
      state.jobs.unshift({ createdAt: timestamp, ...runningRecord, updatedAt: timestamp });
    }
    started = true;
  });
  if (!started) {
    throw new Error(`Job ${job.id} was cancelled or removed before it started, so it did not run.`);
  }

  let execution;
  try {
    execution = await runner();
    // The caller prints the result.
    if (readApiKey()) {
      execution = replaceApiKeyDeep(execution);
    }
  } catch (error) {
    const errorMessage = replaceApiKey(messageOf(error));
    const completedAt = nowIso();
    // An agy that could not be stopped keeps its pid and folder, so a cancel can still stop and clean it.
    const ended = error?.agyStillRunning ? {} : { agyPid: null, runDir: null };
    try {
      if (error?.agyStillRunning && error.agyPid) {
        saveSurvivingAgy(job, error.agyPid);
      }
      updateRunningJob(
        job.workspaceRoot,
        job.id,
        (storedJob, entry) => {
          // The start guard saved the pid after runningRecord was made.
          const existing = storedJob ?? { ...runningRecord, agyPid: entry.agyPid ?? null };
          return {
            ...existing,
            status: "failed",
            phase: "failed",
            errorMessage,
            pid: null,
            ...ended,
            completedAt,
            logFile: options.logFile ?? job.logFile ?? existing.logFile ?? null
          };
        },
        {
          status: "failed",
          phase: "failed",
          pid: null,
          ...ended,
          errorMessage,
          completedAt
        },
        { ended: true }
      );
    } catch (saveError) {
      // The runner's own error is the one the caller must see.
      logQuietly(options.logFile ?? job.logFile ?? null, `Could not save the failed job status: ${messageOf(saveError)}`);
    }
    // The caller prints the error, so the key must not be in it either.
    if (error instanceof Error && holdsApiKey(`${error.message}${error.stack}`)) {
      error.message = errorMessage;
      error.stack = replaceApiKey(error.stack);
    }
    throw typeof error === "string" ? errorMessage : error;
  }

  // A failed status write must not turn a finished run into a failed one, or hide its result.
  const logFile = options.logFile ?? job.logFile ?? null;
  const completionStatus = execution.exitStatus === 0 ? "completed" : "failed";
  const completedAt = nowIso();
  const outcome = {
    threadId: execution.threadId ?? null,
    turnId: execution.turnId ?? null,
    summary: execution.summary,
    payload: execution.payload,
    rendered: execution.rendered
  };
  // Before the status, because the status can name the log as the only place that has the output.
  let outputLog = execution.rendered ? logFile : null;
  try {
    appendLogBlock(logFile, "Final output", execution.rendered);
  } catch {
    // A log write never hides a finished run's result.
    outputLog = null;
  }
  try {
    updateRunningJob(
      job.workspaceRoot,
      job.id,
      () => ({
        ...runningRecord,
        status: completionStatus,
        threadId: outcome.threadId,
        turnId: outcome.turnId,
        pid: null,
        agyPid: null,
        runDir: null,
        phase: completionStatus === "completed" ? "done" : "failed",
        completedAt,
        result: outcome.payload,
        rendered: outcome.rendered
      }),
      {
        status: completionStatus,
        threadId: outcome.threadId,
        turnId: outcome.turnId,
        summary: outcome.summary,
        phase: completionStatus === "completed" ? "done" : "failed",
        pid: null,
        agyPid: null,
        runDir: null,
        completedAt
      },
      { ended: true, outputLog }
    );
  } catch (error) {
    logQuietly(logFile, `Could not save the final job status: ${messageOf(error)}`);
  }
  return execution;
}
