// Changed from upstream codex-plugin-cc (Apache-2.0), through copilot-plugin-cc: split out of
// tests/runtime.test.mjs; the job tests run the Antigravity companion against the fake agy CLI.
import { EventEmitter } from "node:events";
import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import test from "node:test";
import assert from "node:assert/strict";

import { COMPANION, findJob, IS_WINDOWS, isAlive, readTree, resolveStateDir, setUpAgy, waitFor, withEnv } from "./agy-helpers.mjs";
import { readFakeAgyRuns, SUCCESS } from "./fake-agy-fixture.mjs";
import { git, initGitRepo, makeTempDir, run } from "./helpers.mjs";

const HANG_WITH_CHILD = { actions: [{ hold: "closed" }, { hang: true }] };

function setUpTasks(behavior = "ok", env = {}) {
  const agy = setUpAgy(behavior, env);
  return {
    ...agy,
    companionSync: (args, extraEnv = {}) => run(process.execPath, [COMPANION, ...args], { cwd: agy.workspace, env: { ...agy.env, ...extraEnv } }),
    runs: () => readFakeAgyRuns(agy.binDir)
  };
}

// The companion's own functions, run in this process so a test can put a stand-in for a spawn or a stop.
const withCompanion = (tasks, fn) => withEnv(tasks.env, async () => fn(await import("../plugins/antigravity/scripts/antigravity-companion.mjs")));

function makeQueuedTask(cwd, prompt = "fix the bug") {
  const jobId = `task-test-${Math.random().toString(36).slice(2, 10)}`;
  return {
    job: {
      id: jobId,
      kind: "task",
      kindLabel: "rescue",
      title: "Antigravity Task",
      workspaceRoot: cwd,
      jobClass: "task",
      summary: prompt,
      write: false,
      createdAt: new Date().toISOString()
    },
    request: { cwd, prompt, write: false, resumeLast: false, jobId }
  };
}

// A job is ready to stop once its agy and the child of agy run. A timeout shows the record and the log,
// because the worker has no other output.
async function waitForAgyStart(tasks, jobId) {
  try {
    await waitFor(() => findJob(tasks, jobId)?.agyPid && tasks.runs()[0]?.child, 30000);
  } catch (error) {
    const job = findJob(tasks, jobId);
    const log = job?.logFile && fs.existsSync(job.logFile) ? fs.readFileSync(job.logFile, "utf8") : "(no log)";
    throw new Error(`${error.message}\njob: ${JSON.stringify(job)}\nlog:\n${log}`);
  }
  return findJob(tasks, jobId);
}

function startBackgroundTask(tasks, env = {}) {
  const launch = tasks.companionSync(["task", "--background", "--json", "run forever"], env);
  assert.equal(launch.status, 0, launch.stderr);
  return JSON.parse(launch.stdout).jobId;
}

function addJobs(tasks, ...jobs) {
  const { status, stderr } = tasks.companionSync(["task", "first"]);
  assert.equal(status, 0, stderr);
  const file = path.join(resolveStateDir(tasks), "state.json");
  const state = JSON.parse(fs.readFileSync(file, "utf8"));
  state.jobs.unshift(...jobs.map((job) => ({ jobClass: "task", updatedAt: new Date().toISOString(), ...job })));
  fs.writeFileSync(file, JSON.stringify(state));
}

test("a worker that finishes before its pid is saved leaves the job completed", async () => {
  const tasks = setUpTasks();
  await withCompanion(tasks, async ({ enqueueBackgroundTask }) => {
    const { job, request } = makeQueuedTask(tasks.workspace);

    await enqueueBackgroundTask(tasks.workspace, job, request, {
      spawnWorkerImpl: (cwd, jobId) => {
        const worker = run(process.execPath, [COMPANION, "task-worker", "--cwd", cwd, "--job-id", jobId], { cwd, env: tasks.env });
        assert.equal(worker.status, 0, worker.stderr);
        return { pid: 424242 };
      }
    });

    const finished = findJob(tasks, job.id);
    assert.equal(finished.status, "completed");
    assert.equal(finished.pid, null);
    assert.equal(tasks.runs().length, 1);
  });
});

test("a job cancelled before its worker claims it never runs and stays cancelled", async () => {
  const tasks = setUpTasks();
  await withCompanion(tasks, async ({ enqueueBackgroundTask }) => {
    const { job, request } = makeQueuedTask(tasks.workspace);

    await enqueueBackgroundTask(tasks.workspace, job, request, {
      spawnWorkerImpl: (cwd, jobId) => {
        const cancel = tasks.companionSync(["cancel", jobId]);
        assert.equal(cancel.status, 0, cancel.stderr);
        const worker = run(process.execPath, [COMPANION, "task-worker", "--cwd", cwd, "--job-id", jobId], { cwd, env: tasks.env });
        assert.equal(worker.status, 0, worker.stderr);
        return { pid: 424242 };
      }
    });

    assert.equal(findJob(tasks, job.id).status, "cancelled");
    assert.equal(findJob(tasks, job.id).pid, null);
    assert.deepEqual(tasks.runs(), []);
  });
});

