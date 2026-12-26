// Changed from upstream codex-plugin-cc (Apache-2.0), through copilot-plugin-cc: renamed for the
// antigravity plugin; the fallback state root is in the home folder; adds tests for the state lock,
// pruning, closed sessions, owner-only folders and files, and the place of the plugin data folder.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import { pathToFileURL } from "node:url";
import test from "node:test";
import assert from "node:assert/strict";

import { deadPid, initGitRepo, makeTempDir } from "./helpers.mjs";
import { resolveCancelableJob } from "../plugins/antigravity/scripts/lib/job-control.mjs";
import { markSelf } from "../plugins/antigravity/scripts/lib/process.mjs";
import { findGitMarkerRoot, resolveWorkspaceRoot } from "../plugins/antigravity/scripts/lib/workspace.mjs";
import { appendLogBlock, appendLogLine, createJobLogFile } from "../plugins/antigravity/scripts/lib/tracked-jobs.mjs";
import {
  assertPluginDataPlacement,
  ensureAgyHomeDir,
  ensureOwnerOnlyDir,
  ensurePluginDataDir,
  ensureRunDir,
  ensureStateDir,
  listJobs,
  loadState,
  resolveJobFile,
  resolveJobLogFile,
  resolveAgyHomeDir,
  resolvePluginDataDir,
  resolveRealPath,
  resolveRunDir,
  resolveRunsDir,
  resolveStateDir,
  resolveStateFile,
  setConfig,
  updateState,
  upsertJob,
  writeJobFile
} from "../plugins/antigravity/scripts/lib/state.mjs";

const STATE_MODULE_URL = new URL("../plugins/antigravity/scripts/lib/state.mjs", import.meta.url).href;

// Tests that write state never touch the real fallback folder in the home folder.
process.env.CLAUDE_PLUGIN_DATA = makeTempDir();

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function writeLock(lockFile, owner) {
  fs.mkdirSync(path.dirname(lockFile), { recursive: true });
  fs.writeFileSync(lockFile, JSON.stringify(owner), "utf8");
}

function addJobWithFiles(workspace, job) {
  const logFile = resolveJobLogFile(workspace, job.id);
  fs.writeFileSync(logFile, `log ${job.id}\n`, "utf8");
  fs.writeFileSync(resolveJobFile(workspace, job.id), JSON.stringify({ id: job.id }), "utf8");
  return { ...job, logFile };
}

test("resolveStateDir falls back to a per-workspace folder under the home folder", () => {
  const workspace = makeTempDir();
  const previousPluginDataDir = process.env.CLAUDE_PLUGIN_DATA;
  delete process.env.CLAUDE_PLUGIN_DATA;

  try {
    const stateDir = resolveStateDir(workspace);
    const fallbackRoot = path.join(os.homedir(), ".antigravity-companion", "state");

    assert.equal(path.dirname(stateDir), fallbackRoot);
    assert.match(path.basename(stateDir), /.+-[a-f0-9]{16}$/);
  } finally {
    process.env.CLAUDE_PLUGIN_DATA = previousPluginDataDir;
  }
});

test("the fallback folder is made owner-only, also when it already exists", { skip: process.platform === "win32" }, () => {
  const home = makeTempDir();
  const fallbackDir = path.join(home, ".antigravity-companion");
  fs.mkdirSync(fallbackDir, { mode: 0o777 });
  fs.chmodSync(fallbackDir, 0o775);
  const previous = { home: process.env.HOME, pluginData: process.env.CLAUDE_PLUGIN_DATA, umask: process.umask(0o002) };
  process.env.HOME = home;
  delete process.env.CLAUDE_PLUGIN_DATA;

  try {
    updateState(makeTempDir(), (state) => {
      state.config.stopReviewGate = true;
    });

    assert.equal(fs.statSync(fallbackDir).mode & 0o777, 0o700);
  } finally {
    process.umask(previous.umask);
    process.env.HOME = previous.home;
    process.env.CLAUDE_PLUGIN_DATA = previous.pluginData;
  }
});

test("the fallback folder is made owner-only also when the companion's export names it", { skip: process.platform === "win32" }, () => {
  const home = makeTempDir();
  const fallbackDir = path.join(home, ".antigravity-companion");
  fs.mkdirSync(fallbackDir, { mode: 0o777 });
  fs.chmodSync(fallbackDir, 0o755);
  const previousHome = process.env.HOME;
  process.env.HOME = home;

  try {
    assert.equal(ensurePluginDataDir({ ANTIGRAVITY_COMPANION_PLUGIN_DATA: fallbackDir }), fallbackDir);
    assert.equal(fs.statSync(fallbackDir).mode & 0o777, 0o700);
  } finally {
    process.env.HOME = previousHome;
  }
});

test("ensurePluginDataDir leaves the fallback folder alone when only the companion's export is set", { skip: process.platform === "win32" }, () => {
  const home = makeTempDir();
  const dataDir = path.join(makeTempDir(), "data");
  const previousHome = process.env.HOME;
  process.env.HOME = home;

  try {
    assert.equal(ensurePluginDataDir({ ANTIGRAVITY_COMPANION_PLUGIN_DATA: dataDir }), dataDir);
    assert.equal(fs.existsSync(dataDir), true);
    assert.equal(fs.existsSync(path.join(home, ".antigravity-companion")), false);
  } finally {
    process.env.HOME = previousHome;
  }
});

test("the companion's own data folder export wins over a CLAUDE_PLUGIN_DATA that another plugin exported", () => {
  const [own, other] = [path.resolve("own"), path.resolve("other")];
  assert.equal(resolvePluginDataDir({ CLAUDE_PLUGIN_DATA: other, ANTIGRAVITY_COMPANION_PLUGIN_DATA: own }), own);
  assert.equal(resolvePluginDataDir({ CLAUDE_PLUGIN_DATA: own }), own);
});

test("resolveStateDir uses CLAUDE_PLUGIN_DATA when it is provided", () => {
  const workspace = makeTempDir();
  const pluginDataDir = makeTempDir();
  const previousPluginDataDir = process.env.CLAUDE_PLUGIN_DATA;
  process.env.CLAUDE_PLUGIN_DATA = pluginDataDir;

  try {
    const stateDir = resolveStateDir(workspace);

    assert.equal(stateDir.startsWith(path.join(pluginDataDir, "state")), true);
    assert.match(path.basename(stateDir), /.+-[a-f0-9]{16}$/);
    assert.match(stateDir, new RegExp(`^${escapeRegExp(path.join(pluginDataDir, "state"))}`));
  } finally {
    process.env.CLAUDE_PLUGIN_DATA = previousPluginDataDir;
  }
});

test("updateState prunes dropped job artifacts when indexed jobs exceed the cap", () => {
  const workspace = makeTempDir();
  const stateFile = resolveStateFile(workspace);
  fs.mkdirSync(path.dirname(stateFile), { recursive: true });

  const jobs = Array.from({ length: 51 }, (_, index) => {
    const jobId = `job-${index}`;
    const updatedAt = new Date(Date.UTC(2026, 0, 1, 0, index, 0)).toISOString();
    const logFile = resolveJobLogFile(workspace, jobId);
    const jobFile = resolveJobFile(workspace, jobId);
    fs.writeFileSync(logFile, `log ${jobId}\n`, "utf8");
    fs.writeFileSync(jobFile, JSON.stringify({ id: jobId, status: "completed" }, null, 2), "utf8");
    return {
      id: jobId,
      status: "completed",
      logFile,
      updatedAt,
      createdAt: updatedAt
    };
  });

  // A run folder left by a killed run goes with its job.
  for (const jobId of ["job-0", "job-50"]) {
    fs.writeFileSync(path.join(ensureRunDir(workspace, jobId), "settings.json"), "{}\n", "utf8");
  }

  fs.writeFileSync(
    stateFile,
    `${JSON.stringify(
      {
        version: 1,
        config: { stopReviewGate: false },
        jobs
      },
      null,
      2
    )}\n`,
    "utf8"
  );

  updateState(workspace, (state) => {
    state.jobs = jobs;
  });

  const prunedJobFile = resolveJobFile(workspace, "job-0");
  const retainedJobFile = resolveJobFile(workspace, "job-50");
  const retainedLogFile = resolveJobLogFile(workspace, "job-50");
  const jobsDir = path.dirname(prunedJobFile);

  assert.equal(fs.existsSync(retainedJobFile), true);
  assert.equal(fs.existsSync(retainedLogFile), true);

  const savedState = JSON.parse(fs.readFileSync(stateFile, "utf8"));
  assert.equal(savedState.jobs.length, 50);
  assert.deepEqual(
    savedState.jobs.map((job) => job.id),
    Array.from({ length: 50 }, (_, index) => `job-${50 - index}`)
  );
  assert.deepEqual(
    fs.readdirSync(jobsDir).sort(),
    Array.from({ length: 50 }, (_, index) => `job-${index + 1}`).flatMap((jobId) => [`${jobId}.json`, `${jobId}.log`]).sort()
  );
  assert.equal(fs.existsSync(resolveRunDir("job-0")), false);
  assert.equal(fs.existsSync(path.join(resolveRunDir("job-50"), "settings.json")), true);
});

test("updateState refuses to save over a state file it cannot parse", () => {
  const workspace = makeTempDir();
  const stateFile = resolveStateFile(workspace);
  fs.mkdirSync(path.dirname(stateFile), { recursive: true });
  fs.writeFileSync(stateFile, "{ not json", "utf8");

  assert.throws(
    () => upsertJob(workspace, { id: "task-new", status: "running" }),
    new RegExp(`Cannot read the job state ${escapeRegExp(stateFile)} .*It was not changed\\. Fix or delete it and retry\\.`)
  );
  assert.equal(fs.readFileSync(stateFile, "utf8"), "{ not json");
});

function stateWithPrunableJob(workspace) {
  const oldJob = addJobWithFiles(workspace, {
    id: "task-old",
    status: "completed",
    updatedAt: new Date(Date.UTC(2026, 0, 1)).toISOString()
  });
  const newerJobs = Array.from({ length: 50 }, (_, index) =>
    addJobWithFiles(workspace, {
      id: `task-new-${index}`,
      status: "completed",
      updatedAt: new Date(Date.UTC(2026, 1, 1, 0, index)).toISOString()
    })
  );
  return { oldJob, newerJobs };
}

test("a failed state save removes no job files", (t) => {
  const workspace = makeTempDir();
  const { oldJob, newerJobs } = stateWithPrunableJob(workspace);
  const stateFile = resolveStateFile(workspace);
  t.mock.method(fs, "renameSync", () => {
    throw Object.assign(new Error("disk full"), { code: "ENOSPC" });
  });

  assert.throws(
    () =>
      updateState(workspace, (state) => {
        state.jobs = [oldJob, ...newerJobs];
      }),
    /disk full/
  );

  assert.equal(fs.existsSync(stateFile), false);
  assert.equal(fs.existsSync(resolveJobFile(workspace, "task-old")), true);
  assert.equal(fs.existsSync(oldJob.logFile), true);
});

