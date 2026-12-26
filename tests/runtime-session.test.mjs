// Changed from upstream codex-plugin-cc (Apache-2.0), through copilot-plugin-cc: split out of
// tests/runtime.test.mjs; the session hook tests run the plugin's hook against the fake agy CLI.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import fs from "node:fs";
import net from "node:net";
import path from "node:path";
import process from "node:process";
import test from "node:test";
import { pathToFileURL } from "node:url";

import { findJob, GATE_HOOK, IS_WINDOWS, isAlive, readJobs, resolveStateDir, runCompanion, runScript, SESSION_HOOK, setUpAgy, waitFor, withEnv } from "./agy-helpers.mjs";
import { readFakeAgyRuns } from "./fake-agy-fixture.mjs";
import { makeTempDir, run } from "./helpers.mjs";

const HANG_WITH_CHILD = { actions: [{ hold: "closed" }, { hang: true }] };
const SESSION = "ANTIGRAVITY_COMPANION_SESSION_ID";
const API_KEY = "made-up-key-1234";

function setUpSession(behavior = "ok") {
  const agy = setUpAgy(behavior);
  return {
    ...agy,
    runs: () => readFakeAgyRuns(agy.binDir),
    companion: (args, env = {}) => runCompanion(args, { cwd: agy.workspace, env: { ...agy.env, ...env } }),
    hook: (event, input = {}, env = {}) =>
      runScript(SESSION_HOOK, [event], {
        cwd: agy.workspace,
        env: { ...agy.env, ...env },
        input: JSON.stringify({ cwd: agy.workspace, ...input })
      })
  };
}

// The hook's own function, run in this process so a test can put a stand-in for a stop.
const withCleanup = (agy, fn) =>
  withEnv(agy.env, async () => {
    const { cleanupSessionJobs } = await import(pathToFileURL(SESSION_HOOK).href);
    const state = await import("../plugins/antigravity/scripts/lib/state.mjs");
    const { terminateProcessTree } = await import("../plugins/antigravity/scripts/lib/process.mjs");
    return fn({ cleanupSessionJobs, terminateProcessTree, ...state });
  });

const addJobs = ({ updateState }, agy, sessionId, ...jobs) =>
  updateState(agy.workspace, (state) => {
    state.jobs.unshift(...jobs.map((job) => ({ status: "running", jobClass: "task", sessionId, ...job })));
  });

const startIdle = () => spawn(process.execPath, ["-e", "setInterval(() => {}, 1000)"], { stdio: "ignore" });

function readClosedSessions(dataDir) {
  try {
    return JSON.parse(fs.readFileSync(path.join(resolveStateDir({ dataDir }), "state.json"), "utf8")).closedSessions.map(({ id }) => id);
  } catch {
    return [];
  }
}

test("SessionStart writes the session id and Claude's plugin data folder as it is, or the fallback folder", async () => {
  const agy = setUpSession();
  const fallback = path.join(agy.home, ".antigravity-companion");
  for (const [dataDir, exported] of [["/data dir", "/data dir"], ["relative", "relative"], ["", fallback]]) {
    const envFile = path.join(makeTempDir(), "claude-env");
    // The companion export of another session must not go on.
    const env = { CLAUDE_ENV_FILE: envFile, CLAUDE_PLUGIN_DATA: dataDir, ANTIGRAVITY_COMPANION_PLUGIN_DATA: makeTempDir() };

    const result = await agy.hook("SessionStart", { session_id: "it's-1" }, env);

    assert.equal(result.status, 0, result.stderr);
    assert.equal(
      fs.readFileSync(envFile, "utf8"),
      `export ${SESSION}='it'"'"'s-1'\nexport ANTIGRAVITY_COMPANION_PLUGIN_DATA='${exported}'\n`
    );
  }
  assert.equal(fs.existsSync(path.join(agy.workspace, "relative")), false);
  assert.equal(fs.existsSync(fallback), false);
  // A command from Claude's Bash tool gets the exported value.
  const status = await agy.companion(["status"], { ANTIGRAVITY_COMPANION_PLUGIN_DATA: "relative" });
  assert.equal(status.status, 1);
  assert.match(status.stderr, /must be a full path/);
});