test("a started worker still counts as a launch when its pid cannot be saved, even with no log", async () => {
  for (const breakLog of [false, true]) {
    const tasks = setUpTasks();
    await withCompanion(tasks, async ({ enqueueBackgroundTask }) => {
      const { job, request } = makeQueuedTask(tasks.workspace);
      const standIn = spawn(process.execPath, ["-e", "setInterval(() => {}, 1000)"], { stdio: "ignore" });
      let lockFile = null;
      try {
        const { payload } = await enqueueBackgroundTask(tasks.workspace, job, request, {
          spawnWorkerImpl: () => {
            // A live process holds the state lock past the save's 5 second wait.
            const workspaceDir = path.join(tasks.dataDir, "state", fs.readdirSync(path.join(tasks.dataDir, "state"))[0]);
            lockFile = path.join(workspaceDir, "state.json.lock");
            fs.writeFileSync(lockFile, JSON.stringify({ pid: standIn.pid, token: "held-by-test" }));
            if (breakLog) {
              const logFile = path.join(workspaceDir, "jobs", `${job.id}.log`);
              fs.rmSync(logFile);
              fs.mkdirSync(logFile);
            }
            return standIn;
          }
        });

        assert.equal(payload.status, "queued");
        if (!breakLog) {
          assert.match(fs.readFileSync(payload.logFile, "utf8"), /Could not save the worker pid: Timed out/);
        }
      } finally {
        if (lockFile) {
          fs.rmSync(lockFile, { force: true });
        }
        standIn.kill("SIGKILL");
      }
      assert.deepEqual([findJob(tasks, job.id).status, findJob(tasks, job.id).pid], ["queued", null]);
    });
  }
});

test("a worker that cannot start fails the job with the spawn error", async () => {
  const tasks = setUpTasks();
  await withCompanion(tasks, async ({ enqueueBackgroundTask }) => {
    const { job, request } = makeQueuedTask(tasks.workspace);

    await assert.rejects(
      enqueueBackgroundTask(tasks.workspace, job, request, {
        spawnWorkerImpl: () => {
          const child = new EventEmitter();
          process.nextTick(() => child.emit("error", new Error("spawn EACCES")));
          return child;
        }
      }),
      /The background worker could not start: spawn EACCES/
    );

    const failed = findJob(tasks, job.id);
    assert.equal(failed.status, "failed");
    assert.equal(failed.errorMessage, "The background worker could not start: spawn EACCES");
  });
});