test("jobs added and pruned in the same update lose their files", () => {
  const workspace = makeTempDir();
  const { oldJob, newerJobs } = stateWithPrunableJob(workspace);

  updateState(workspace, (state) => {
    state.jobs = [oldJob, ...newerJobs];
  });

  assert.equal(listJobs(workspace).length, 50);
  assert.equal(fs.existsSync(resolveJobFile(workspace, "task-old")), false);
  assert.equal(fs.existsSync(oldJob.logFile), false);
  assert.equal(fs.existsSync(resolveJobFile(workspace, "task-new-0")), true);
});

test("a job file that cannot be removed after the save does not fail the update", (t) => {
  const workspace = makeTempDir();
  const { oldJob, newerJobs } = stateWithPrunableJob(workspace);
  const runDir = ensureRunDir(workspace, oldJob.id);
  const failingUnlink = t.mock.method(fs, "unlinkSync", () => {
    throw Object.assign(new Error("file in use"), { code: "EBUSY" });
  });

  updateState(workspace, (state) => {
    state.jobs = [oldJob, ...newerJobs];
  });

  assert.ok(failingUnlink.mock.callCount() > 0, "the pruned job's files were never deleted");
  assert.equal(listJobs(workspace).length, 50);
  assert.equal(listJobs(workspace).some((job) => job.id === "task-old"), false);
  // The run folder is removed even though the job's other files could not be.
  assert.equal(fs.existsSync(runDir), false);
});

test("files of a removed job that are locked do not fail an update, and a later update deletes them", (t) => {
  useDataDir(t, makeTempDir());
  const workspace = makeTempDir();
  const job = addJobWithFiles(workspace, { id: "task-locked", status: "completed" });
  const items = [resolveJobFile(workspace, job.id), job.logFile, ensureRunDir(workspace, job.id)];
  const removedJobs = () => JSON.parse(fs.readFileSync(resolveStateFile(workspace), "utf8")).removedJobs;
  const lock = (method) => {
    const original = fs[method];
    return t.mock.method(fs, method, (file, ...args) => {
      if (items.includes(file)) {
        throw Object.assign(new Error("file in use"), { code: "EBUSY" });
      }
      return original(file, ...args);
    });
  };
  const locks = [lock("unlinkSync"), lock("rmSync")];

  dropJob(workspace, job);
  locks.push(lock("lstatSync"));
  setConfig(workspace, "stopReviewGate", true);

  assert.deepEqual(items.map((item) => fs.existsSync(item)), [true, true, true]);
  assert.deepEqual(removedJobs(), ["task-locked"]);

  locks.forEach((held) => held.mock.restore());
  // A job that is being created has files before it is in the state.
  const created = addJobWithFiles(workspace, { id: "task-created", status: "running" });
  setConfig(workspace, "stopReviewGate", false);

  assert.deepEqual(items.map((item) => fs.existsSync(item)), [false, false, false]);
  assert.equal(fs.existsSync(created.logFile), true);
  setConfig(workspace, "stopReviewGate", false);
  assert.deepEqual(removedJobs(), []);
});

test("a list of removed jobs that names a listed job, or is damaged, deletes no file of another job", () => {
  const workspace = makeTempDir();
  const listed = addJobWithFiles(workspace, { id: "task-listed", status: "completed" });
  const other = addJobWithFiles(workspace, { id: "task-other", status: "completed" });
  for (const removedJobs of [["task-listed"], ["TASK-OTHER", "../jobs/task-other", ["task-other"], null, 1], "task-other"]) {
    fs.writeFileSync(resolveStateFile(workspace), JSON.stringify({ jobs: [listed], removedJobs }));
    setConfig(workspace, "stopReviewGate", true);
    for (const job of [listed, other]) {
      assert.equal(fs.existsSync(job.logFile), true);
      assert.equal(fs.existsSync(resolveJobFile(workspace, job.id)), true);
    }
  }
});

test("an older running job, or a finished one whose stop did not finish, survives 55 newer finished jobs and can still be cancelled", () => {
  const workspace = makeTempDir();
  const runningJob = addJobWithFiles(workspace, {
    id: "task-running",
    status: "running",
    pid: process.pid,
    updatedAt: new Date(Date.UTC(2026, 0, 1)).toISOString()
  });
  const pendingStop = addJobWithFiles(workspace, {
    id: "task-pending-stop",
    status: "cancelled",
    agyPid: process.pid,
    updatedAt: new Date(Date.UTC(2026, 0, 1)).toISOString()
  });
  const failedStop = addJobWithFiles(workspace, {
    id: "task-failed-stop",
    status: "failed",
    agyPid: process.pid,
    updatedAt: new Date(Date.UTC(2026, 0, 1)).toISOString()
  });
  const finishedJobs = Array.from({ length: 55 }, (_, index) =>
    addJobWithFiles(workspace, {
      id: `task-done-${index}`,
      status: "completed",
      updatedAt: new Date(Date.UTC(2026, 1, 1, 0, index)).toISOString()
    })
  );

  updateState(workspace, (state) => {
    state.jobs = [runningJob, pendingStop, failedStop, ...finishedJobs];
  });

  const jobs = listJobs(workspace);
  assert.equal(jobs.filter((job) => job.status === "completed").length, 50);
  for (const job of [runningJob, pendingStop, failedStop]) {
    assert.ok(jobs.some((entry) => entry.id === job.id), job.id);
    assert.equal(fs.existsSync(resolveJobFile(workspace, job.id)), true, job.id);
    assert.equal(fs.existsSync(job.logFile), true, job.id);
    assert.equal(resolveCancelableJob(workspace, job.id).job.id, job.id);
  }
});

test("a folder that another process makes during the placement check is not taken for a broken link", (t) => {
  const dir = fs.realpathSync.native(makeTempDir());
  const native = fs.realpathSync.native;
  let calls = 0;
  t.mock.method(fs.realpathSync, "native", (file) => {
    calls += 1;
    if (calls === 1) {
      throw Object.assign(new Error("ENOENT"), { code: "ENOENT" });
    }
    return native(file);
  });

  assert.equal(resolveRealPath(dir), dir);
});

test("processes that add jobs at the same time all keep their records and logs", async () => {
  const workspace = makeTempDir();
  const processCount = 6;
  const jobsPerProcess = 5;
  const script = `
import fs from "node:fs";
const { resolveJobLogFile, upsertJob, writeJobFile } = await import(${JSON.stringify(STATE_MODULE_URL)});
const [workspace, tag] = process.argv.slice(1);
for (let index = 0; index < ${jobsPerProcess}; index += 1) {
  const id = "task-" + tag + "-" + index;
  const logFile = resolveJobLogFile(workspace, id);
  fs.writeFileSync(logFile, "log\\n");
  writeJobFile(workspace, id, { id });
  upsertJob(workspace, { id, status: "running", pid: process.pid, logFile }, { lockTimeoutMs: 20000 });
}`;

  const exits = Array.from({ length: processCount }, (_, index) => {
    const child = spawn(process.execPath, ["--input-type=module", "-e", script, workspace, `p${index}`], {
      env: process.env,
      stdio: ["ignore", "ignore", "pipe"]
    });
    let stderr = "";
    child.stderr.on("data", (chunk) => {
      stderr += chunk;
    });
    return new Promise((resolve) => child.once("exit", (code) => resolve({ code, stderr })));
  });
  for (const { code, stderr } of await Promise.all(exits)) {
    assert.equal(code, 0, stderr);
  }

  const jobs = listJobs(workspace);
  assert.equal(jobs.length, processCount * jobsPerProcess);
  for (const job of jobs) {
    assert.equal(fs.existsSync(resolveJobFile(workspace, job.id)), true);
    assert.equal(fs.existsSync(job.logFile), true);
    assert.equal(resolveCancelableJob(workspace, job.id).job.id, job.id);
  }
});

test("updateState reclaims a lock whose owner is dead", () => {
  const workspace = makeTempDir();
  const lockFile = `${resolveStateFile(workspace)}.lock`;
  writeLock(lockFile, { pid: deadPid(), token: "dead-owner" });

  updateState(workspace, (state) => {
    state.config.stopReviewGate = true;
  });

  assert.equal(loadState(workspace).config.stopReviewGate, true);
  assert.equal(fs.existsSync(lockFile), false);
});

// The mark of a process that has ended, whatever process has its pid now.
const ENDED_MARK =
  process.platform === "win32" ? { pipe: "antigravity-companion-ended" } : { start: "an earlier start", savedAt: Date.now() };

test("a lock and a reclaim level whose owner's pid now belongs to another process are passed", () => {
  const workspace = makeTempDir();
  const lockFile = `${resolveStateFile(workspace)}.lock`;
  // This process has the pid, but it never took these locks.
  writeLock(lockFile, { pid: process.pid, token: "ended-owner", mark: ENDED_MARK });
  writeLock(`${lockFile}.reclaim`, { pid: process.pid, token: TOKEN_1, mark: ENDED_MARK });

  updateState(workspace, (state) => {
    state.config.stopReviewGate = true;
  });

  assert.equal(loadState(workspace).config.stopReviewGate, true);
  assert.equal(fs.existsSync(lockFile), false);
});

test("a lock names its owner's mark, and a live owner keeps the lock, also when the lookup fails", (t) => {
  const workspace = makeTempDir();
  const lockFile = `${resolveStateFile(workspace)}.lock`;
  let owner = null;
  updateState(workspace, () => {
    owner = JSON.parse(fs.readFileSync(lockFile, "utf8"));
  });
  assert.deepEqual(owner.mark, markSelf());
  assert.ok(process.platform === "win32" ? owner.mark.pipe : owner.mark.start, JSON.stringify(owner.mark));
  const assertHeld = (mark) => {
    writeLock(lockFile, { ...owner, mark });
    assert.throws(() => updateState(workspace, () => {}, { lockTimeoutMs: 100 }), /holds the lock; retry when it finishes/);
    assert.equal(JSON.parse(fs.readFileSync(lockFile, "utf8")).token, owner.token);
  };

  assertHeld(owner.mark);
  // An owner whose pipe or start time could not be read counts by its pid.
  assertHeld({ savedAt: 1 });
  if (process.platform !== "darwin") {
    const lookup = process.platform === "win32" ? "readdirSync" : "readFileSync";
    const original = fs[lookup];
    let failed = 0;
    t.mock.method(fs, lookup, (file, ...rest) => {
      if (/^(\\\\\.\\pipe|\/proc)/.test(String(file))) {
        failed += 1;
        throw new Error("lookup failed");
      }
      return original(file, ...rest);
    });
    assertHeld(ENDED_MARK);
    assert.ok(failed > 0);
    t.mock.restoreAll();
  }
  fs.rmSync(lockFile, { force: true });
});