const shellQuote = (value) => `'${value.replaceAll("'", `'"'"'`)}'`;
const exportLines = (session, dataDir) =>
  `export ${SESSION}=${shellQuote(session)}\nexport ANTIGRAVITY_COMPANION_PLUGIN_DATA=${shellQuote(dataDir)}\n`;

test("SessionStart writes each variable once, and does not write the file again when nothing changed", async () => {
  const agy = setUpSession();
  const envFile = path.join(makeTempDir(), "claude-env");
  const start = () => agy.hook("SessionStart", { session_id: "s-1" }, { CLAUDE_ENV_FILE: envFile });
  const first = await start();
  assert.equal(first.status, 0, first.stderr);
  const longAgo = new Date("2020-01-01T00:00:00Z");
  fs.utimesSync(envFile, longAgo, longAgo);

  for (let count = 0; count < 3; count += 1) {
    const result = await start();
    assert.equal(result.status, 0, result.stderr);
  }

  assert.equal(fs.readFileSync(envFile, "utf8"), exportLines("s-1", agy.dataDir));
  assert.equal(fs.statSync(envFile).mtimeMs, longAgo.getTime());
});

test("SessionStart replaces all older copies of its variables, and keeps the lines of other programs", async (t) => {
  const agy = setUpSession();
  const dir = makeTempDir();
  const envFile = path.join(dir, "claude-env");
  const others = [
    "# caf\u00e9\nexport OTHER='one'\n",
    `export ${SESSION}_2='two'\n  export ${SESSION}='indented'\n`,
    `export ${SESSION}=plain\nexport LAST='a\nb'\n`
  ];
  const old = exportLines("old", "/old's\ndata");
  const newDataDir = "/new's $& $' \ndata";
  fs.writeFileSync(envFile, [others[0], old, old, others[1], exportLines("older", "/old's\ndata"), others[2]].join(""));

  const result = await agy.hook("SessionStart", { session_id: "new" }, { CLAUDE_ENV_FILE: envFile, CLAUDE_PLUGIN_DATA: newDataDir });

  assert.equal(result.status, 0, result.stderr);
  assert.equal(fs.readFileSync(envFile, "utf8"), others.join("") + exportLines("new", newDataDir));
  assert.deepEqual(fs.readdirSync(dir), ["claude-env"]);

  await t.test("a shell reads the new values and those of the other programs", (t) => {
    const names = [SESSION, "ANTIGRAVITY_COMPANION_PLUGIN_DATA", "OTHER", `${SESSION}_2`, "LAST"];
    const print = `. "$1"; printf '%s|' ${names.map((name) => `"$${name}"`).join(" ")}`;
    const shell = run("sh", ["-c", print, "sh", envFile.replaceAll("\\", "/")]);
    if (shell.error) {
      t.skip("this system has no sh on the PATH");
      return;
    }
    assert.equal(shell.stderr, "");
    assert.equal(shell.stdout, ["new", newDataDir, "one", "two", "a\nb", ""].join("|"));
  });
});

test("SessionStart gives an error and keeps the old file when the new one cannot take its place", async () => {
  const agy = setUpSession();
  const dir = makeTempDir();
  const envFile = path.join(dir, "claude-env");
  const old = `export OTHER='one'\n${exportLines("old", "/old")}`;
  fs.writeFileSync(envFile, old);
  const preload = path.join(makeTempDir(), "fail-rename.mjs");
  fs.writeFileSync(
    preload,
    `import fs from "node:fs";
fs.renameSync = () => {
  throw Object.assign(new Error("EIO: rename failed"), { code: "EIO" });
};
`
  );
  const NODE_OPTIONS = `${process.env.NODE_OPTIONS ?? ""} --import ${pathToFileURL(preload).href}`;

  const result = await agy.hook("SessionStart", { session_id: "new" }, { CLAUDE_ENV_FILE: envFile, NODE_OPTIONS });

  assert.equal(result.status, 1, result.stderr);
  assert.match(result.stderr, /EIO: rename failed/);
  assert.equal(fs.readFileSync(envFile, "utf8"), old);
  assert.deepEqual(fs.readdirSync(dir), ["claude-env"]);
});