test("a cancel that leaves a child whose parent exited names it and asks for a retry only when one can help", async () => {
  const tasks = setUpTasks();
  await withCompanion(tasks, async ({ cancelJob }) => {
    const { updateState } = await import("../plugins/antigravity/scripts/lib/state.mjs");
    const orphan = (pid = 4321) =>
      Object.assign(new Error(`taskkill /PID 222222 /T /F: exit=128\nStill running: PID ${pid}.`), { orphans: true, stillRunning: [pid] });
    const cases = [
      ["task-orphan-only", { 111111: null, 222222: orphan() }, true, false],
      ["task-orphan-twice", { 111111: orphan(), 222222: orphan() }, true, false],
      ["task-orphan-and-root", { 111111: new Error("taskkill failed"), 222222: orphan() }, true, true],
      ["task-undefined-reason", { 111111: undefined, 222222: orphan() }, true, true],
      // The job's own agy pid is left after its companion exits. Its own stop worked, so the cancel
      // succeeds.
      ["task-orphan-is-stopped-agy", { 111111: orphan(222222), 222222: null }, null, null],
      // Its own stop left only its child, so it is gone too; only that child is named.
      ["task-orphan-is-gone-agy", { 111111: orphan(222222), 222222: orphan() }, true, false],
      // Its own stop failed with agy still alive, so a new cancel can reach it.
      ["task-orphan-is-live-agy", { 111111: orphan(222222), 222222: new Error("taskkill failed") }, false, true]
    ];
    for (const [jobId, errors, named, retry] of cases) {
      updateState(tasks.workspace, (state) => {
        state.jobs.unshift({ id: jobId, status: "running", jobClass: "task", write: false, pid: 111111, agyPid: 222222 });
      });
      const terminateImpl = async (pid) => {
        if (errors[pid] !== null) {
          throw errors[pid];
        }
        return { attempted: true, delivered: false, method: "taskkill" };
      };

      if (named === null) {
        assert.equal((await cancelJob(tasks.workspace, jobId, { terminateImpl })).job.status, "cancelled", jobId);
      } else {
        await assert.rejects(cancelJob(tasks.workspace, jobId, { terminateImpl }), (error) => {
          assert.equal(
            /The parent of PID 4321 has exited, so a new cancel cannot reach it\. If Task Manager still shows it as an agy process, end it there\./.test(error.message),
            named,
            jobId
          );
          assert.equal(/PID 222222/.test(error.message.replace(/^[^(]*\([^)]*\)/, "")), false, jobId);
          assert.equal(/PID 4321, PID 4321/.test(error.message), false, jobId);
          assert.equal(/\(no error detail;/.test(error.message), errors[111111] === undefined, jobId);
          assert.equal(/Run \/antigravity:cancel .* again\.$/.test(error.message), retry, jobId);
          return true;
        });
      }
      // A pid that stopped, or whose own stop shows it has exited, is cleared; any other stays for a retry.
      const job = findJob(tasks, jobId);
      for (const [key, pid] of [["pid", 111111], ["agyPid", 222222]]) {
        assert.equal(job[key], errors[pid] === null || errors[pid]?.orphans ? null : pid, `${jobId} ${key}`);
      }
    }

    const jobId = "task-two-orphans";
    updateState(tasks.workspace, (state) => {
      state.jobs.unshift({ id: jobId, status: "running", jobClass: "task", write: false, pid: 111111, agyPid: 222222 });
    });
    const two = { 111111: orphan(4321), 222222: orphan(8765) };
    await assert.rejects(
      cancelJob(tasks.workspace, jobId, { terminateImpl: async (pid) => Promise.reject(two[pid]) }),
      /The parents of PID 4321, PID 8765 have exited, so a new cancel cannot reach them\. If Task Manager still shows them as agy processes, end them there\.$/
    );
  });
});

test("a cancel whose record cannot be cleared after an orphan-only stop names the child and asks for a retry", async (t) => {
  const tasks = setUpTasks();
  await withCompanion(tasks, async ({ cancelJob }) => {
    const { updateState } = await import("../plugins/antigravity/scripts/lib/state.mjs");
    const jobId = "task-orphan-unclearable";
    updateState(tasks.workspace, (state) => {
      state.jobs.unshift({ id: jobId, status: "running", jobClass: "task", write: false, pid: null, agyPid: 222222 });
    });
    const renameSync = fs.renameSync;
    const terminateImpl = async (pid) => {
      if (pid === 222222) {
        // From here on the state cannot be saved, so the pid cannot be cleared.
        t.mock.method(fs, "renameSync", () => {
          throw Object.assign(new Error("disk error"), { code: "EIO" });
        });
        throw Object.assign(new Error("Still running: PID 4321."), { orphans: true, stillRunning: [4321] });
      }
      return { attempted: false, delivered: false, method: null };
    };

    await assert.rejects(cancelJob(tasks.workspace, jobId, { terminateImpl }), (error) => {
      assert.match(error.message, /The job record could not be updated: disk error/);
      assert.match(error.message, /The parent of PID 4321 has exited/);
      assert.match(error.message, /Run \/antigravity:cancel task-orphan-unclearable again\.$/);
      return true;
    });
    t.mock.restoreAll();
    assert.equal(fs.renameSync, renameSync);
    assert.equal(findJob(tasks, jobId).agyPid, 222222);
  });
});

test("a cancel whose one record update fails after both stops keeps both pids, names the failure and asks for a retry", async (t) => {
  const tasks = setUpTasks();
  await withCompanion(tasks, async ({ cancelJob }) => {
    const { updateState } = await import("../plugins/antigravity/scripts/lib/state.mjs");
    const orphan = Object.assign(new Error("Still running: PID 4321."), { orphans: true, stillRunning: [4321] });
    for (const [jobId, agyError] of [
      ["task-both-stopped-unclearable", null],
      ["task-one-orphan-unclearable", orphan]
    ]) {
      updateState(tasks.workspace, (state) => {
        state.jobs.unshift({ id: jobId, status: "running", jobClass: "task", write: false, pid: 111111, agyPid: 222222 });
      });
      const terminateImpl = async (pid) => {
        if (pid === 222222) {
          // From here on the state cannot be saved, so no pid can be cleared.
          t.mock.method(fs, "renameSync", () => {
            throw Object.assign(new Error("disk error"), { code: "EIO" });
          });
          if (agyError) {
            throw agyError;
          }
        }
        return { attempted: true, delivered: true, method: "taskkill" };
      };

      await assert.rejects(cancelJob(tasks.workspace, jobId, { terminateImpl }), (error) => {
        if (agyError) {
          assert.match(error.message, /Still running: PID 4321\.\nThe job record could not be updated: disk error/);
          assert.match(error.message, /The parent of PID 4321 has exited/);
        } else {
          assert.equal(error.message.match(/disk error/g)?.length, 1, error.message);
        }
        assert.ok(error.message.endsWith(`Run /antigravity:cancel ${jobId} again.`), error.message);
        return true;
      });
      t.mock.restoreAll();
      const job = findJob(tasks, jobId);
      assert.deepEqual([job.status, job.pid, job.agyPid], ["cancelled", 111111, 222222], jobId);
    }
  });
});

test("a cancel whose signal fails keeps that pid and blocks a resume, and a second cancel stops the process", async () => {
  const tasks = setUpTasks();
  await withCompanion(tasks, async ({ cancelJob }) => {
    const { updateState } = await import("../plugins/antigravity/scripts/lib/state.mjs");
    const { resolveCancelableJob } = await import("../plugins/antigravity/scripts/lib/job-control.mjs");
    const [worker, agy] = [0, 1].map(() =>
      spawn(process.execPath, ["-e", "setInterval(() => {}, 1000)"], { stdio: "ignore" })
    );
    const jobId = "task-cancel-retry";
    updateState(tasks.workspace, (state) => {
      state.jobs.unshift({
        id: jobId,
        status: "running",
        jobClass: "task",
        write: false,
        threadId: "session-of-the-cancelled-task",
        pid: worker.pid,
        agyPid: agy.pid
      });
    });
    try {
      const { terminateProcessTree } = await import("../plugins/antigravity/scripts/lib/process.mjs");
      // The companion stops; agy does not.
      const failing = async (pid) => {
        if (pid === agy.pid) {
          throw new Error("taskkill failed");
        }
        return terminateProcessTree(pid);
      };
      await assert.rejects(cancelJob(tasks.workspace, jobId, { terminateImpl: failing }), /could not be stopped \(taskkill failed\)\. Run \/antigravity:cancel task-cancel-retry again\./);
      await waitFor(() => !isAlive(worker.pid));
      const pending = findJob(tasks, jobId);
      assert.deepEqual([pending.status, pending.pid, pending.agyPid], ["cancelled", null, agy.pid]);
      assert.equal(resolveCancelableJob(tasks.workspace, jobId).job.id, jobId);
      const blocked = tasks.companionSync(["task", "--resume-last", "next step"]);
      assert.equal(blocked.status, 1);
      assert.match(blocked.stderr, /Task task-cancel-retry is still running/);
      assert.equal(JSON.parse(tasks.companionSync(["task-resume-candidate", "--json"]).stdout).available, false);

      await cancelJob(tasks.workspace, jobId);

      await waitFor(() => !isAlive(worker.pid) && !isAlive(agy.pid));
      const done = findJob(tasks, jobId);
      assert.deepEqual([done.status, done.pid, done.agyPid], ["cancelled", null, null]);
      assert.throws(() => resolveCancelableJob(tasks.workspace, jobId), /already cancelled/);
      assert.equal(JSON.parse(tasks.companionSync(["task-resume-candidate", "--json"]).stdout).candidate.id, jobId);
      assert.deepEqual(tasks.runs(), []);
    } finally {
      worker.kill("SIGKILL");
      agy.kill("SIGKILL");
    }
  });
});

test("a run whose agy cannot be stopped keeps the agy pid, so a cancel can still stop it", async () => {
  const tasks = setUpTasks({ actions: [{ hold: "closed" }, SUCCESS, { hang: true }] });
  await withCompanion(tasks, async ({ cancelJob }) => {
    const { guardAgyStart, runTrackedJob } = await import("../plugins/antigravity/scripts/lib/tracked-jobs.mjs");
    const { runPrintModeTurn } = await import("../plugins/antigravity/scripts/lib/antigravity.mjs");
    const { resolveCancelableJob } = await import("../plugins/antigravity/scripts/lib/job-control.mjs");
    const job = { id: "task-stuck-agy", jobClass: "task", workspaceRoot: tasks.workspace };

    await assert.rejects(
      runTrackedJob(job, () =>
        runPrintModeTurn(tasks.workspace, {
          profile: "read",
          runId: job.id,
          prompt: "x",
          resultGraceMs: 100,
          guardStart: guardAgyStart(tasks.workspace, job.id),
          terminateImpl: async () => {
            throw new Error("taskkill failed");
          }
        })
      ),
      /could not be stopped.*taskkill failed/
    );
    const failed = findJob(tasks, job.id);
    const [{ pid: agyPid, child: childPid }] = tasks.runs();
    assert.deepEqual([failed.status, failed.pid, failed.agyPid], ["failed", null, agyPid]);
    assert.ok(isAlive(agyPid));
    assert.equal(resolveCancelableJob(tasks.workspace, job.id).job.id, job.id);

    await cancelJob(tasks.workspace, job.id);

    await waitFor(() => !isAlive(agyPid) && !isAlive(childPid));
    const stopped = findJob(tasks, job.id);
    assert.deepEqual([stopped.status, stopped.agyPid], ["failed", null]);
  });
});

test("a worker that stops before it runs its job marks the job failed", () => {
  const tasks = setUpTasks();
  const jobId = "task-no-request";
  const stateDir = path.join(tasks.dataDir, "state");
  // A real job gives the folder its name, so the broken one goes in the same workspace.
  assert.equal(tasks.companionSync(["task", "first"]).status, 0);
  const [workspace] = fs.readdirSync(stateDir);
  const stateFile = path.join(stateDir, workspace, "state.json");
  const state = JSON.parse(fs.readFileSync(stateFile, "utf8"));
  state.jobs.unshift({ id: jobId, status: "queued", jobClass: "task", updatedAt: new Date().toISOString() });
  fs.writeFileSync(stateFile, JSON.stringify(state));
  fs.writeFileSync(path.join(stateDir, workspace, "jobs", `${jobId}.json`), JSON.stringify({ id: jobId }));

  const worker = tasks.companionSync(["task-worker", "--job-id", jobId]);

  assert.equal(worker.status, 1);
  const failed = findJob(tasks, jobId);
  assert.equal(failed.status, "failed");
  assert.match(failed.errorMessage, /The background worker stopped: Stored job task-no-request is missing its task request payload\./);
});

test("a cancel that picked a queued job still stops the agy that its worker started since", async () => {
  const tasks = setUpTasks(HANG_WITH_CHILD);
  await withCompanion(tasks, async ({ enqueueBackgroundTask, cancelJob }) => {
    const { resolveCancelableJob } = await import("../plugins/antigravity/scripts/lib/job-control.mjs");
    const { job, request } = makeQueuedTask(tasks.workspace);
    // A stand-in that never claims the job, so the cancel below picks it while it is queued.
    const standIn = spawn(process.execPath, ["-e", "setInterval(() => {}, 1000)"], { stdio: "ignore" });
    try {
      await enqueueBackgroundTask(tasks.workspace, job, request, { spawnWorkerImpl: () => standIn });
      const { workspaceRoot, job: picked } = resolveCancelableJob(tasks.workspace, job.id);
      assert.equal(picked.status, "queued");
      assert.equal(picked.pid, standIn.pid);

      const worker = spawn(process.execPath, [COMPANION, "task-worker", "--cwd", tasks.workspace, "--job-id", job.id], {
        cwd: tasks.workspace,
        env: tasks.env,
        detached: true,
        stdio: "ignore"
      });
      const { agyPid } = await waitForAgyStart(tasks, job.id);
      const [{ child: childPid }] = tasks.runs();

      await cancelJob(workspaceRoot, picked.id);

      await waitFor(() => [worker.pid, agyPid, childPid].every((pid) => !isAlive(pid)), 10000);
      assert.equal(findJob(tasks, job.id).status, "cancelled");
    } finally {
      standIn.kill("SIGKILL");
    }
  });
});

test("overrideFailed cancels a failed job and stops the agy it kept; a finished job is refused without it, and a completed one always", async () => {
  const tasks = setUpTasks();
  await withCompanion(tasks, async ({ cancelJob }) => {
    const { updateState } = await import("../plugins/antigravity/scripts/lib/state.mjs");
    const stopped = [];
    const terminateImpl = async (pid) => {
      if (pid) {
        stopped.push(pid);
      }
      return { attempted: false, delivered: false, method: null };
    };
    updateState(tasks.workspace, (state) => {
      state.jobs.unshift(
        { id: "task-failed-kept", status: "failed", jobClass: "task", write: false, pid: null, agyPid: 333333, errorMessage: "agy exited." },
        { id: "task-failed-done", status: "failed", jobClass: "task", write: false, pid: null, agyPid: null, errorMessage: "agy exited." },
        { id: "task-completed", status: "completed", jobClass: "task", write: false, pid: null, agyPid: null }
      );
    });

    await assert.rejects(cancelJob(tasks.workspace, "task-failed-done", { terminateImpl }), /Job task-failed-done is already failed, so there is nothing to cancel\./);
    await assert.rejects(cancelJob(tasks.workspace, "task-completed", { terminateImpl, overrideFailed: true }), /Job task-completed is already completed/);
    await cancelJob(tasks.workspace, "task-failed-kept", { terminateImpl, reason: "The stop-time review timed out.", overrideFailed: true });

    const job = findJob(tasks, "task-failed-kept");
    assert.deepEqual([job.status, job.errorMessage, job.agyPid], ["cancelled", "The stop-time review timed out.", null]);
    assert.deepEqual(stopped, [333333]);
  });
});

test("cancel stops a background task's worker, its agy and the child of agy, and removes the run folder", async () => {
  const tasks = setUpTasks(HANG_WITH_CHILD);
  const jobId = startBackgroundTask(tasks);
  const { pid: workerPid, agyPid } = await waitForAgyStart(tasks, jobId);
  const [{ pid, child }] = tasks.runs();
  assert.equal(pid, agyPid);
  assert.equal(JSON.parse(fs.readFileSync(path.join(resolveStateDir(tasks), "jobs", `${jobId}.json`), "utf8")).agyPid, agyPid);
  assert.deepEqual(tasks.runFolders(), [jobId]);

  const waited = JSON.parse(tasks.companionSync(["status", jobId, "--wait", "--timeout-ms", "300", "--json"]).stdout);
  assert.deepEqual([waited.waitTimedOut, waited.timeoutMs, waited.job.status], [true, 300, "running"]);

  const started = Date.now();
  const cancel = tasks.companionSync(["cancel", jobId, "--json"]);
  assert.equal(cancel.status, 0, cancel.stderr);
  assert.deepEqual(JSON.parse(cancel.stdout), {
    jobId,
    status: "cancelled",
    title: "Antigravity Task",
    turnInterruptAttempted: false,
    turnInterrupted: false
  });
  await waitFor(() => [workerPid, agyPid, child].every((id) => !isAlive(id)), 10000);
  assert.ok(Date.now() - started < 10000);
  const job = findJob(tasks, jobId);
  assert.deepEqual([job.status, job.pid, job.agyPid, job.runDir], ["cancelled", null, null, null]);
  assert.deepEqual(tasks.runFolders(), []);
});

test("cancel still stops a job whose log is refused and whose job file cannot be written", async () => {
  const tasks = setUpTasks(HANG_WITH_CHILD);
  const jobId = startBackgroundTask(tasks);
  const { pid: workerPid, agyPid } = await waitForAgyStart(tasks, jobId);
  const jobs = path.join(resolveStateDir(tasks), "jobs");
  const other = path.join(makeTempDir(), "other.txt");
  fs.writeFileSync(other, "mine\n");
  fs.rmSync(path.join(jobs, `${jobId}.log`));
  fs.linkSync(other, path.join(jobs, `${jobId}.log`));
  fs.rmSync(path.join(jobs, `${jobId}.json`));
  fs.mkdirSync(path.join(jobs, `${jobId}.json`, "in-the-way"), { recursive: true });

  const cancel = tasks.companionSync(["cancel"]);

  assert.equal(cancel.status, 0, cancel.stderr);
  await waitFor(() => !isAlive(workerPid) && !isAlive(agyPid));
  const job = findJob(tasks, jobId);
  assert.deepEqual([job.status, job.pid, job.agyPid], ["cancelled", null, null]);
  assert.equal(fs.readFileSync(other, "utf8"), "mine\n");
});

test("status and a cancel without an id find a job whose stop did not finish", () => {
  const tasks = setUpTasks();
  // A pid that no process has: the largest one that Windows and Linux can give is far lower.
  addJobs(tasks, { id: "task-pending", status: "cancelled", agyPid: 2147483646 });

  const report = JSON.parse(tasks.companionSync(["status", "--json"]).stdout);
  assert.deepEqual(report.running.map((job) => job.id), ["task-pending"]);
  assert.match(tasks.companionSync(["status"]).stdout, /task-pending .*\/antigravity:cancel task-pending/);
  assert.match(tasks.companionSync(["status", "task-pending"]).stdout, /may still run\. Stop it: \/antigravity:cancel task-pending/);

  const cancel = tasks.companionSync(["cancel"]);
  assert.equal(cancel.status, 0, cancel.stderr);
  assert.equal(findJob(tasks, "task-pending").agyPid, null);
  assert.match(tasks.companionSync(["cancel"]).stderr, /No active Antigravity jobs to cancel/);
});

test("a log path in a damaged record is neither read nor written", () => {
  const tasks = setUpTasks();
  const other = path.join(makeTempDir(), "other.txt");
  fs.writeFileSync(other, "[2026-01-01T00:00:00.000Z] secret line\n");
  addJobs(tasks, { id: "task-damaged", status: "running", logFile: other });

  assert.doesNotMatch(tasks.companionSync(["status", "--json"]).stdout, /secret line/);
  assert.equal(tasks.companionSync(["cancel", "task-damaged"]).status, 0);
  assert.equal(fs.readFileSync(other, "utf8"), "[2026-01-01T00:00:00.000Z] secret line\n");
});

test("result shows the error of the state when the job file cannot be read, and names the job log", () => {
  const tasks = setUpTasks();
  addJobs(tasks, { id: "task-unreadable", status: "failed", title: "Antigravity Task", errorMessage: "The result could not be saved: disk full" });
  fs.writeFileSync(path.join(resolveStateDir(tasks), "jobs", "task-unreadable.json"), "{ cut");

  const result = tasks.companionSync(["result", "task-unreadable"]);

  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /The result could not be saved: disk full\nThe job file cannot be read: /);
  assert.ok(result.stdout.includes(path.join("jobs", "task-unreadable.log")), result.stdout);
});