test("a lock held by a live process stays, however old, and the waiting update changes nothing", async () => {
  const workspace = makeTempDir();
  updateState(workspace, (state) => {
    state.config.stopReviewGate = false;
  });
  const stateFile = resolveStateFile(workspace);
  const before = fs.readFileSync(stateFile, "utf8");
  const holder = spawn(process.execPath, ["-e", "setInterval(() => {}, 1000)"], { stdio: "ignore" });
  const lockFile = `${stateFile}.lock`;
  writeLock(lockFile, { pid: holder.pid, token: "live-owner" });
  const longAgo = new Date(Date.now() - 24 * 3600 * 1000);
  fs.utimesSync(lockFile, longAgo, longAgo);

  try {
    assert.throws(
      () =>
        updateState(
          workspace,
          (state) => {
            state.config.stopReviewGate = true;
          },
          { lockTimeoutMs: 300 }
        ),
      new RegExp(`Timed out after 300 ms waiting for the state lock .*Process ${holder.pid} holds the lock`)
    );

    assert.equal(fs.readFileSync(stateFile, "utf8"), before);
    assert.equal(JSON.parse(fs.readFileSync(lockFile, "utf8")).token, "live-owner");
  } finally {
    holder.kill();
    fs.rmSync(lockFile, { force: true });
  }
});

test(
  "an update waits for a reader that holds the state file open, instead of failing to replace it",
  { skip: process.platform !== "win32" && "only Windows refuses to replace an open file" },
  async () => {
    const workspace = makeTempDir();
    updateState(workspace, (state) => {
      state.config.stopReviewGate = false;
    });
    const stateFile = resolveStateFile(workspace);
    const reader = spawn(
      process.execPath,
      ["-e", "const fd = require('fs').openSync(process.argv[1], 'r'); console.log('open'); setTimeout(() => require('fs').closeSync(fd), 300);", stateFile],
      { stdio: ["ignore", "pipe", "ignore"] }
    );
    await new Promise((resolve) => reader.stdout.once("data", resolve));

    updateState(workspace, (state) => {
      state.config.stopReviewGate = true;
    });

    assert.equal(loadState(workspace).config.stopReviewGate, true);
  }
);

test(
  "an update with a deadline stops waiting for a reader at that deadline and changes nothing",
  { skip: process.platform !== "win32" && "only Windows refuses to replace an open file" },
  async () => {
    const workspace = makeTempDir();
    updateState(workspace, (state) => {
      state.config.stopReviewGate = false;
    });
    const stateFile = resolveStateFile(workspace);
    const reader = spawn(
      process.execPath,
      ["-e", "const fd = require('fs').openSync(process.argv[1], 'r'); console.log('open'); setTimeout(() => require('fs').closeSync(fd), 5000);", stateFile],
      { stdio: ["ignore", "pipe", "ignore"] }
    );
    try {
      await new Promise((resolve) => reader.stdout.once("data", resolve));
      const started = Date.now();

      assert.throws(() =>
        updateState(
          workspace,
          (state) => {
            state.config.stopReviewGate = true;
          },
          { deadline: Date.now() + 300 }
        )
      );

      assert.ok(Date.now() - started < 1500, `${Date.now() - started} ms`);
      assert.equal(loadState(workspace).config.stopReviewGate, false);
    } finally {
      reader.kill();
    }
  }
);

test("a lock with no readable owner stays, and the error says how to clear it", () => {
  const workspace = makeTempDir();
  const lockFile = `${resolveStateFile(workspace)}.lock`;
  fs.mkdirSync(path.dirname(lockFile), { recursive: true });
  for (const content of ["", JSON.stringify({ pid: 0, token: "x" }), JSON.stringify({ pid: -1, token: "x" })]) {
    fs.writeFileSync(lockFile, content, "utf8");

    assert.throws(
      () => updateState(workspace, () => {}, { lockTimeoutMs: 200 }),
      /The lock has no readable owner; if no Antigravity companion is running, delete it and retry\./
    );
    assert.equal(fs.existsSync(lockFile), true);
  }
});

test("a lock whose owner cannot be written is removed, so a later update succeeds", (t) => {
  const workspace = makeTempDir();
  const lockFile = `${resolveStateFile(workspace)}.lock`;
  const writeFileSync = fs.writeFileSync;
  const failingWrite = t.mock.method(fs, "writeFileSync", (target, ...rest) => {
    if (typeof target === "number") {
      throw Object.assign(new Error("disk full"), { code: "ENOSPC" });
    }
    return writeFileSync(target, ...rest);
  });

  assert.throws(() => updateState(workspace, () => {}), /disk full/);
  assert.equal(fs.existsSync(lockFile), false);

  failingWrite.mock.restore();
  updateState(workspace, (state) => {
    state.config.stopReviewGate = true;
  });
  assert.equal(loadState(workspace).config.stopReviewGate, true);
});

test("a lock file appears only with its owner already in it, and no temp file stays behind", (t) => {
  const workspace = makeTempDir();
  const lockFile = `${resolveStateFile(workspace)}.lock`;
  const openSync = fs.openSync;
  t.mock.method(fs, "openSync", (target, ...rest) => {
    assert.ok(!String(target).endsWith(".lock"), `opened the lock name ${target} directly`);
    return openSync(target, ...rest);
  });
  const linkSync = fs.linkSync;
  const links = t.mock.method(fs, "linkSync", (source, target) => {
    assert.equal(target, lockFile);
    assert.equal(JSON.parse(fs.readFileSync(source, "utf8")).pid, process.pid);
    return linkSync(source, target);
  });

  updateState(workspace, () => {
    assert.equal(JSON.parse(fs.readFileSync(lockFile, "utf8")).pid, process.pid);
  });

  assert.equal(links.mock.callCount(), 1);
  assert.equal(fs.existsSync(lockFile), false);
  assert.deepEqual(fs.readdirSync(path.dirname(lockFile)).filter((name) => name.endsWith(".tmp")), []);
});

test("an owner file that cannot be written is removed, and no lock is made", (t) => {
  const workspace = makeTempDir();
  const lockFile = `${resolveStateFile(workspace)}.lock`;
  const writeFileSync = fs.writeFileSync;
  t.mock.method(fs, "writeFileSync", (target, ...rest) => {
    if (typeof target === "number") {
      throw Object.assign(new Error("disk full"), { code: "ENOSPC" });
    }
    return writeFileSync(target, ...rest);
  });

  assert.throws(() => updateState(workspace, () => {}), /disk full/);

  assert.equal(fs.existsSync(lockFile), false);
  assert.deepEqual(fs.readdirSync(path.dirname(lockFile)).filter((name) => name.endsWith(".tmp")), []);
});

test("a reclaim lock appears only with its owner already in it, and no temp file stays behind", (t) => {
  const workspace = makeTempDir();
  const lockFile = `${resolveStateFile(workspace)}.lock`;
  writeLock(lockFile, { pid: deadPid(), token: "dead-owner" });
  fs.writeFileSync(`${lockFile}.reclaim.999999.dead-empty.tmp`, "", "utf8");
  const linkSync = fs.linkSync;
  const links = t.mock.method(fs, "linkSync", (source, target) => {
    assert.equal(JSON.parse(fs.readFileSync(source, "utf8")).pid, process.pid, `${target} linked from a file with no owner`);
    return linkSync(source, target);
  });

  updateState(workspace, (state) => {
    state.config.stopReviewGate = true;
  });

  assert.deepEqual(links.mock.calls.map((call) => path.basename(call.arguments[1])), ["state.json.lock", "state.json.lock.reclaim", "state.json.lock"]);
  assert.equal(loadState(workspace).config.stopReviewGate, true);
  assert.equal(fs.existsSync(`${lockFile}.reclaim`), false);
  assert.deepEqual(fs.readdirSync(path.dirname(lockFile)).filter((name) => name.endsWith(".tmp")), [`state.json.lock.reclaim.999999.dead-empty.tmp`]);
});

test("a lock link that fails for another reason gives its error and leaves no lock or temp file", (t) => {
  const workspace = makeTempDir();
  const lockFile = `${resolveStateFile(workspace)}.lock`;
  t.mock.method(fs, "linkSync", () => {
    throw Object.assign(new Error("access denied"), { code: "EACCES" });
  });

  assert.throws(() => updateState(workspace, () => {}), /access denied/);

  assert.equal(fs.existsSync(lockFile), false);
  assert.deepEqual(fs.readdirSync(path.dirname(lockFile)).filter((name) => name.endsWith(".tmp")), []);
});

test("a temp lock file left by a killed process does not block a later lock", () => {
  const workspace = makeTempDir();
  const lockFile = `${resolveStateFile(workspace)}.lock`;
  fs.mkdirSync(path.dirname(lockFile), { recursive: true });
  const leftovers = [`${lockFile}.999999.dead-empty.tmp`, `${lockFile}.999999.dead-owner.tmp`];
  fs.writeFileSync(leftovers[0], "", "utf8");
  fs.writeFileSync(leftovers[1], JSON.stringify({ pid: 999999, token: "dead-owner" }), "utf8");

  updateState(workspace, (state) => {
    state.config.stopReviewGate = true;
  }, { lockTimeoutMs: 200 });

  assert.equal(loadState(workspace).config.stopReviewGate, true);
  assert.equal(fs.existsSync(lockFile), false);
});

test("a lock holder never removes a lock that holds another token", () => {
  const workspace = makeTempDir();
  const lockFile = `${resolveStateFile(workspace)}.lock`;

  updateState(workspace, () => {
    writeLock(lockFile, { pid: process.pid, token: "someone-else" });
  });

  assert.equal(JSON.parse(fs.readFileSync(lockFile, "utf8")).token, "someone-else");
  fs.rmSync(lockFile, { force: true });
});

test("a reclaimer that saw a dead owner does not remove the lock that a live process took since", () => {
  const workspace = makeTempDir();
  const lockFile = `${resolveStateFile(workspace)}.lock`;
  const deadOwnerPid = 999999;
  writeLock(lockFile, { pid: deadOwnerPid, token: "dead-owner" });
  let firstReclaimerDone = false;

  assert.throws(
    () =>
      updateState(workspace, () => {}, {
        lockTimeoutMs: 200,
        isPidAliveImpl(pid) {
          if (pid !== deadOwnerPid) {
            return true;
          }
          if (!firstReclaimerDone) {
            // While this reclaimer is paused, another one frees the dead lock and a live process takes it.
            fs.rmSync(lockFile);
            writeLock(lockFile, { pid: process.pid, token: "live-holder" });
            firstReclaimerDone = true;
          }
          return false;
        }
      }),
    /Timed out after 200 ms waiting for the state lock/
  );

  assert.equal(JSON.parse(fs.readFileSync(lockFile, "utf8")).token, "live-holder");
  assert.equal(fs.existsSync(`${lockFile}.reclaim`), false);
  fs.rmSync(lockFile, { force: true });
});