test("SessionEnd uses Claude's plugin data folder, or the fallback, and gives only a note when the folder is refused", async () => {
  const agy = setUpSession();
  const inherited = makeTempDir();
  const env = { ANTIGRAVITY_COMPANION_PLUGIN_DATA: inherited };
  for (const [CLAUDE_PLUGIN_DATA, dataDir] of [[agy.dataDir, agy.dataDir], ["", path.join(agy.home, ".antigravity-companion")]]) {
    const result = await agy.hook("SessionEnd", { session_id: "ended" }, { ...env, CLAUDE_PLUGIN_DATA });
    assert.equal(result.status, 0, result.stderr);
    await waitFor(() => readClosedSessions(dataDir).includes("ended"));
  }
  assert.deepEqual(fs.readdirSync(inherited), []);

  const linked = makeTempDir();
  // A junction needs no extra rights on Windows.
  fs.symlinkSync(makeTempDir(), path.join(linked, "state"), IS_WINDOWS ? "junction" : "dir");
  for (const [dataDir, expected] of [
    [`relative-${API_KEY}`, /must be a full path, but it is "relative-\[GEMINI_API_KEY\]"/],
    [path.join(agy.workspace, "inside"), /overlap/],
    [linked, /is a link to another folder/]
  ]) {
    const result = await agy.hook("SessionEnd", { session_id: "ended" }, { CLAUDE_PLUGIN_DATA: dataDir, GEMINI_API_KEY: API_KEY });
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stderr, /^The session was not cleaned up\. /);
    assert.match(result.stderr, expected);
  }
  assert.deepEqual(fs.readdirSync(agy.workspace), []);
  assert.deepEqual(fs.readdirSync(linked), ["state"]);
});