test("a state file that cannot be read is an error for each job command, and it stays as it is", () => {
  const tasks = setUpTasks();
  addJobs(tasks);
  fs.writeFileSync(path.join(resolveStateDir(tasks), "state.json"), "{ cut");
  for (const args of [["status"], ["result"], ["cancel"], ["task-resume-candidate"], ["task", "--resume-last"]]) {
    const { status, stdout, stderr } = tasks.companionSync(args);
    assert.equal(status, 1, args.join(" "));
    assert.match(stderr, /state\.json/, args.join(" "));
    assert.doesNotMatch(stdout, /No jobs/);
  }
  assert.equal(fs.readFileSync(path.join(resolveStateDir(tasks), "state.json"), "utf8"), "{ cut");
});

test("a relative data folder of the companion refuses each command and writes nothing", () => {
  const tasks = setUpTasks();
  const env = { ANTIGRAVITY_COMPANION_PLUGIN_DATA: "data" };
  for (const args of [["task", "x"], ["task", "--background", "x"], ["task-worker", "--job-id", "task-x"], ["status"], ["result"], ["cancel"], ["task-resume-candidate"]]) {
    const { status, stderr } = tasks.companionSync(args, env);
    assert.equal(status, 1, args.join(" "));
    assert.match(stderr, /ANTIGRAVITY_COMPANION_PLUGIN_DATA/, args.join(" "));
  }
  assert.deepEqual([readTree(tasks.workspace), readTree(tasks.dataDir)], [{}, {}]);
  assert.deepEqual(tasks.runs(), []);
});