// Reclaim levels after the first are named by the token of the dead owner of the level before.
const TOKEN_1 = "11111111-1111-4111-8111-111111111111";
const TOKEN_2 = "22222222-2222-4222-8222-222222222222";
const TOKEN_3 = "33333333-3333-4333-8333-333333333333";
const TOKEN_LIVE = "99999999-9999-4999-8999-999999999999";

function tempOwnerFiles(lockFile) {
  return fs.readdirSync(path.dirname(lockFile)).filter((name) => name.endsWith(".tmp"));
}

function blockedBy(file) {
  return new RegExp(`but ${escapeRegExp(file)} blocks freeing its lock`);
}

function freeingBy(reclaimerPid, holderPid = "\\d+") {
  return new RegExp(`Process ${reclaimerPid} is freeing the lock of ended process ${holderPid}; retry when it finishes\\.`);
}

test("a reclaim lock whose owner is dead is passed by the next level, and the update is written", (t) => {
  const workspace = makeTempDir();
  const lockFile = `${resolveStateFile(workspace)}.lock`;
  const pid = deadPid();
  writeLock(lockFile, { pid, token: "dead-owner" });
  writeLock(`${lockFile}.reclaim`, { pid, token: TOKEN_1 });
  const links = t.mock.method(fs, "linkSync");

  updateState(workspace, (state) => {
    state.config.stopReviewGate = true;
  });

  assert.deepEqual(
    links.mock.calls.map((call) => path.basename(call.arguments[1])),
    ["state.json.lock", "state.json.lock.reclaim", `state.json.lock.reclaim.${TOKEN_1}`, "state.json.lock"]
  );
  assert.equal(loadState(workspace).config.stopReviewGate, true);
  assert.equal(fs.existsSync(lockFile), false);
  assert.equal(fs.existsSync(`${lockFile}.reclaim.${TOKEN_1}`), false);
  // The dead level stays as the signpost that every reclaimer follows.
  assert.equal(JSON.parse(fs.readFileSync(`${lockFile}.reclaim`, "utf8")).token, TOKEN_1);
  assert.deepEqual(tempOwnerFiles(lockFile), []);
});

test("a chain of dead reclaim levels is walked to its end, and again for a later dead lock", () => {
  const workspace = makeTempDir();
  const lockFile = `${resolveStateFile(workspace)}.lock`;
  const pid = deadPid();
  writeLock(`${lockFile}.reclaim`, { pid, token: TOKEN_1 });
  writeLock(`${lockFile}.reclaim.${TOKEN_1}`, { pid, token: TOKEN_2 });
  writeLock(`${lockFile}.reclaim.${TOKEN_2}`, { pid, token: TOKEN_3 });

  for (const run of [1, 2]) {
    writeLock(lockFile, { pid, token: `dead-owner-${run}` });
    updateState(workspace, (state) => {
      state.config.stopReviewGate = run === 1;
    });
    assert.equal(loadState(workspace).config.stopReviewGate, run === 1);
    assert.equal(fs.existsSync(lockFile), false);
    assert.equal(fs.existsSync(`${lockFile}.reclaim.${TOKEN_3}`), false);
  }
  assert.deepEqual(tempOwnerFiles(lockFile), []);
});

test("a live owner on a later reclaim level makes the update wait, and the timeout names its owner", () => {
  const workspace = makeTempDir();
  const lockFile = `${resolveStateFile(workspace)}.lock`;
  const pid = deadPid();
  const nextLevel = `${lockFile}.reclaim.${TOKEN_1}`;
  writeLock(lockFile, { pid, token: "dead-owner" });
  writeLock(`${lockFile}.reclaim`, { pid, token: TOKEN_1 });
  writeLock(nextLevel, { pid: process.pid, token: TOKEN_LIVE });

  assert.throws(() => updateState(workspace, () => {}, { lockTimeoutMs: 200 }), freeingBy(process.pid, pid));
  assert.equal(fs.existsSync(lockFile), true);
  assert.equal(JSON.parse(fs.readFileSync(`${lockFile}.reclaim`, "utf8")).token, TOKEN_1);
  assert.equal(JSON.parse(fs.readFileSync(nextLevel, "utf8")).token, TOKEN_LIVE);
});

test("a live owner on the first reclaim level makes the update wait, and the timeout names its owner", () => {
  const workspace = makeTempDir();
  const lockFile = `${resolveStateFile(workspace)}.lock`;
  writeLock(lockFile, { pid: deadPid(), token: "dead-owner" });
  writeLock(`${lockFile}.reclaim`, { pid: process.pid, token: TOKEN_LIVE });

  assert.throws(() => updateState(workspace, () => {}, { lockTimeoutMs: 200 }), freeingBy(process.pid));
  assert.equal(fs.existsSync(lockFile), true);
  assert.equal(JSON.parse(fs.readFileSync(`${lockFile}.reclaim`, "utf8")).token, TOKEN_LIVE);
});

for (const [name, levels, blocking] of [
  ["a token that is not a UUID", [["", "dead-reclaimer"]], ""],
  ["a token loop", [["", TOKEN_1], [`.${TOKEN_1}`, TOKEN_1]], `.${TOKEN_1}`]
]) {
  test(`a dead reclaim level with ${name} stops the walk, and the timeout names it`, () => {
    const workspace = makeTempDir();
    const lockFile = `${resolveStateFile(workspace)}.lock`;
    const pid = deadPid();
    writeLock(lockFile, { pid, token: "dead-owner" });
    for (const [suffix, token] of levels) {
      writeLock(`${lockFile}.reclaim${suffix}`, { pid, token });
    }

    assert.throws(() => updateState(workspace, () => {}, { lockTimeoutMs: 200 }), blockedBy(`${lockFile}.reclaim${blocking}`));
    assert.equal(fs.existsSync(lockFile), true);
  });
}

test("an unreadable reclaim level after a dead one stops the walk, and the timeout names it", () => {
  const workspace = makeTempDir();
  const lockFile = `${resolveStateFile(workspace)}.lock`;
  const pid = deadPid();
  writeLock(lockFile, { pid, token: "dead-owner" });
  writeLock(`${lockFile}.reclaim`, { pid, token: TOKEN_1 });
  fs.writeFileSync(`${lockFile}.reclaim.${TOKEN_1}`, '{"pid":', "utf8");

  assert.throws(
    () => updateState(workspace, () => {}, { lockTimeoutMs: 200 }),
    new RegExp(`${escapeRegExp(`${lockFile}.reclaim.${TOKEN_1}`)} blocks freeing its lock; .*delete`)
  );
  assert.equal(fs.existsSync(lockFile), true);
});

test("a reclaimer that read the first level before another reclaim finished removes no live lock", () => {
  const workspace = makeTempDir();
  const lockFile = `${resolveStateFile(workspace)}.lock`;
  const deadOwnerPid = 999999;
  const deadReclaimerPid = 999998;
  writeLock(lockFile, { pid: deadOwnerPid, token: "dead-owner" });
  writeLock(`${lockFile}.reclaim`, { pid: deadReclaimerPid, token: TOKEN_1 });
  let otherReclaimDone = false;

  assert.throws(
    () =>
      updateState(workspace, () => {}, {
        lockTimeoutMs: 200,
        isPidAliveImpl(pid) {
          if (pid === deadReclaimerPid && !otherReclaimDone) {
            // While this reclaimer checks the first level, another one frees the dead lock and a live process takes it.
            fs.rmSync(lockFile);
            writeLock(lockFile, { pid: process.pid, token: "live-holder" });
            otherReclaimDone = true;
          }
          return pid === process.pid;
        }
      }),
    /Timed out after 200 ms waiting for the state lock/
  );

  assert.equal(JSON.parse(fs.readFileSync(lockFile, "utf8")).token, "live-holder");
  assert.equal(JSON.parse(fs.readFileSync(`${lockFile}.reclaim`, "utf8")).token, TOKEN_1);
  assert.equal(fs.existsSync(`${lockFile}.reclaim.${TOKEN_1}`), false);
  fs.rmSync(lockFile, { force: true });
});

for (const [name, change, settles] of [
  ["taken by a live reclaimer", (file) => writeLock(file, { pid: process.pid, token: TOKEN_LIVE }), false],
  ["released", (file) => fs.rmSync(file), true]
]) {
  test(`a reclaimer whose read of a passed level is stale backs off when the level was ${name}`, (t) => {
    const workspace = makeTempDir();
    const lockFile = `${resolveStateFile(workspace)}.lock`;
    const deadOwnerPid = 999999;
    const staleReclaimerPid = 999998;
    writeLock(lockFile, { pid: deadOwnerPid, token: "dead-owner" });
    writeLock(`${lockFile}.reclaim`, { pid: staleReclaimerPid, token: TOKEN_1 });
    let changed = false;
    const removals = t.mock.method(fs, "rmSync");
    const options = {
      lockTimeoutMs: settles ? 20000 : 200,
      isPidAliveImpl(pid) {
        if (pid === staleReclaimerPid && !changed) {
          // The first level's owner was alive when it was read; it released the level and ended since.
          change(`${lockFile}.reclaim`);
          changed = true;
        }
        return pid === process.pid;
      }
    };
    const removedMainLockBeforeBackOff = () => {
      const removed = (file) => removals.mock.calls.findIndex((call) => call.arguments[0] === file);
      const mainLock = removed(lockFile);
      return mainLock !== -1 && mainLock < removed(`${lockFile}.reclaim.${TOKEN_1}`);
    };

    if (settles) {
      // With the first level free again, the next try takes it and frees the dead lock.
      updateState(workspace, () => {}, options);
      assert.equal(fs.existsSync(lockFile), false);
    } else {
      assert.throws(() => updateState(workspace, () => {}, options), freeingBy(process.pid, deadOwnerPid));
      assert.equal(JSON.parse(fs.readFileSync(lockFile, "utf8")).token, "dead-owner");
      assert.equal(JSON.parse(fs.readFileSync(`${lockFile}.reclaim`, "utf8")).token, TOKEN_LIVE);
    }
    assert.equal(removedMainLockBeforeBackOff(), false);
    assert.equal(fs.existsSync(`${lockFile}.reclaim.${TOKEN_1}`), false);
  });
}

test("a timeout while the reclaim chain is free says that the holder has ended", (t) => {
  const workspace = makeTempDir();
  const lockFile = `${resolveStateFile(workspace)}.lock`;
  const pid = deadPid();
  writeLock(lockFile, { pid, token: "dead-owner" });
  const rmSync = fs.rmSync;
  // The dead lock stays, as if another process kept winning the race to free it.
  t.mock.method(fs, "rmSync", (file, options) => (file === lockFile ? undefined : rmSync(file, options)));

  assert.throws(
    () => updateState(workspace, () => {}, { lockTimeoutMs: 200 }),
    new RegExp(`Process ${pid} has ended; retry\\.`)
  );
  assert.equal(fs.existsSync(`${lockFile}.reclaim`), false);
});

