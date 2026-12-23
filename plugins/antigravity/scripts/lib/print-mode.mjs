// Changed from upstream codex-plugin-cc (Apache-2.0), through copilot-plugin-cc: ported from app-server.mjs
// for agy print mode. Each run is one process that prints one JSON event per line and gets its one message
// on stdin only after the caller's check of the init event has passed. There is no JSON-RPC client and no
// broker, and the process never starts through a shell. This module knows no agy argument and no
// permission rule; the adapter gives both.
/**
 * @typedef {import("./print-mode-protocol").AgyPrintModeClientOptions} AgyPrintModeClientOptions
 * @typedef {import("./print-mode-protocol").PrintModeEvent} PrintModeEvent
 * @typedef {import("./print-mode-protocol").PrintModeEventHandler} PrintModeEventHandler
 * @typedef {import("./print-mode-protocol").PrintModeExit} PrintModeExit
 * @typedef {import("./print-mode-protocol").ResultPayload} ResultPayload
 * @typedef {import("./print-mode-protocol").ShortCommandResult} ShortCommandResult
 */
import { spawn } from "node:child_process";
import process from "node:process";
import { setTimeout as delay } from "node:timers/promises";

import { replaceApiKey, replaceCutApiKey } from "./fs.mjs";
import { terminateProcessTree } from "./process.mjs";

const DEFAULT_RESULT_GRACE_MS = 5000;
const DEFAULT_INIT_TIMEOUT_MS = 60 * 1000;
const EXIT_WAIT_MS = 5000;
const EXIT_POLL_MS = 20;
const MAX_QUOTED_LINE = 500;
const EVENT_TYPES = ["init", "step_update", "result"];
export const SIGNAL_EXIT_CODES = { SIGINT: 130, SIGTERM: 143 };

const STOPPING_ERROR = "The companion is stopping, so `agy` was not started.";

const liveClients = new Set();
let shuttingDown = false;

// `ended` means that the pid of agy names nothing that can still be stopped.
export function describeFailedStop(agy, stopError) {
  const reason = replaceCutApiKey(stopError.message);
  // A stop can also fail for another reason while agy ends by itself.
  const ended = Boolean(stopError.orphans) || agy.exitCode !== null || agy.signalCode !== null;
  if (stopError.orphans && stopError.stillRunning?.length) {
    const children = stopError.stillRunning.map((child) => `process ${child}`).join(", ");
    return { ended, message: `\`agy\` has ended, but ${children}, which it started, could not be stopped. End it by hand.` };
  }
  if (ended) {
    return { ended, message: `\`agy\` has ended, but its stop failed, so a program that it started can still run: ${reason}` };
  }
  return { ended, message: `\`agy\` could not be stopped (process ${agy.pid}): ${reason}` };
}

// A companion that is stopped must not leave its agy process group running. The caller may go on to
// start another process while the stop waits, so nothing new starts after the first signal.
function stopLiveClientsAndExit(signal) {
  shuttingDown = true;
  const stops = [...liveClients].map(async (client) => {
    const error = await client.close().catch((stopError) => stopError);
    if (error) {
      process.stderr.write(`${describeFailedStop(client.proc, error).message}\n`);
    }
  });
  // The callers that wait on a client remove their run folder first, and only then does the process end.
  Promise.all(stops).finally(() => setImmediate(() => process.exit(SIGNAL_EXIT_CODES[signal] ?? 1)));
}

async function exitsInTime(child) {
  const deadline = Date.now() + EXIT_WAIT_MS;
  while (child.exitCode === null && child.signalCode === null && Date.now() < deadline) {
    await delay(EXIT_POLL_MS);
  }
  return child.exitCode !== null || child.signalCode !== null;
}

// The pid of a child that has exited can already belong to another program, so it gets no signal. Its process
// group keeps the id while a member lives, so on macOS and Linux the rest of the group is still stopped.
/** @param {import("node:child_process").ChildProcess} child @param {(pid: number) => Promise<{ delivered?: boolean } | undefined>} [terminate] */
async function stopChild(child, terminate = terminateProcessTree) {
  if (child.exitCode === null && child.signalCode === null) {
    const outcome = await terminate(child.pid);
    // A kill can stay pending, for example while the system waits for a disk.
    if (child.pid && !(await exitsInTime(child))) {
      throw new Error(`it still runs ${EXIT_WAIT_MS / 1000} s after it was killed`);
    }
    return outcome;
  }
  if (process.platform !== "win32") {
    try {
      process.kill(-child.pid, "SIGKILL");
    } catch {
      // Nothing is left of the group.
    }
  }
}

// A child that survived its kill must not keep the companion alive through its open pipes.
function releaseChild(child) {
  child.stdin?.destroy();
  child.stdout?.destroy();
  child.stderr?.destroy();
  child.unref();
}