test("cancel stops a review that leads no process group, also after its companion was killed", async () => {
  for (const killFirst of [false, true]) {
    const tasks = setUpTasks(HANG_WITH_CHILD);
    initGitRepo(tasks.workspace);
    git(tasks.workspace, "commit", "-q", "--allow-empty", "-m", "init");
    fs.writeFileSync(path.join(tasks.workspace, "new.txt"), "new\n");
    // As Claude's Bash tool starts it.
    const review = spawn(process.execPath, [COMPANION, "review"], { cwd: tasks.workspace, env: tasks.env, stdio: "ignore" });
    const exited = new Promise((resolve) => review.on("exit", resolve));
    await waitFor(() => tasks.runs()[0]?.child, 30000);
    const [{ pid: agyPid, child }] = tasks.runs();
    const [jobId] = tasks.runFolders();
    assert.equal(findJob(tasks, jobId).agyPid, agyPid);
    if (killFirst) {
      review.kill("SIGKILL");
      await exited;
    }

    const cancel = tasks.companionSync(["cancel", jobId]);

    assert.equal(cancel.status, 0, cancel.stderr);
    // On Windows, agy ends with its killed companion, and a cancel cannot reach the child that agy left.
    if (IS_WINDOWS && killFirst) {
      process.kill(child);
    }
    await waitFor(() => [review.pid, agyPid, child].every((pid) => !isAlive(pid)), 10000);
    await exited;
    assert.deepEqual(tasks.runFolders(), []);
  }
});