test("a timeout after a dead reclaim level and a free next level says that the holder has ended", (t) => {
  const workspace = makeTempDir();
  const lockFile = `${resolveStateFile(workspace)}.lock`;
  const pid = deadPid();
  writeLock(lockFile, { pid, token: "dead-owner" });
  writeLock(`${lockFile}.reclaim`, { pid, token: TOKEN_1 });
  const rmSync = fs.rmSync;
  t.mock.method(fs, "rmSync", (file, options) => (file === lockFile ? undefined : rmSync(file, options)));

  assert.throws(
    () => updateState(workspace, () => {}, { lockTimeoutMs: 200 }),
    new RegExp(`Process ${pid} has ended; retry\\.`)
  );
  assert.equal(fs.existsSync(`${lockFile}.reclaim.${TOKEN_1}`), false);
});

test("a reclaim level released and taken again while the timeout message reads it names its new owner", (t) => {
  const workspace = makeTempDir();
  const lockFile = `${resolveStateFile(workspace)}.lock`;
  const reclaimFile = `${lockFile}.reclaim`;
  const pid = deadPid();
  writeLock(lockFile, { pid, token: "dead-owner" });
  writeLock(reclaimFile, { pid: 4242, token: TOKEN_1 });
  const existsSync = fs.existsSync;
  const readFileSync = fs.readFileSync;
  const linkSync = fs.linkSync;
  const calls = [];
  let step = "before";
  t.mock.method(fs, "linkSync", (source, target) => {
    calls.push("link");
    return linkSync(source, target);
  });
  t.mock.method(fs, "existsSync", (file) => {
    if (file === reclaimFile) {
      calls.push("exists");
      if (step === "released") {
        // The new owner links the level before the next check.
        writeLock(reclaimFile, { pid: process.pid, token: TOKEN_LIVE });
        step = "taken";
      } else if (step === "before") {
        step = "reading";
      }
    }
    return existsSync(file);
  });
  t.mock.method(fs, "readFileSync", (file, options) => {
    if (file === reclaimFile && step === "reading") {
      // The old owner releases the level while it is read.
      fs.rmSync(reclaimFile);
      step = "released";
      throw Object.assign(new Error("ENOENT: no such file"), { code: "ENOENT" });
    }
    return readFileSync(file, options);
  });

  assert.throws(
    () => updateState(workspace, () => {}, { lockTimeoutMs: 200, isPidAliveImpl: (owner) => owner === process.pid || owner === 4242 }),
    freeingBy(process.pid, pid)
  );
  assert.equal(step, "taken");
  // Only the timeout message checks whether a reclaim level exists, after the last link attempt.
  assert.ok(calls.indexOf("exists") > calls.lastIndexOf("link"), calls.join(" "));
});

test("a reclaim level released while the timeout message reads it counts as free", (t) => {
  const workspace = makeTempDir();
  const lockFile = `${resolveStateFile(workspace)}.lock`;
  const reclaimFile = `${lockFile}.reclaim`;
  const pid = deadPid();
  writeLock(lockFile, { pid, token: "dead-owner" });
  // A live reclaimer holds the first level, so this process waits until its timeout.
  writeLock(reclaimFile, { pid: process.pid, token: TOKEN_LIVE });
  const existsSync = fs.existsSync;
  let released = false;
  t.mock.method(fs, "existsSync", (file) => {
    if (file === reclaimFile && !released) {
      // The live reclaimer releases its level right after the message saw it.
      released = true;
      fs.rmSync(reclaimFile);
      return true;
    }
    return existsSync(file);
  });

  assert.throws(
    () => updateState(workspace, () => {}, { lockTimeoutMs: 200 }),
    new RegExp(`Process ${pid} has ended; retry\\.`)
  );
  assert.equal(released, true);
});

test("an unexpected error on the link of a later reclaim level comes out, and no temp file stays", (t) => {
  const workspace = makeTempDir();
  const lockFile = `${resolveStateFile(workspace)}.lock`;
  const pid = deadPid();
  writeLock(lockFile, { pid, token: "dead-owner" });
  writeLock(`${lockFile}.reclaim`, { pid, token: TOKEN_1 });
  const linkSync = fs.linkSync;
  t.mock.method(fs, "linkSync", (source, target) => {
    if (target === `${lockFile}.reclaim.${TOKEN_1}`) {
      throw Object.assign(new Error("EACCES: permission denied"), { code: "EACCES" });
    }
    return linkSync(source, target);
  });

  assert.throws(() => updateState(workspace, () => {}), { code: "EACCES" });
  assert.equal(fs.existsSync(lockFile), true);
  assert.deepEqual(tempOwnerFiles(lockFile), []);
});

test("an unreadable reclaim lock beside a dead lock gives an error that names it", () => {
  const workspace = makeTempDir();
  const lockFile = `${resolveStateFile(workspace)}.lock`;
  const reclaimFile = `${lockFile}.reclaim`;
  const pid = deadPid();
  writeLock(lockFile, { pid, token: "dead-owner" });

  for (const content of ["", '{"pid":']) {
    fs.writeFileSync(reclaimFile, content, "utf8");

    assert.throws(
      () => updateState(workspace, () => {}, { lockTimeoutMs: 200 }),
      new RegExp(`Process ${pid} has ended, but ${escapeRegExp(reclaimFile)} blocks freeing its lock; .*delete`)
    );
    assert.equal(fs.existsSync(lockFile), true);
  }
});

test("upsertJob refuses a new job for a Claude session that closed after this process started", () => {
  const workspace = makeTempDir();
  updateState(workspace, (state) => {
    state.closedSessions = [{ id: "closed-session", closedAt: new Date().toISOString() }];
  });

  assert.throws(
    () => upsertJob(workspace, { id: "task-late", status: "running", sessionId: "closed-session" }),
    /Claude session closed-session has ended/
  );
  assert.deepEqual(listJobs(workspace), []);
});

test("upsertJob accepts a job from a resumed session whose companion started after the close", () => {
  const workspace = makeTempDir();
  const processStartedAt = Date.now() - process.uptime() * 1000;
  updateState(workspace, (state) => {
    state.closedSessions = [{ id: "resumed-session", closedAt: new Date(processStartedAt - 60000).toISOString() }];
  });

  upsertJob(workspace, { id: "task-resumed", status: "running", sessionId: "resumed-session" });

  assert.deepEqual(listJobs(workspace).map((job) => job.id), ["task-resumed"]);
});

test("upsertJob refuses a job when a later closure of a resumed session is newer than this process", () => {
  const workspace = makeTempDir();
  const processStartedAt = Date.now() - process.uptime() * 1000;
  updateState(workspace, (state) => {
    state.closedSessions = [
      { id: "twice-closed", closedAt: new Date(processStartedAt - 60000).toISOString() },
      { id: "twice-closed", closedAt: new Date().toISOString() }
    ];
  });

  assert.throws(
    () => upsertJob(workspace, { id: "task-late", status: "running", sessionId: "twice-closed" }),
    /Claude session twice-closed has ended/
  );
});

test("closed sessions are kept for 30 days", () => {
  const workspace = makeTempDir();
  const day = 24 * 3600 * 1000;

  updateState(workspace, (state) => {
    state.closedSessions = [
      { id: "recent", closedAt: new Date(Date.now() - 29 * day).toISOString() },
      { id: "expired", closedAt: new Date(Date.now() - 31 * day).toISOString() }
    ];
  });

  assert.deepEqual(loadState(workspace).closedSessions.map((entry) => entry.id), ["recent"]);
});

// The state folders and job files are owner-only on macOS and Linux.
const skipModes = process.platform === "win32" && "Windows has no Unix modes";
const modeOf = (file) => fs.statSync(file).mode & 0o777;

// The old code gave 0755 folders and 0644 files under this umask, so the checks below fail on it.
function useUmask(t) {
  const previous = process.umask(0o022);
  t.after(() => process.umask(previous));
}

// Sets or, for undefined, deletes each variable, and puts the old values back after the test.
// Assigning undefined to process.env would store the string "undefined".
function useEnv(t, values) {
  const set = (name, value) => (value === undefined ? delete process.env[name] : (process.env[name] = value));
  const previous = Object.fromEntries(Object.keys(values).map((name) => [name, process.env[name]]));
  for (const [name, value] of Object.entries(values)) {
    set(name, value);
  }
  t.after(() => {
    for (const [name, value] of Object.entries(previous)) {
      set(name, value);
    }
  });
}

// A fresh 0755 data folder and a workspace, with the paths the plugin uses for them.
function setUp(t, { existingData = true } = {}) {
  useUmask(t);
  const dataDir = path.join(makeTempDir(), "data");
  if (existingData) {
    fs.mkdirSync(dataDir);
    fs.chmodSync(dataDir, 0o755);
  }
  useEnv(t, { CLAUDE_PLUGIN_DATA: dataDir, ANTIGRAVITY_COMPANION_PLUGIN_DATA: undefined });
  const workspace = makeTempDir();
  const stateDir = resolveStateDir(workspace);
  return { dataDir, workspace, stateDir, jobsDir: path.join(stateDir, "jobs") };
}

// Folders as an older version made them.
function makeOldFolders(paths) {
  fs.mkdirSync(paths.jobsDir, { recursive: true });
  for (const dir of [path.dirname(paths.stateDir), paths.stateDir, paths.jobsDir]) {
    fs.chmodSync(dir, 0o755);
  }
}

function writeEverything(workspace) {
  updateState(workspace, (state) => {
    state.config.stopReviewGate = true;
  });
  writeJobFile(workspace, "job-1", { id: "job-1", prompt: "secret" });
  return createJobLogFile(workspace, "job-1", "Antigravity Task");
}

function assertOwnerOnly(paths, logFile) {
  assert.equal(modeOf(paths.stateDir), 0o700);
  assert.equal(modeOf(paths.jobsDir), 0o700);
  assert.equal(modeOf(resolveStateFile(paths.workspace)), 0o600);
  assert.equal(modeOf(resolveJobFile(paths.workspace, "job-1")), 0o600);
  assert.equal(modeOf(logFile), 0o600);
}

// Returns a function that gives the number of calls that failed, so a test can show its failure
// path ran.
function failFor(t, method, target, code) {
  const real = fs[method];
  let hits = 0;
  t.mock.method(fs, method, (file, ...rest) => {
    if (path.resolve(String(file)) === path.resolve(target)) {
      hits += 1;
      throw Object.assign(new Error(`${code}: mocked`), { code });
    }
    return real(file, ...rest);
  });
  return () => hits;
}