function trackClient(client) {
  if (liveClients.size === 0) {
    process.on("SIGTERM", stopLiveClientsAndExit);
    process.on("SIGINT", stopLiveClientsAndExit);
  }
  liveClients.add(client);
}

function untrackClient(client) {
  if (!liveClients.delete(client)) {
    return;
  }
  if (liveClients.size === 0) {
    process.off("SIGTERM", stopLiveClientsAndExit);
    process.off("SIGINT", stopLiveClientsAndExit);
  }
}

// The key goes first: a cut line could end inside it.
function quoteLine(line) {
  const text = replaceCutApiKey(line);
  return text.length > MAX_QUOTED_LINE ? `${text.slice(0, MAX_QUOTED_LINE)}...` : text;
}

function isObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

/**
 * A short command such as --version: its whole output, a time limit, and the same stop on SIGTERM and
 * SIGINT as a run. A stop that fails is named in stopError, and the command still ends.
 * @param {string} cwd
 * @param {{ command: string, args: string[], env?: NodeJS.ProcessEnv, timeoutMs: number, terminateImpl?: (pid: number) => Promise<{ delivered?: boolean } | undefined> }} options
 * @returns {Promise<ShortCommandResult>}
 */
export function runShortCommand(cwd, options) {
  const notStarted = (error) =>
    Promise.resolve({ pid: null, exitCode: null, signal: null, error, stdout: "", stderr: "", timedOut: false, stopError: null });
  if (shuttingDown) {
    return notStarted(new Error(STOPPING_ERROR));
  }

  let child;
  try {
    child = spawn(options.command, options.args, {
      cwd,
      env: options.env ?? process.env,
      stdio: ["ignore", "pipe", "pipe"],
      shell: false,
      detached: process.platform !== "win32",
      windowsHide: true
    });
  } catch (error) {
    // Node throws some start errors, for example for a Windows file that is not a program.
    return notStarted(error);
  }

  return new Promise((resolve) => {
    let stdout = "";
    let stderr = "";
    let timedOut = false;
    let stopError = null;
    let readError = null;
    let done = false;
    let stopping = null;
    const finish = (outcome) => {
      if (done) {
        return;
      }
      done = true;
      clearTimeout(timer);
      untrackClient(handle);
      if (readError && stopError) {
        readError.message += ` ${describeFailedStop(child, stopError).message}`;
      }
      resolve({ pid: child.pid ?? null, exitCode: null, signal: null, error: readError, ...outcome, stdout, stderr, timedOut, stopError });
    };
    // The command ends with its stop, not with the child's close, so that after a signal the caller can
    // remove its folder before the companion exits.
    const handle = {
      proc: child,
      // Gives the error of a stop that failed.
      close() {
        const ended = child.exitCode !== null || child.signalCode !== null;
        stopping ??= stopChild(child, options.terminateImpl)
          .then(async (outcome) => {
            if (process.platform !== "win32") {
              return;
            }
            // The command can also end just before the stop reaches it. Its output then closes at once,
            // unless a child holds it.
            if (ended || (outcome?.delivered === false && !(await closesInTime()))) {
              // Windows cannot find the child of an ended process.
              throw Object.assign(new Error("it has ended, but a program that it started can still run"), { orphans: true });
            }
          })
          .catch((error) => {
            stopError = error;
          })
          .then(() => {
            finish({ ended: child.exitCode !== null || child.signalCode !== null });
            releaseChild(child);
            return stopError;
          });
        return stopping;
      }
    };
    const closed = new Promise((resolveClosed) => child.once("close", () => resolveClosed(true)));
    const closesInTime = () =>
      Promise.race([closed, new Promise((resolveLate) => setTimeout(resolveLate, DEFAULT_RESULT_GRACE_MS, false))]);
    const timer = setTimeout(() => {
      timedOut = true;
      handle.close();
    }, options.timeoutMs);
    trackClient(handle);

    child.stdout?.setEncoding("utf8").on("data", (chunk) => {
      stdout += chunk;
    });
    child.stderr?.setEncoding("utf8").on("data", (chunk) => {
      stderr += chunk;
    });
    for (const stream of [child.stdout, child.stderr]) {
      stream?.on("error", (error) => {
        readError ??= readFailure(error);
        // The stop can end after the time limit, which must not replace this error.
        clearTimeout(timer);
        handle.close();
      });
    }
    child.on("error", (error) => finish({ error }));
    child.on("close", async (code, signal) => {
      if (stopping) {
        // The stop ends the command, so that a stop that fails is not lost.
        return;
      }
      await stopChild(child);
      finish({ exitCode: code, signal });
    });
  });
}

function readFailure(error) {
  return new Error(`The output of \`agy\` could not be read: ${error.message}.`);
}