const OTHER_PROGRAM = "setInterval(() => {}, 1000)";
const reusedNote = (pid) => `PID ${pid} now belongs to another program, so it was not stopped.`;

test("a cancel does not stop a program that now has a job's pid, and says so", async () => {
  const minutesAgo = (minutes) => new Date(Date.now() - minutes * 60000).toISOString();
  const endedMark = IS_WINDOWS ? { pipe: "antigravity-companion-ended" } : { start: "an earlier start", savedAt: Date.now() + 60000 };
  const tasks = setUpTasks();
  await withCompanion(tasks, async ({ cancelJob }) => {
    const { updateState } = await import("../plugins/antigravity/scripts/lib/state.mjs");
    const { terminateProcessTree } = await import("../plugins/antigravity/scripts/lib/process.mjs");
    // The real lookup, with more time than usual, because PowerShell can be slow.
    const terminateImpl = (pid, options) => terminateProcessTree(pid, { ...options, deadline: Date.now() + 30000 });
    const other = spawn(process.execPath, ["-e", OTHER_PROGRAM], { stdio: "ignore" });
    try {
      for (const [name, record, message] of [
        ["saved by an older version", { status: "running", updatedAt: minutesAgo(1), pid: other.pid }, "Cancelled by user. "],
        ["with a mark", { status: "running", updatedAt: minutesAgo(0), agyPid: other.pid, agyPidMark: endedMark }, "Cancelled by user. "],
        [
          "cancelled by an older version",
          { status: "cancelled", startedAt: minutesAgo(2), updatedAt: minutesAgo(1), pid: other.pid, errorMessage: "Cancelled." },
          "Cancelled. "
        ],
        // A cancel by the older version can have changed updatedAt after the reuse, so its end counts.
        [
          "failed in an older version",
          { status: "failed", completedAt: minutesAgo(1), updatedAt: new Date(Date.now() + 60000).toISOString(), agyPid: other.pid, errorMessage: "Failed." },
          "Failed. "
        ]
      ]) {
        const id = `task-${name.replaceAll(" ", "-")}`;
        updateState(tasks.workspace, (state) => {
          state.jobs.unshift({ id, jobClass: "task", write: false, ...record });
        });

        const { job } = await cancelJob(tasks.workspace, id, { terminateImpl });

        assert.ok(isAlive(other.pid), name);
        const saved = findJob(tasks, id);
        assert.deepEqual([saved.status, saved.pid ?? null, saved.agyPid ?? null], [record.status === "failed" ? "failed" : "cancelled", null, null], name);
        assert.equal(saved.errorMessage, `${message}${reusedNote(other.pid)}`, name);
        assert.equal(job.errorMessage, saved.errorMessage, name);
      }

      // Here the older version's cancel came after the program started, so the pid can be either one's.
      const updatedAt = minutesAgo(0);
      updateState(tasks.workspace, (state) => {
        state.jobs.unshift({ id: "task-unsure", jobClass: "task", write: false, status: "cancelled", startedAt: minutesAgo(2), updatedAt, agyPid: other.pid });
      });
      for (const attempt of [1, 2]) {
        await assert.rejects(
          cancelJob(tasks.workspace, "task-unsure", { terminateImpl }),
          new RegExp(`PID ${other.pid} was not stopped, .*: an older version saved it\\.`)
        );
        assert.ok(isAlive(other.pid), `attempt ${attempt}`);
        const saved = findJob(tasks, "task-unsure");
        assert.deepEqual([saved.agyPid, saved.agyPidMark], [other.pid, { savedAt: Date.parse(updatedAt), unsure: true }]);
      }
    } finally {
      other.kill("SIGKILL");
    }
  });
});