test("under CLAUDE_PLUGIN_DATA the state folders and job files are owner-only, and the data folder is left alone", { skip: skipModes }, (t) => {
  const paths = setUp(t);

  assertOwnerOnly(paths, writeEverything(paths.workspace));
  assert.equal(modeOf(path.dirname(paths.stateDir)), 0o700);
  assert.equal(modeOf(paths.dataDir), 0o755);
});

test("without CLAUDE_PLUGIN_DATA the fallback state folders and job files are owner-only", { skip: skipModes }, (t) => {
  useUmask(t);
  useEnv(t, { HOME: makeTempDir(), CLAUDE_PLUGIN_DATA: undefined, ANTIGRAVITY_COMPANION_PLUGIN_DATA: undefined });
  const workspace = makeTempDir();
  const stateDir = resolveStateDir(workspace);
  assert.ok(stateDir.startsWith(path.join(process.env.HOME, ".antigravity-companion")));

  assertOwnerOnly({ workspace, stateDir, jobsDir: path.join(stateDir, "jobs") }, writeEverything(workspace));
});

test("a data folder that does not exist yet gets the default mode, and the state folders under it are owner-only", { skip: skipModes }, (t) => {
  const paths = setUp(t, { existingData: false });

  writeEverything(paths.workspace);

  assert.equal(modeOf(paths.dataDir), 0o755);
  assert.equal(modeOf(path.dirname(paths.stateDir)), 0o700);
  assert.equal(modeOf(paths.stateDir), 0o700);
});

test("state folders and a log from an older version are tightened, and an existing state folder above them is not", { skip: skipModes }, (t) => {
  const paths = setUp(t);
  makeOldFolders(paths);
  const logFile = path.join(paths.jobsDir, "job-1.log");
  fs.writeFileSync(logFile, "old log\n");
  fs.chmodSync(logFile, 0o644);

  assertOwnerOnly(paths, writeEverything(paths.workspace));
  assert.equal(modeOf(path.dirname(paths.stateDir)), 0o755);
});

test("job files of an older version become owner-only when they are written again", { skip: skipModes }, (t) => {
  const paths = setUp(t);
  writeEverything(paths.workspace);
  fs.chmodSync(resolveStateFile(paths.workspace), 0o644);
  fs.chmodSync(resolveJobFile(paths.workspace, "job-1"), 0o644);

  writeEverything(paths.workspace);

  assert.equal(modeOf(resolveStateFile(paths.workspace)), 0o600);
  assert.equal(modeOf(resolveJobFile(paths.workspace, "job-1")), 0o600);
});

test("a log that either append helper creates is owner-only", { skip: skipModes }, (t) => {
  const paths = setUp(t);
  const lineLog = resolveJobLogFile(paths.workspace, "line");
  const blockLog = resolveJobLogFile(paths.workspace, "block");

  appendLogLine(lineLog, "first line");
  appendLogBlock(blockLog, "Title", "body");

  assert.equal(modeOf(lineLog), 0o600);
  assert.equal(modeOf(blockLog), 0o600);
});

test("the temp file of a state write is owner-only before its rename", { skip: skipModes }, (t) => {
  const paths = setUp(t);
  const stateFile = resolveStateFile(paths.workspace);
  let tempMode;
  t.mock.method(fs, "renameSync", (from) => {
    tempMode = modeOf(from);
    throw Object.assign(new Error("EIO: mocked"), { code: "EIO" });
  });

  assert.throws(() => updateState(paths.workspace, () => {}), /EIO/);
  assert.equal(tempMode, 0o600);
  assert.deepEqual(fs.readdirSync(path.dirname(stateFile)).filter((name) => name.endsWith(".tmp")), []);
});

test("a jobs folder that links elsewhere is refused, and its target is unchanged", { skip: skipModes }, (t) => {
  const paths = setUp(t);
  fs.mkdirSync(paths.stateDir, { recursive: true });
  fs.chmodSync(paths.stateDir, 0o755);
  const target = makeTempDir();
  fs.chmodSync(target, 0o755);
  fs.symlinkSync(target, paths.jobsDir, "dir");

  assert.throws(() => writeJobFile(paths.workspace, "job-1", { id: "job-1" }), /is a link to another folder/);

  assert.equal(modeOf(paths.stateDir), 0o755);
  assert.equal(modeOf(target), 0o755);
  assert.deepEqual(fs.readdirSync(target), []);
});

test("a workspace folder that cannot be tightened still lets the jobs folder be tightened", { skip: skipModes }, (t) => {
  const paths = setUp(t);
  makeOldFolders(paths);
  failFor(t, "chmodSync", paths.stateDir, "EPERM");

  writeJobFile(paths.workspace, "job-1", { id: "job-1" });

  assert.equal(modeOf(paths.stateDir), 0o755);
  assert.equal(modeOf(paths.jobsDir), 0o700);
});

test("a jobs folder that cannot be checked still lets the workspace folder be tightened", { skip: skipModes }, (t) => {
  const paths = setUp(t);
  makeOldFolders(paths);
  failFor(t, "lstatSync", paths.jobsDir, "EACCES");

  writeJobFile(paths.workspace, "job-1", { id: "job-1" });

  assert.equal(modeOf(paths.stateDir), 0o700);
  assert.equal(modeOf(paths.jobsDir), 0o755);
});

// A failure to check or tighten stops nothing. Each test also checks that its failure fired.

for (const [name, method, which, code] of [
  ["the workspace folder cannot be tightened", "chmodSync", "state", "EPERM"],
  ["the jobs folder cannot be tightened", "chmodSync", "jobs", "EROFS"],
  ["the log cannot be tightened", "chmodSync", "log", "EPERM"],
  ["the workspace folder cannot be checked (ENOENT)", "lstatSync", "state", "ENOENT"],
  ["the workspace folder cannot be checked (EACCES)", "lstatSync", "state", "EACCES"],
  ["the jobs folder cannot be checked", "lstatSync", "jobs", "EACCES"]
]) {
  test(`state updates, job files, logs and reads still work when ${name}`, { skip: skipModes }, (t) => {
    const paths = setUp(t);
    makeOldFolders(paths);
    const logFile = path.join(paths.jobsDir, "job-1.log");
    fs.writeFileSync(logFile, "old log\n");
    fs.chmodSync(logFile, 0o644);
    const target = { state: paths.stateDir, jobs: paths.jobsDir, log: logFile }[which];
    const hits = failFor(t, method, target, code);

    const created = writeEverything(paths.workspace);

    assert.ok(hits() > 0, `${method} was never called on ${which}`);
    assert.equal(created, logFile);
    assert.match(fs.readFileSync(logFile, "utf8"), /Starting Antigravity Task\./);
    assert.equal(resolveJobLogFile(paths.workspace, "job-1"), logFile);
    assert.equal(JSON.parse(fs.readFileSync(resolveJobFile(paths.workspace, "job-1"), "utf8")).prompt, "secret");
    if (method === "lstatSync" && which === "state") {
      // A workspace folder that cannot be checked may be a link, so neither folder is changed.
      assert.equal(modeOf(paths.stateDir), 0o755);
      assert.equal(modeOf(paths.jobsDir), 0o755);
    }
  });
}

test("a workspace folder that links elsewhere is refused, and its target is unchanged", { skip: skipModes }, (t) => {
  const paths = setUp(t);
  fs.mkdirSync(path.dirname(paths.stateDir), { recursive: true });
  const target = makeTempDir();
  fs.chmodSync(target, 0o755);
  fs.symlinkSync(target, paths.stateDir, "dir");

  assert.throws(() => writeEverything(paths.workspace), /is a link to another folder/);

  assert.equal(modeOf(target), 0o755);
  assert.deepEqual(fs.readdirSync(target), []);
});

test("a log that links elsewhere is refused, and its target keeps its mode", { skip: skipModes }, (t) => {
  const paths = setUp(t);
  fs.mkdirSync(paths.jobsDir, { recursive: true });
  const logTarget = path.join(makeTempDir(), "elsewhere.log");
  fs.writeFileSync(logTarget, "");
  fs.chmodSync(logTarget, 0o644);
  fs.symlinkSync(logTarget, path.join(paths.jobsDir, "job-1.log"));

  assert.throws(() => writeEverything(paths.workspace), /is a link/);

  assert.equal(modeOf(logTarget), 0o644);
  assert.equal(fs.readFileSync(logTarget, "utf8"), "");
});

for (const existed of [false, true]) {
  test(`run folders and agy homes ${existed ? "that existed with 0755 " : ""}are owner-only when the helper returns`, { skip: skipModes }, (t) => {
    const { dataDir, workspace } = setUp(t);
    const dirs = [
      path.join(dataDir, "runs"),
      path.join(dataDir, "runs", "task-1"),
      path.join(dataDir, "runs", "gate-1"),
      path.join(dataDir, "runs", "gate-1", "context"),
      path.join(dataDir, "agy-home"),
      path.join(dataDir, "agy-home", "review")
    ];
    if (existed) {
      for (const dir of dirs) {
        fs.mkdirSync(dir, { recursive: true });
        fs.chmodSync(dir, 0o755);
      }
    }

    assert.equal(ensureRunDir(workspace, "task-1"), dirs[1]);
    assert.equal(ensureOwnerOnlyDir(workspace, dirs[3]), dirs[3]);
    assert.equal(ensureAgyHomeDir(workspace, "review"), dirs[5]);

    assert.deepEqual(dirs.map(modeOf), dirs.map(() => 0o700));
    assert.equal(modeOf(dataDir), 0o755);
  });
}

for (const which of ["runs", path.join("runs", "gate-1"), path.join("runs", "gate-1", "context")]) {
  test(`a helper fails when ${which.replaceAll(path.sep, "/")} cannot be made owner-only`, { skip: skipModes }, (t) => {
    const { dataDir, workspace } = setUp(t);
    const contextDir = path.join(dataDir, "runs", "gate-1", "context");
    fs.mkdirSync(contextDir, { recursive: true });
    fs.chmodSync(path.join(dataDir, which), 0o755);
    failFor(t, "chmodSync", path.join(dataDir, which), "EPERM");

    assert.throws(() => ensureOwnerOnlyDir(workspace, contextDir), /EPERM/);
    assert.deepEqual(fs.readdirSync(contextDir), []);
  });
}

test("a helper that writes first makes the fallback folder owner-only", { skip: skipModes }, (t) => {
  useUmask(t);
  useEnv(t, { HOME: makeTempDir(), CLAUDE_PLUGIN_DATA: undefined, ANTIGRAVITY_COMPANION_PLUGIN_DATA: undefined });

  ensureRunDir(makeTempDir(), "task-1");

  assert.equal(modeOf(path.join(process.env.HOME, ".antigravity-companion")), 0o700);
});

test("a .git link whose target is gone still marks the repository root", () => {
  const root = fs.realpathSync.native(makeTempDir());
  fs.mkdirSync(path.join(root, "sub"));
  // A junction needs no extra rights on Windows.
  fs.symlinkSync(path.join(root, "gone"), path.join(root, ".git"), FOLDER_LINK);

  assert.equal(findGitMarkerRoot(path.join(root, "sub")), root);
});