// Windows can give the pid of a stopped process to a new one, so a live pid does not show that a stop
// failed. A connection does: the system closes it when its own process ends.
async function trackProcesses() {
  const sockets = new Map();
  const server = net.createServer((socket) => {
    socket.on("error", () => {});
    socket.on("data", (data) => sockets.set(Number(data), socket));
    socket.unref();
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  server.unref();
  const preload = path.join(makeTempDir(), "connect.cjs");
  fs.writeFileSync(
    preload,
    `const socket = require("node:net").connect(${server.address().port}, "127.0.0.1");
socket.on("error", () => {});
socket.write(String(process.pid));
socket.unref();
`
  );
  const nodeOptions = `${process.env.NODE_OPTIONS ?? ""} --require ${JSON.stringify(preload)}`;
  return { sockets, env: { NODE_OPTIONS: nodeOptions } };
}

test("SessionEnd returns within 1.5 s and its cleanup stops three running jobs, also an agy whose companion is dead, and removes only those jobs", async () => {
  const agy = setUpSession(HANG_WITH_CHILD);
  const ending = { [SESSION]: "ending-session" };
  const start = async (env, prompt) => {
    const launch = await agy.companion(["task", "--background", "--json", prompt], env);
    assert.equal(launch.status, 0, launch.stderr);
    const { jobId } = JSON.parse(launch.stdout);
    await waitFor(() => findJob(agy, jobId)?.agyPid, 30000);
    return findJob(agy, jobId);
  };
  const tracked = await trackProcesses();
  const jobs = await Promise.all([0, 1, 2].map((index) => start({ ...ending, ...tracked.env }, `run forever ${index}`)));
  await waitFor(() => agy.runs().filter((entry) => entry.child).length === 3, 30000);
  const pids = [...jobs.map((job) => job.pid), ...agy.runs().flatMap((entry) => [entry.pid, entry.child])];
  // A closed connection can be from a short-lived process that had the pid before.
  await waitFor(() => pids.every((pid) => tracked.sockets.get(pid)?.destroyed === false));
  const connections = pids.map((pid) => tracked.sockets.get(pid));
  // The first job's companion is gone, so only its record still names its agy.
  process.kill(jobs[0].pid, "SIGKILL");
  await waitFor(() => connections[0].destroyed);
  // On Windows, agy ends with its killed companion, and nothing can find the child that agy left.
  if (IS_WINDOWS) {
    process.kill(agy.runs().find((entry) => entry.pid === jobs[0].agyPid).child);
  }
  const other = await agy.companion(["task", "other session"], { [SESSION]: "other-session", FAKE_AGY_BEHAVIOR: "ok" });
  assert.equal(other.status, 0, other.stderr);

  const started = Date.now();
  const result = await agy.hook("SessionEnd", { session_id: "ending-session" });

  assert.equal(result.status, 0, result.stderr);
  assert.ok(Date.now() - started < 1500, `${Date.now() - started} ms`);
  await waitFor(() => connections.every((connection) => connection.destroyed));
  await waitFor(() => readJobs(agy).length === 1);
  assert.deepEqual(readJobs(agy).map((job) => [job.sessionId, job.status]), [["other-session", "completed"]]);
  await waitFor(() => jobs.every((job) => !fs.existsSync(job.logFile)) && agy.runFolders().length === 0);

  // The resumed session keeps its id, and can start a job again.
  const resumed = await start(ending, "after resume");
  const cancel = await agy.companion(["cancel", resumed.id], ending);
  assert.equal(cancel.status, 0, cancel.stderr);
});

test("SessionEnd keeps a job whose stop fails, with its run folder, and a job whose earlier stop did not finish", async () => {
  const agy = setUpSession();
  await withCleanup(agy, async ({ cleanupSessionJobs, terminateProcessTree, ensureRunDir, readJobFile, resolveJobFile, updateState }) => {
    const [worker, agyChild, oldAgy] = [0, 1, 2].map(startIdle);
    try {
      const runDir = ensureRunDir(agy.workspace, "task-running");
      addJobs(
        { updateState }, agy, "s-1",
        { id: "task-running", pid: worker.pid, agyPid: agyChild.pid, runDir },
        { id: "task-old-failed", status: "failed", pid: null, agyPid: oldAgy.pid },
        { id: "task-done", status: "completed" }
      );

      await cleanupSessionJobs(agy.workspace, "s-1", {
        terminateImpl: async (pid, options) => {
          if (pid === agyChild.pid) {
            throw new Error("taskkill failed");
          }
          return terminateProcessTree(pid, options);
        }
      });

      await waitFor(() => !isAlive(worker.pid));
      assert.deepEqual(readJobs(agy).map((job) => job.id).sort(), ["task-old-failed", "task-running"]);
      // The stopped companion's pid is cleared, so a later cancel never signals it after reuse.
      for (const job of [findJob(agy, "task-running"), readJobFile(resolveJobFile(agy.workspace, "task-running"))]) {
        assert.deepEqual([job.status, job.pid, job.agyPid, job.runDir], ["cancelled", null, agyChild.pid, runDir]);
      }
      assert.ok(fs.existsSync(runDir));
      // An old pid may belong to another program by now, so only a cancel stops it.
      assert.equal(findJob(agy, "task-old-failed").agyPid, oldAgy.pid);
      assert.ok(isAlive(oldAgy.pid));
    } finally {
      [worker, agyChild, oldAgy].forEach((child) => child.kill("SIGKILL"));
    }
  });
});

test("SessionEnd ends inside its budget when taskkill never ends, and keeps the job with its pids", async () => {
  const agy = setUpSession();
  await withCleanup(agy, async ({ cleanupSessionJobs, terminateProcessTree, updateState }) => {
    const { runCommandAsync } = await import("../plugins/antigravity/scripts/lib/process.mjs");
    addJobs({ updateState }, agy, "s-1", { id: "task-stalled", pid: 111111, agyPid: 222222 });
    // The real runner, with its time limit, on a command that never ends in place of taskkill.
    const runCommandImpl = (command, args, options) => runCommandAsync(process.execPath, ["-e", "setInterval(() => {}, 1000)"], options);

    const started = Date.now();
    await cleanupSessionJobs(agy.workspace, "s-1", {
      terminateImpl: (pid, options) => terminateProcessTree(pid, { ...options, platform: "win32", runCommandImpl, killImpl: () => true })
    });
    const elapsed = Date.now() - started;

    // The budget is 11500 ms; the stops end about 10000 ms after they start.
    assert.ok(elapsed < 11500, `${elapsed} ms`);
    const job = findJob(agy, "task-stalled");
    assert.deepEqual([job.status, job.pid, job.agyPid], ["cancelled", 111111, 222222]);
  });
});

test("SessionEnd clears a pid whose stop shows it has exited, keeps one that can still be stopped, and names a child it left", async () => {
  const agy = setUpSession();
  await withCleanup(agy, async ({ cleanupSessionJobs, updateState }) => {
    addJobs(
      { updateState }, agy, "s-1",
      { id: "task-orphan-only", pid: 111111, agyPid: 222222 },
      { id: "task-orphan-and-live", pid: 333333, agyPid: 444444 },
      { id: "task-two-orphans", pid: 555555, agyPid: 666666 }
    );
    const orphans = { 222222: 4321, 333333: 4321, 555555: 4321, 666666: 8765 };

    await cleanupSessionJobs(agy.workspace, "s-1", {
      terminateImpl: async (pid) => {
        if (orphans[pid]) {
          throw Object.assign(new Error("Still running."), { orphans: true, stillRunning: [orphans[pid]] });
        }
        if (pid === 444444) {
          throw new Error("taskkill failed");
        }
      }
    });

    for (const [id, agyPid, note] of [
      ["task-orphan-only", null, /^The Claude session ended\. PID 4321 kept running after its parent exited, .*shows it as an agy process, end it there\.$/],
      ["task-orphan-and-live", 444444, /PID 4321 kept running/],
      ["task-two-orphans", null, /PID 4321, PID 8765 kept running after their parents exited, .*shows them as agy processes, end them there\.$/]
    ]) {
      const job = findJob(agy, id);
      assert.deepEqual([job.pid, job.agyPid], [null, agyPid], id);
      assert.match(job.errorMessage, note);
    }
  });
});

test("SessionEnd does not stop a program that now has a job's pid; it removes that job, and notes the pid in one that stays", async () => {
  const agy = setUpSession();
  await withCleanup(agy, async ({ cleanupSessionJobs, terminateProcessTree, updateState }) => {
    const updatedAt = new Date(Date.now() - 60000).toISOString();
    const other = startIdle();
    try {
      const base = { updatedAt, pid: other.pid };
      addJobs({ updateState }, agy, "s-1", { ...base, id: "task-reused" }, { ...base, id: "task-reused-and-live", agyPid: 222222 });

      await cleanupSessionJobs(agy.workspace, "s-1", {
        // The real lookup, with more time than usual, because PowerShell can be slow.
        terminateImpl: async (pid, options) => {
          if (pid === 222222) {
            throw new Error("taskkill failed");
          }
          return terminateProcessTree(pid, { ...options, deadline: Date.now() + 30000 });
        }
      });

      assert.ok(other.exitCode === null && other.signalCode === null);
      const jobs = readJobs(agy);
      assert.deepEqual(jobs.map((job) => job.id), ["task-reused-and-live"]);
      assert.deepEqual([jobs[0].pid, jobs[0].agyPid], [null, 222222]);
      assert.equal(
        jobs[0].errorMessage,
        `The Claude session ended. PID ${other.pid} now belongs to another program, so it was not stopped.`
      );
      // The save changes updatedAt, so the mark keeps the time from before it.
      assert.deepEqual(jobs[0].agyPidMark, { savedAt: Date.parse(updatedAt) });
    } finally {
      other.kill("SIGKILL");
    }
  });
});

test("SessionEnd still closes the session and stops a job whose job file cannot be written", async (t) => {
  const agy = setUpSession();
  await withCleanup(agy, async ({ cleanupSessionJobs, resolveJobFile, updateState }) => {
    const worker = startIdle();
    try {
      addJobs({ updateState }, agy, "s-1", { id: "task-unwritable", pid: worker.pid });
      // A folder where the job file should be: no file can replace it.
      const jobFile = resolveJobFile(agy.workspace, "task-unwritable");
      fs.mkdirSync(path.join(jobFile, "blocker"), { recursive: true });
      const tries = [];
      const { renameSync } = fs;
      t.mock.method(fs, "renameSync", (from, to) => {
        if (to === jobFile) {
          tries.push(Date.now());
        }
        return renameSync(from, to);
      });

      await cleanupSessionJobs(agy.workspace, "s-1");

      // Only a short retry, not the state's 2 s: a slow computer can delay one try past it, never two.
      const lateTries = tries.filter((time) => time - tries[0] >= 1000);
      assert.ok(tries.length > 0, "no try to write the job file");
      assert.ok(lateTries.length <= 1, `${lateTries.length} of ${tries.length} tries came late`);
      await waitFor(() => !isAlive(worker.pid));
      assert.deepEqual(readClosedSessions(agy.dataDir), ["s-1"]);
      assert.equal(findJob(agy, "task-unwritable"), null);
    } finally {
      worker.kill("SIGKILL");
    }
  });
});

test("the cleanup ends within its budget and changes nothing while a live process holds the state lock", async () => {
  const agy = setUpSession();
  assert.equal((await agy.companion(["task", "first"], { [SESSION]: "s-1" })).status, 0);
  const stateFile = path.join(resolveStateDir(agy), "state.json");
  const before = fs.readFileSync(stateFile);
  fs.writeFileSync(`${stateFile}.lock`, JSON.stringify({ pid: process.pid, token: "held-by-test" }));
  const started = Date.now();

  await withCleanup(agy, ({ cleanupSessionJobs }) =>
    assert.rejects(cleanupSessionJobs(agy.workspace, "s-1"), /Timed out after \d+ ms waiting for the state lock/)
  );

  assert.ok(Date.now() - started < 13000, `${Date.now() - started} ms`);
  assert.ok(fs.readFileSync(stateFile).equals(before));
});

test("after SessionEnd, a companion or a gate from before the close starts no job, while a new companion can", async () => {
  const agy = setUpSession();
  // A new workspace has no state yet; the close is recorded all the same.
  assert.equal((await agy.hook("SessionEnd", { session_id: "s-1" })).status, 0);
  await waitFor(() => readClosedSessions(agy.dataDir).includes("s-1"));

  await withEnv({ ...agy.env, [SESSION]: "s-1" }, async () => {
    const { enqueueBackgroundTask } = await import("../plugins/antigravity/scripts/antigravity-companion.mjs");
    const { createJobRecord, guardAgyStart, runTrackedJob } = await import("../plugins/antigravity/scripts/lib/tracked-jobs.mjs");
    const { updateState } = await import("../plugins/antigravity/scripts/lib/state.mjs");
    const { runStopReview } = await import(pathToFileURL(GATE_HOOK).href);
    const ended = /Claude session s-1 has ended/;
    // This test process started before the close, like a companion that was still reading its prompt.
    const job = createJobRecord({ id: "task-first", jobClass: "task", workspaceRoot: agy.workspace });
    await assert.rejects(runTrackedJob(job, () => assert.fail("the runner must not run")), ended);
    await assert.rejects(
      enqueueBackgroundTask(agy.workspace, { ...job, title: "Antigravity Task" }, { cwd: agy.workspace, prompt: "x", jobId: job.id }, {
        spawnWorkerImpl: () => assert.fail("no worker may start")
      }),
      ended
    );
    addJobs({ updateState }, agy, "s-1", { id: "task-claimed", pid: process.pid });
    assert.throws(() => guardAgyStart(agy.workspace, "task-claimed")(() => assert.fail("agy must not start")), ended);
    // The companion of a gate counts from the start of the hook.
    const review = await runStopReview(agy.workspace, { session_id: "s-1", last_assistant_message: "Edited." });
    assert.equal(review.ok, false);
    assert.match(review.reason, ended);
  });
  assert.deepEqual(agy.runs(), []);

  const resumed = await agy.companion(["task", "after resume"], { [SESSION]: "s-1" });
  assert.equal(resumed.status, 0, resumed.stderr);
  assert.equal(agy.runs().length, 1);
});