test("a cancel that cannot check a pid stops nothing and keeps it with its old time, so a later cancel is safe", async () => {
  const tasks = setUpTasks();
  await withCompanion(tasks, async ({ cancelJob }) => {
    const { updateState } = await import("../plugins/antigravity/scripts/lib/state.mjs");
    const { terminateProcessTree } = await import("../plugins/antigravity/scripts/lib/process.mjs");
    const updatedAt = new Date(Date.now() - 60000).toISOString();
    const other = spawn(process.execPath, ["-e", OTHER_PROGRAM], { stdio: "ignore" });
    try {
      updateState(tasks.workspace, (state) => {
        state.jobs.unshift({ id: "task-unchecked", status: "running", jobClass: "task", write: false, updatedAt, pid: other.pid });
      });

      await assert.rejects(
        cancelJob(tasks.workspace, "task-unchecked", {
          // Linux needs no time for its lookup, so this test takes the macOS way everywhere.
          terminateImpl: (pid, options) => terminateProcessTree(pid, { ...options, platform: "darwin", deadline: Date.now() - 1 })
        }),
        new RegExp(`PID ${other.pid} was not stopped, .*no time was left.*Run /antigravity:cancel task-unchecked again\\.$`)
      );

      const kept = findJob(tasks, "task-unchecked");
      assert.deepEqual([kept.status, kept.pid, kept.pidMark], ["cancelled", other.pid, { savedAt: Date.parse(updatedAt) }]);
      await cancelJob(tasks.workspace, "task-unchecked", {
        terminateImpl: (pid, options) => terminateProcessTree(pid, { ...options, deadline: Date.now() + 30000 })
      });
      assert.ok(isAlive(other.pid));
      assert.match(findJob(tasks, "task-unchecked").errorMessage, /now belongs to another program/);
    } finally {
      other.kill("SIGKILL");
    }
  });
});