const FOLDER_LINK = process.platform === "win32" ? "junction" : "dir";

function useDataDir(t, dataDir) {
  useEnv(t, { CLAUDE_PLUGIN_DATA: dataDir, ANTIGRAVITY_COMPANION_PLUGIN_DATA: undefined });
}

// Every way the plugin makes a folder.
const WRITERS = {
  ensureStateDir,
  updateState: (cwd) => updateState(cwd, () => {}),
  writeJobFile: (cwd) => writeJobFile(cwd, "job-1", {}),
  ensureRunDir: (cwd) => ensureRunDir(cwd, "job-1"),
  ensureAgyHomeDir: (cwd) => ensureAgyHomeDir(cwd, "review")
};

for (const [name, place] of [
  ["is the workspace", () => []],
  ["is inside the workspace and does not exist yet", () => ["new", "data"]],
  ["holds the workspace", null]
]) {
  test(`nothing is written when the plugin data folder ${name}`, (t) => {
    const outer = makeTempDir();
    const workspace = path.join(outer, "workspace");
    fs.mkdirSync(workspace);
    fs.writeFileSync(path.join(workspace, "keep.txt"), "keep\n");
    useDataDir(t, place ? path.join(workspace, ...place()) : outer);

    for (const [writer, write] of Object.entries(WRITERS)) {
      assert.throws(() => write(workspace), /The plugin data folder .* and the workspace .* overlap\. Nothing was written\./, writer);
    }

    assert.deepEqual(fs.readdirSync(outer), ["workspace"]);
    assert.deepEqual(fs.readdirSync(workspace), ["keep.txt"]);
  });
}

test("the overlap check compares real paths, so a data folder behind a link into the workspace is refused", (t) => {
  const workspace = makeTempDir();
  const link = path.join(makeTempDir(), "data");
  fs.symlinkSync(workspace, link, FOLDER_LINK);
  useDataDir(t, link);

  assert.throws(() => updateState(workspace, () => {}), /overlap/);
  assert.deepEqual(fs.readdirSync(workspace), []);
});

for (const [name, linkParts, dirParts] of [
  ["state/", ["state"], null],
  ["the runs folder", ["runs"], ["runs", "job-1"]],
  ["a folder in a run folder", ["runs", "job-1", "work"], ["runs", "job-1", "work", "deep"]],
  ["a folder in an agy home's .gemini folder", ["agy-home", "review", ".gemini", "config"], ["agy-home", "review", ".gemini", "config", "agents"]]
]) {
  for (const broken of [false, true]) {
    test(`${name} that is a ${broken ? "broken " : ""}link into the workspace is refused, and nothing is written there`, (t) => {
      const dataDir = makeTempDir();
      const workspace = makeTempDir();
      useDataDir(t, dataDir);
      const target = path.join(workspace, "target");
      if (!broken) {
        fs.mkdirSync(target);
      }
      const link = path.join(dataDir, ...linkParts);
      fs.mkdirSync(path.dirname(link), { recursive: true });
      fs.symlinkSync(target, link, FOLDER_LINK);

      const write = dirParts ? () => ensureOwnerOnlyDir(workspace, path.join(dataDir, ...dirParts)) : () => ensureStateDir(workspace);
      assert.throws(write, /is a link to another folder/);

      assert.deepEqual(fs.readdirSync(workspace), broken ? [] : ["target"]);
      if (!broken) {
        assert.deepEqual(fs.readdirSync(target), []);
      }
    });
  }
}

test("assertPluginDataPlacement refuses a folder that is not in the plugin data folder", () => {
  const workspace = makeTempDir();
  assert.doesNotThrow(() => assertPluginDataPlacement(workspace));
  assert.throws(() => assertPluginDataPlacement(workspace, makeTempDir()), /is not in the plugin data folder/);
  assert.throws(() => assertPluginDataPlacement(workspace, path.join(resolvePluginDataDir(), "..", "x")), /is not in the plugin data folder/);
});

for (const variable of ["ANTIGRAVITY_COMPANION_PLUGIN_DATA", "CLAUDE_PLUGIN_DATA"]) {
  const values = ["plugin-data", "./plugin-data", ...(process.platform === "win32" ? ["\\plugin-data", "/plugin-data", "C:plugin-data"] : [])];
  for (const value of values) {
    test(`a ${variable} of ${value} is refused by name, and nothing is written`, (t) => {
      useEnv(t, { CLAUDE_PLUGIN_DATA: undefined, ANTIGRAVITY_COMPANION_PLUGIN_DATA: undefined, [variable]: value });
      const workspace = makeTempDir();

      for (const [writer, write] of Object.entries(WRITERS)) {
        assert.throws(() => write(workspace), new RegExp(`^Error: ${variable} must be a full path`), writer);
      }

      assert.equal(fs.existsSync(path.resolve(value)), false);
      assert.deepEqual(fs.readdirSync(workspace), []);
    });
  }
}

test("on Windows, drive paths and UNC paths are full paths", { skip: process.platform !== "win32" }, () => {
  for (const dir of ["C:\\data", "c:/data", "\\\\server\\share\\data", "//server/share/data"]) {
    assert.equal(resolvePluginDataDir({ CLAUDE_PLUGIN_DATA: dir }), path.resolve(dir));
  }
});

test("a run folder name that is not one plain folder name is refused", () => {
  for (const id of ["", ".", "..", "../x", "a/b", "a\\b", "C:", undefined, ["task-1"]]) {
    assert.throws(() => resolveRunDir(id), /cannot be used as a folder name/, String(id));
    assert.throws(() => resolveAgyHomeDir(id), /cannot be used as a folder name/, String(id));
  }
});

test("a run folder name can have upper case letters", () => {
  assert.equal(resolveRunDir("Gate-RUN_1"), path.join(resolvePluginDataDir(), "runs", "Gate-RUN_1"));
});

test("the root of a repository whose name ends with a carriage return is not cut", { skip: process.platform === "win32" && "Windows has no such names" }, () => {
  const workspace = path.join(fs.realpathSync(makeTempDir()), "repo\r");
  fs.mkdirSync(workspace);
  initGitRepo(workspace);

  assert.equal(resolveWorkspaceRoot(workspace), workspace);
});

// U+00A0, because Windows drops a plain space at the end of a folder name.
test("a data folder inside a repository whose name ends with a space is refused, and nothing is written", (t) => {
  const workspace = path.join(makeTempDir(), "repo\u00a0");
  fs.mkdirSync(workspace);
  initGitRepo(workspace);
  useDataDir(t, path.join(workspace, "data"));

  assert.equal(resolveWorkspaceRoot(workspace), fs.realpathSync.native(workspace).replaceAll("\\", "/"));
  assert.throws(() => ensureRunDir(workspace, "task-1"), /overlap/);
  assert.equal(fs.existsSync(path.join(workspace, "data")), false);
});

// Drops one job from the state, as pruning does with a job that is past the cap.
function dropJob(workspace, job) {
  updateState(workspace, (state) => {
    state.jobs = [job];
  });
  updateState(workspace, (state) => {
    state.jobs = [];
  });
}

test("a pruned job with a damaged id deletes nothing", (t) => {
  const dataDir = makeTempDir();
  useDataDir(t, dataDir);
  const workspace = makeTempDir();
  const otherRun = ensureRunDir(workspace, "task-other");
  const jobsDir = path.dirname(resolveJobFile(workspace, "x"));
  const outside = path.join(dataDir, "victim.json");
  fs.writeFileSync(outside, "{}");

  for (const id of ["..", ".", "", path.relative(jobsDir, path.join(dataDir, "victim"))]) {
    dropJob(workspace, { id, status: "completed" });
    assert.equal(fs.existsSync(outside), true, id);
    assert.equal(fs.existsSync(otherRun), true, id);
    assert.equal(fs.existsSync(resolveStateFile(workspace)), true, id);
  }
});

test("a pruned job deletes its own log only, whatever its record says", () => {
  const workspace = makeTempDir();
  const kept = addJobWithFiles(workspace, { id: "task-kept", status: "completed" });
  const outside = path.join(workspace, "notes.txt");
  fs.writeFileSync(outside, "mine\n");

  for (const logFile of [outside, kept.logFile, resolveJobFile(workspace, "task-kept")]) {
    const pruned = addJobWithFiles(workspace, { id: "task-gone", status: "completed" });
    dropJob(workspace, { ...pruned, logFile });
    assert.equal(fs.existsSync(logFile), true, logFile);
    assert.equal(fs.existsSync(pruned.logFile), false);
  }
});

test("a runs folder that links elsewhere stops an update before its lock, and nothing changes", (t) => {
  const dataDir = makeTempDir();
  useDataDir(t, dataDir);
  const workspace = makeTempDir();
  const job = addJobWithFiles(workspace, { id: "task-1", status: "completed" });
  updateState(workspace, (state) => {
    state.jobs = [job];
  });
  const stateFile = resolveStateFile(workspace);
  const before = fs.readFileSync(stateFile, "utf8");
  const target = makeTempDir();
  fs.mkdirSync(path.join(target, "task-1"));
  fs.symlinkSync(target, resolveRunsDir(), FOLDER_LINK);
  let mutated = false;

  assert.throws(
    () =>
      updateState(workspace, (state) => {
        mutated = true;
        state.jobs = [];
      }),
    /is a link to another folder/
  );

  assert.equal(mutated, false);
  assert.equal(fs.readFileSync(stateFile, "utf8"), before);
  assert.equal(fs.existsSync(job.logFile), true);
  assert.equal(fs.existsSync(path.join(target, "task-1")), true);
  assert.deepEqual(fs.readdirSync(path.dirname(stateFile)).sort(), ["jobs", "state.json"]);
});

test("a pruned job whose run folder is a link loses the link, and the target stays", (t) => {
  useDataDir(t, makeTempDir());
  const workspace = makeTempDir();
  const target = makeTempDir();
  fs.writeFileSync(path.join(target, "keep.txt"), "keep\n");
  fs.mkdirSync(resolveRunsDir());
  const link = resolveRunDir("task-link");
  fs.symlinkSync(target, link, FOLDER_LINK);

  dropJob(workspace, { id: "task-link", status: "completed" });

  assert.equal(fs.lstatSync(link, { throwIfNoEntry: false }), undefined);
  assert.deepEqual(fs.readdirSync(target), ["keep.txt"]);
});