export class AgyPrintModeClient {
  /**
   * @param {string} cwd
   * @param {AgyPrintModeClientOptions} options
   */
  static start(cwd, options) {
    const client = new AgyPrintModeClient(cwd, options);
    client.spawn();
    return client;
  }

  /**
   * @param {string} cwd
   * @param {AgyPrintModeClientOptions} options
   */
  constructor(cwd, options) {
    this.cwd = cwd;
    this.options = options;
    this.stderr = "";
    this.ready = false;
    /** @type {ResultPayload | null} */
    this.result = null;
    /** @type {Error | null} */
    this.protocolError = null;
    this.messageSent = false;
    this.forcedExit = false;
    this.childMayRun = false;
    /** @type {PrintModeEventHandler | null} */
    this.eventHandler = options.onEvent ?? null;
    /** @type {Promise<void> | null} */
    this.stopping = null;
    this.initTimer = null;
    this.resultTimer = null;
    this.exitTimer = null;
    this.timeoutTimer = null;
    this.exited = false;
    this.lineParts = [];
    /** @type {Promise<PrintModeExit>} */
    this.exitPromise = new Promise((resolve) => {
      this.resolveExit = resolve;
    });
  }

  /** @param {PrintModeEventHandler | null} handler */
  setEventHandler(handler) {
    this.eventHandler = handler;
  }

  spawn() {
    if (shuttingDown) {
      this.finish({ exitCode: null, signal: null, error: new Error(STOPPING_ERROR) });
      return;
    }
    this.proc = spawn(this.options.command, this.options.args, {
      cwd: this.cwd,
      env: this.options.env ?? process.env,
      stdio: ["pipe", "pipe", "pipe"],
      shell: false,
      // A group of its own lets the tree kill reach agy's children on macOS and Linux.
      detached: process.platform !== "win32",
      windowsHide: true
    });
    trackClient(this);

    this.proc.on("error", (error) => {
      this.finish({ exitCode: null, signal: null, error });
    });
    // A child of agy can keep the pipes open after agy has exited, and close would then never come.
    this.proc.on("exit", () => {
      // An agy that has ended did start or fail, so the start limit must not hide the open output.
      clearTimeout(this.initTimer);
      clearTimeout(this.resultTimer);
      this.exitTimer = setTimeout(() => {
        // A notice of a refused tool can still be missing, so the run cannot pass.
        this.protocolError ??= Object.assign(
          new Error("`agy` ended, but a program that it started kept its output open, so the output can be incomplete."),
          { outputOpen: true }
        );
        // Windows cannot find the child of an ended process.
        this.childMayRun = process.platform === "win32";
        this.stopTree()
          .catch(() => {})
          .then(() => releaseChild(this.proc));
      }, this.graceMs());
    });
    this.proc.on("close", async (code, signal) => {
      // A child of agy that holds no pipe can still run, and the caller now removes the run folder.
      await stopChild(this.proc);
      // The stop knows whether agy ended by itself, and it reports a stop that failed.
      await this.stopping?.catch(() => {});
      this.finish({ exitCode: code, signal, error: null });
    });

    // With no file handles left (EMFILE), Node makes no pipes and reports the error on the next tick.
    this.proc.stderr?.setEncoding("utf8").on("data", (chunk) => {
      this.stderr += chunk;
    });
    this.proc.stdout?.setEncoding("utf8").on("data", (chunk) => {
      this.handleChunk(chunk);
    });
    // A last line with no LF is still read, as readline read it.
    this.proc.stdout?.on("end", () => {
      if (this.lineParts.length > 0) {
        this.handleChunk("\n");
      }
    });
    // Without a listener, a read error would end the companion and leave agy running.
    for (const stream of [this.proc.stdout, this.proc.stderr]) {
      stream?.on("error", (error) => this.fail(readFailure(error)));
    }
    // agy can exit before it reads the message, for example when nobody is signed in.
    this.proc.stdin?.on("error", () => {});

    const initTimeoutMs = this.options.initTimeoutMs ?? DEFAULT_INIT_TIMEOUT_MS;
    this.initTimer = setTimeout(() => {
      this.fail(new Error(`\`agy\` did not start within ${initTimeoutMs / 1000} s.`));
    }, initTimeoutMs);
    if (this.options.timeoutMs) {
      this.timeoutTimer = setTimeout(() => {
        this.fail(new Error(`\`agy\` timed out after ${this.options.timeoutMs / 1000} s.`));
      }, this.options.timeoutMs);
    }
  }

  graceMs() {
    return this.options.resultGraceMs ?? DEFAULT_RESULT_GRACE_MS;
  }

  // The first error is the reason the run failed; later ones come from the stop.
  fail(error) {
    if (this.exited) {
      return;
    }
    this.protocolError ??= error;
    this.close().catch(() => {});
  }