test("a cancel stops a live companion with no start time lookup, and the agy of a companion that was killed", async () => {
  for (const killed of [false, true]) {
    const tasks = setUpTasks(HANG_WITH_CHILD);
    await withCompanion(tasks, async ({ cancelJob }) => {
      const { runCommandAsync, terminateProcessTree } = await import("../plugins/antigravity/scripts/lib/process.mjs");
      const job = await waitForAgyStart(tasks, startBackgroundTask(tasks));
      const [{ child: childPid }] = tasks.runs();
      // The worker's own mark took the place of the launcher's.
      assert.deepEqual(Object.keys(job.pidMark), IS_WINDOWS ? ["pipe"] : ["start", "savedAt"]);
      assert.deepEqual(Object.keys(job.agyPidMark), [IS_WINDOWS ? "pipe" : "start", "savedAt"]);
      if (killed) {
        process.kill(job.pid, "SIGKILL");
        await waitFor(() => !isAlive(job.pid));
      }

      const commands = [];
      await cancelJob(tasks.workspace, job.id, {
        terminateImpl: (pid, options) =>
          terminateProcessTree(pid, {
            ...options,
            deadline: Date.now() + 30000,
            runCommandImpl: (command, args, commandOptions) => {
              commands.push([pid, command]);
              return runCommandAsync(command, args, commandOptions);
            }
          })
      });

      // On Windows, agy ends with its killed companion, and a cancel cannot reach the child that agy left.
      if (IS_WINDOWS && killed) {
        process.kill(childPid);
      }
      await waitFor(() => [job.pid, job.agyPid, childPid].every((pid) => !isAlive(pid)));
      assert.equal(findJob(tasks, job.id).errorMessage, "Cancelled by user.");
      if (IS_WINDOWS) {
        const forCompanion = commands.filter(([pid]) => pid === job.pid).map(([, command]) => command);
        assert.deepEqual(forCompanion, killed ? [] : ["taskkill"]);
      }
    });
  }
});

test(
  "on Windows, a companion's stop that also ends agy starts no second taskkill",
  { skip: !IS_WINDOWS && "only Windows stops the companion first" },
  async () => {
    const { stopJobProcesses } = await import("../plugins/antigravity/scripts/lib/tracked-jobs.mjs");
    const { terminateProcessTree } = await import("../plugins/antigravity/scripts/lib/process.mjs");
    const living = new Set([111111, 222222]);
    const commands = [];
    const mark = { savedAt: Date.now() };

    const { outcomes } = await stopJobProcesses({ pid: 111111, agyPid: 222222 }, (key) =>
      terminateProcessTree(key === "pid" ? 111111 : 222222, {
        // The companion's mark needs no lookup in this test.
        mark: key === "pid" ? undefined : mark,
        runCommandImpl: async (command, args) => {
          commands.push([command, args[1]]);
          living.clear();
          return { command, args, status: 0, signal: null, stdout: "", stderr: "", error: null };
        },
        killImpl(pid) {
          if (!living.has(pid)) {
            throw Object.assign(new Error("no such process"), { code: "ESRCH" });
          }
        }
      })
    );

    assert.deepEqual(outcomes.map((outcome) => outcome.status), ["fulfilled", "fulfilled"]);
    assert.deepEqual(commands, [["taskkill", "111111"]]);
  }
);

test("a companion's stop that hangs does not keep the agy stop from starting", { timeout: 30000 }, async () => {
  const { stopJobProcesses } = await import("../plugins/antigravity/scripts/lib/tracked-jobs.mjs");
  // With less than 1 second left, the agy stop still starts before the deadline.
  for (const timeLeftMs of [Infinity, 800]) {
    const deadline = Date.now() + timeLeftMs;
    const started = [];
    let endCompanionStop;

    // The companion's stop ends only once the agy stop has started.
    await stopJobProcesses(
      { pid: 111111, agyPid: 222222 },
      (key) => {
        started.push(key);
        if (key === "agyPid") {
          endCompanionStop();
          assert.ok(Date.now() < deadline, `${Date.now() - deadline} ms late`);
          return Promise.resolve();
        }
        return new Promise((resolve) => {
          endCompanionStop = resolve;
        });
      },
      deadline
    ).then(({ outcomes }) => assert.deepEqual(outcomes.map(({ status }) => status), ["fulfilled", "fulfilled"]));

    assert.deepEqual(started, ["pid", "agyPid"]);
  }
});

test("a cancel updates the record only after both stops, because the wait for the state lock would hold back the agy stop", async () => {
  const tasks = setUpTasks();
  await withCompanion(tasks, async ({ cancelJob }) => {
    const { updateState } = await import("../plugins/antigravity/scripts/lib/state.mjs");
    const id = "task-clear-last";
    updateState(tasks.workspace, (state) => {
      state.jobs.unshift({ id, status: "running", jobClass: "task", write: false, pid: 111111, agyPid: 222222 });
    });
    let atAgyStop = null;

    const { job } = await cancelJob(tasks.workspace, id, {
      terminateImpl: async (pid) => {
        if (pid === 222222) {
          atAgyStop = findJob(tasks, id);
        }
        return { attempted: false, delivered: false, method: null, reused: true };
      }
    });

    assert.deepEqual([atAgyStop.pid, atAgyStop.agyPid], [111111, 222222]);
    const saved = findJob(tasks, id);
    assert.deepEqual([saved.pid, saved.agyPid], [null, null]);
    assert.equal(saved.errorMessage, `Cancelled by user. ${reusedNote(111111)} ${reusedNote(222222)}`);
    assert.equal(job.errorMessage, saved.errorMessage);
  });
});