test("a job with a pending stop keeps its record and its run folder, with either pid", () => {
  const workspace = makeTempDir();
  const old = new Date(Date.UTC(2026, 0, 1)).toISOString();
  const pending = [
    { id: "task-pid", status: "cancelled", pid: 4242 },
    { id: "task-agy", status: "failed", agyPid: 4242 }
  ].map((job) => ({ ...job, updatedAt: old, runDir: ensureRunDir(workspace, job.id) }));
  const finished = Array.from({ length: 51 }, (_, index) => ({
    id: `task-done-${index}`,
    status: "completed",
    updatedAt: new Date(Date.UTC(2026, 1, 1, 0, index)).toISOString()
  }));

  updateState(workspace, (state) => {
    state.jobs = [...pending, ...finished];
  });

  const jobs = listJobs(workspace);
  assert.equal(jobs.some((job) => job.id === "task-done-0"), false);
  for (const { id, runDir } of pending) {
    assert.equal(jobs.find((job) => job.id === id)?.runDir, runDir);
    assert.equal(fs.existsSync(runDir), true);
  }
});

test("a dropped record whose id is another job's in upper case, with a dot at the end or in a list deletes nothing of that job", () => {
  const workspace = makeTempDir();
  const kept = addJobWithFiles(workspace, { id: "task-kept", status: "failed", agyPid: 4242 });
  const runDir = ensureRunDir(workspace, "task-kept");

  for (const id of ["TASK-KEPT", "task-kept.", ["task-kept"]]) {
    updateState(workspace, (state) => {
      state.jobs = [kept, { id, status: "completed" }];
    });
    updateState(workspace, (state) => {
      state.jobs = [kept];
    });
    for (const file of [kept.logFile, resolveJobFile(workspace, "task-kept"), runDir]) {
      assert.equal(fs.existsSync(file), true, `${id}: ${file}`);
    }
  }
});

for (const code of ["EACCES", "EIO"]) {
  test(`a folder whose real path gives ${code} is refused, and nothing is written`, (t) => {
    const dataDir = makeTempDir();
    useDataDir(t, dataDir);
    const workspace = makeTempDir();
    const blocked = path.join(dataDir, "state");
    const fail = (original) => (target, ...rest) => {
      if (path.resolve(String(target)) === blocked) {
        throw Object.assign(new Error(`${code}: mocked`), { code });
      }
      return original(target, ...rest);
    };
    t.mock.method(fs.realpathSync, "native", fail(fs.realpathSync.native));
    t.mock.method(fs, "lstatSync", fail(fs.lstatSync));

    for (const write of [ensureStateDir, WRITERS.updateState, WRITERS.writeJobFile]) {
      assert.throws(() => write(workspace), /is a link to another folder/);
    }

    t.mock.restoreAll();
    assert.deepEqual(fs.readdirSync(dataDir), []);
  });
}

test("a runs folder that links to the plugin data folder itself is refused, so pruning cannot delete the state folder", (t) => {
  const dataDir = makeTempDir();
  useDataDir(t, dataDir);
  const workspace = makeTempDir();
  const job = addJobWithFiles(workspace, { id: "state", status: "completed" });
  updateState(workspace, (state) => {
    state.jobs = [job];
  });
  const before = fs.readFileSync(resolveStateFile(workspace), "utf8");
  fs.symlinkSync(dataDir, resolveRunsDir(), FOLDER_LINK);

  assert.throws(() => updateState(workspace, (state) => (state.jobs = [])), /is a link to another folder/);

  assert.equal(fs.readFileSync(resolveStateFile(workspace), "utf8"), before);
  assert.equal(fs.existsSync(job.logFile), true);
});

test("a workspace whose real path cannot be read is refused, and nothing is written", (t) => {
  const dataDir = makeTempDir();
  useDataDir(t, dataDir);
  const workspace = makeTempDir();
  const native = fs.realpathSync.native;
  t.mock.method(fs.realpathSync, "native", (target, ...rest) => {
    if (path.resolve(String(target)) === path.resolve(workspace)) {
      throw Object.assign(new Error("EACCES: mocked"), { code: "EACCES" });
    }
    return native(target, ...rest);
  });

  for (const write of [ensureStateDir, WRITERS.updateState, WRITERS.writeJobFile]) {
    assert.throws(() => write(workspace), /workspace .* cannot be resolved to a real folder/);
  }

  t.mock.restoreAll();
  assert.deepEqual(fs.readdirSync(dataDir), []);
});

test("a data folder path with a link and .. in it is checked and used as the same folder", (t) => {
  const outside = makeTempDir();
  const workspace = makeTempDir();
  fs.mkdirSync(path.join(workspace, "sub"));
  fs.symlinkSync(path.join(workspace, "sub"), path.join(outside, "link"), FOLDER_LINK);
  // macOS and Linux follow the link before the "..", so a write to this path would land in the workspace.
  const configured = [outside, "link", "..", "data"].join(path.sep);
  useDataDir(t, configured);

  assert.equal(resolvePluginDataDir(), path.join(outside, "data"));
  for (const write of [ensureStateDir, WRITERS.updateState, WRITERS.writeJobFile]) {
    write(workspace);
  }

  assert.deepEqual(fs.readdirSync(workspace), ["sub"]);
  assert.deepEqual(fs.readdirSync(path.join(workspace, "sub")), []);
  assert.equal(fs.existsSync(resolveStateFile(workspace)), true);
  assert.ok(fs.readdirSync(outside).includes("data"));
});

test("a job id with path parts gives no job file and no job log", () => {
  const workspace = makeTempDir();
  for (const id of ["../state", "..\\state", "../../../outside", "a/b", "..", "", null]) {
    for (const resolve of [resolveJobFile, resolveJobLogFile]) {
      assert.throws(() => resolve(workspace, id), /cannot be used as a folder name/, String(id));
    }
    assert.throws(() => writeJobFile(workspace, id, { id }), /cannot be used as a folder name/, String(id));
  }
});

for (const method of ["readFileSync", "rmSync"]) {
  test(`on Windows, a state lock whose ${method} fails once at the release is still freed`, { skip: process.platform !== "win32" }, (t) => {
    const workspace = makeTempDir();
    updateState(workspace, () => {});
    const lockFile = `${resolveStateFile(workspace)}.lock`;
    const real = fs[method];
    let failures = 0;
    t.mock.method(fs, method, (file, ...rest) => {
      if (file === lockFile && failures === 0) {
        failures += 1;
        throw Object.assign(new Error("EBUSY: mocked"), { code: "EBUSY" });
      }
      return real(file, ...rest);
    });

    updateState(workspace, (state) => {
      state.config.stopReviewGate = true;
    });

    assert.equal(failures, 1);
    assert.equal(fs.existsSync(lockFile), false);
    assert.equal(loadState(workspace).config.stopReviewGate, true);
  });
}

test("on Windows, a busy state lock is still freed when the update has used up its deadline", { skip: process.platform !== "win32" }, (t) => {
  const workspace = makeTempDir();
  updateState(workspace, () => {});
  const lockFile = `${resolveStateFile(workspace)}.lock`;
  const { rmSync } = fs;
  let failures = 0;
  t.mock.method(fs, "rmSync", (file, ...rest) => {
    if (file === lockFile && failures === 0) {
      failures += 1;
      throw Object.assign(new Error("EBUSY: mocked"), { code: "EBUSY" });
    }
    return rmSync(file, ...rest);
  });

  updateState(workspace, () => {}, { deadline: Date.now() - 1 });

  assert.equal(failures, 1);
  assert.equal(fs.existsSync(lockFile), false);
});

test("a state lock that cannot be freed does not make a saved update fail, and the next update names its holder", (t) => {
  const workspace = makeTempDir();
  updateState(workspace, () => {});
  const lockFile = `${resolveStateFile(workspace)}.lock`;
  const hits = failFor(t, "rmSync", lockFile, "EBUSY");

  updateState(workspace, (state) => {
    state.config.stopReviewGate = true;
  });

  assert.ok(hits() > 0);
  assert.equal(loadState(workspace).config.stopReviewGate, true);
  assert.throws(
    () => updateState(workspace, () => {}, { lockTimeoutMs: 0 }),
    new RegExp(`Process ${process.pid} holds the lock`)
  );
});

test("a workspace opened through a link has the same state folder as its real path", () => {
  const workspace = makeTempDir();
  const link = path.join(makeTempDir(), "other-name");
  fs.symlinkSync(workspace, link, "junction");

  assert.equal(resolveStateDir(link), resolveStateDir(workspace));
});

test("a state lock that this process could not free is freed by its next update", (t) => {
  const workspace = makeTempDir();
  updateState(workspace, () => {});
  const lockFile = `${resolveStateFile(workspace)}.lock`;
  const { rmSync } = fs;
  let busy = true;
  t.mock.method(fs, "rmSync", (file, ...rest) => {
    if (file === lockFile && busy) {
      throw Object.assign(new Error("EBUSY: mocked"), { code: "EBUSY" });
    }
    return rmSync(file, ...rest);
  });
  updateState(workspace, () => {});
  assert.equal(fs.existsSync(lockFile), true);

  busy = false;
  updateState(
    workspace,
    (state) => {
      state.config.stopReviewGate = true;
    },
    { lockTimeoutMs: 1000 }
  );

  assert.equal(loadState(workspace).config.stopReviewGate, true);
  assert.equal(fs.existsSync(lockFile), false);
});

test("a state lock that this process could not free is tried once per pass and does not stretch the lock timeout", (t) => {
  const workspace = makeTempDir();
  updateState(workspace, () => {});
  const lockFile = `${resolveStateFile(workspace)}.lock`;
  const hits = failFor(t, "rmSync", lockFile, "EBUSY");
  updateState(workspace, () => {});
  const before = hits();

  assert.throws(() => updateState(workspace, () => {}, { lockTimeoutMs: 0 }), /holds the lock/);

  assert.equal(hits() - before, 1);
});

test("on Windows, the lock of an ended process that is busy once is still taken over", { skip: process.platform !== "win32" }, (t) => {
  const workspace = makeTempDir();
  updateState(workspace, () => {});
  const lockFile = `${resolveStateFile(workspace)}.lock`;
  const deadPid = 999999;
  fs.writeFileSync(lockFile, JSON.stringify({ pid: deadPid, token: "dead" }));
  const { rmSync } = fs;
  let failures = 0;
  t.mock.method(fs, "rmSync", (file, ...rest) => {
    if (file === lockFile && failures === 0) {
      failures += 1;
      throw Object.assign(new Error("EBUSY: mocked"), { code: "EBUSY" });
    }
    return rmSync(file, ...rest);
  });

  updateState(
    workspace,
    (state) => {
      state.config.stopReviewGate = true;
    },
    { isPidAliveImpl: (pid) => pid !== deadPid }
  );

  assert.equal(failures, 1);
  assert.equal(loadState(workspace).config.stopReviewGate, true);
  assert.equal(fs.existsSync(lockFile), false);
});

test("a workspace with a very long folder name gets a state folder name that every system takes", () => {
  const name = path.basename(resolveStateDir(path.join(makeTempDir(), "w".repeat(250))));

  assert.match(name, /^w+-[a-f0-9]{16}$/);
  assert.ok(name.length <= 255, String(name.length));
});