  // Events end at LF only. readline also ends a line at U+2028 and U+2029, which JSON allows raw in a
  // string. Output after the run has finished (a stop that failed) must not change it, and output after
  // an error is not read: the run has already failed. The pieces of a long line are joined once, at its
  // LF, so a large event costs no more than its size.
  handleChunk(chunk) {
    // An init that comes while agy is being stopped must not send the prompt.
    if (this.exited || this.protocolError || (this.stopping && !this.ready)) {
      return;
    }
    let start = 0;
    let newlineIndex = chunk.indexOf("\n");
    while (newlineIndex !== -1) {
      this.lineParts.push(chunk.slice(start, newlineIndex));
      const line = this.lineParts.join("");
      this.lineParts = [];
      start = newlineIndex + 1;
      this.handleLine(line.endsWith("\r") ? line.slice(0, -1) : line);
      if (this.protocolError) {
        return;
      }
      newlineIndex = chunk.indexOf("\n", start);
    }
    if (start < chunk.length) {
      this.lineParts.push(chunk.slice(start));
    }
  }

  handleLine(line) {
    if (this.protocolError || !line.trim()) {
      return;
    }

    let event;
    try {
      event = JSON.parse(line);
    } catch {
      // Not the parser's message: it quotes a cut piece of the line, which could hold part of a key.
      this.fail(new Error(`\`agy\` printed a line that is not JSON: ${quoteLine(line)}`));
      return;
    }
    if (!isObject(event) || typeof event.event !== "string") {
      this.fail(new Error(`\`agy\` printed JSON that is not an event: ${quoteLine(line)}`));
      return;
    }
    // A tool that a later agy reports under a new event would pass the caller's checks unseen.
    if (!EVENT_TYPES.includes(event.event)) {
      this.fail(new Error(`\`agy\` printed an event of an unknown type: ${quoteLine(line)}`));
      return;
    }
    if (!isObject(event[event.event])) {
      this.fail(new Error(`\`agy\` printed an event without its data: ${quoteLine(line)}`));
      return;
    }

    try {
      this.handleEvent(event);
    } catch (error) {
      this.fail(error);
    }
  }

  /** @param {PrintModeEvent} event */
  handleEvent(event) {
    if (event.event === "init") {
      if (this.ready) {
        throw new Error("`agy` started twice in one run (a second init event).");
      }
      if (this.result) {
        throw new Error("`agy` sent its init event after its result event.");
      }
      this.options.onInit(event);
      this.ready = true;
      clearTimeout(this.initTimer);
      this.proc.stdin?.write(this.options.message, (error) => {
        this.messageSent = !error;
      });
      this.proc.stdin?.end();
      return;
    }
    // An agy that cannot sign in ends with a failed result and no init.
    const status = event.event === "result" ? event.result.status : null;
    const failedStart = !this.ready && typeof status === "string" && status !== "" && status !== "SUCCESS";
    if (!this.ready && !failedStart) {
      throw new Error(`\`agy\` sent a ${event.event} event before its init event.`);
    }
    if (event.event === "result") {
      if (this.result) {
        throw new Error("`agy` sent a second result event in one run.");
      }
      if (failedStart) {
        // No time limit may hide agy's own error. The wait after the result still ends the run.
        clearTimeout(this.initTimer);
        clearTimeout(this.timeoutTimer);
      }
      this.result = event.result;
      this.scheduleResultGrace();
    }
    this.eventHandler?.(event);
  }

  // The result event ends the run. A process that stays alive after it must not hold the job.
  scheduleResultGrace() {
    this.resultTimer = setTimeout(() => {
      if (!this.exited && !this.stopping) {
        this.forcedExit = true;
        this.close().catch(() => {});
      }
    }, this.graceMs());
  }

  finish(exit) {
    if (this.exited) {
      return;
    }
    this.exited = true;
    clearTimeout(this.initTimer);
    clearTimeout(this.resultTimer);
    clearTimeout(this.exitTimer);
    clearTimeout(this.timeoutTimer);
    untrackClient(this);
    this.resolveExit(exit);
  }

  // A failed kill must still end the run: the caller waits on exitPromise, which only the child's
  // close would settle.
  stopTree() {
    this.stopping ??= this.exited
      ? Promise.resolve()
      : stopChild(this.proc, this.options.terminateImpl).then(
          (outcome) => {
            // agy ended just before the stop reached it, so its exit code counts.
            if (outcome?.delivered === false) {
              this.forcedExit = false;
            }
          },
          (error) => {
            this.finish({
              exitCode: null,
              signal: null,
              error: new Error(`\`agy\` could not be stopped: ${error.message}`)
            });
            releaseChild(this.proc);
            throw error;
          }
        );
    return this.stopping;
  }

  async close() {
    await this.stopTree();
    await this.exitPromise;
  }
}
