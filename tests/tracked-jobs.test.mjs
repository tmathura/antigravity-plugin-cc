// Changed from upstream codex-plugin-cc (Apache-2.0), through copilot-plugin-cc: not in upstream;
// renamed for the antigravity plugin; adds tests for the run folder, the start guard and the key.
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import assert from "node:assert/strict";

import { makeTempDir, skipFileLinks } from "./helpers.mjs";
import {
  appendLogBlock,
  appendLogLine,
  createJobLogFile,
  createJobProgressUpdater,
  createProgressReporter,
  guardAgyStart,
  runTrackedJob
} from "../plugins/antigravity/scripts/lib/tracked-jobs.mjs";
import { renderStoredJobResult } from "../plugins/antigravity/scripts/lib/render.mjs";
import {
  hasPendingStop,
  listJobs,
  readJobFile,
  resolveJobFile,
  resolveJobLogFile,
  resolveRunDir,
  resolveStateFile,
  updateState,
  upsertJob,
  writeJobFile
} from "../plugins/antigravity/scripts/lib/state.mjs";

process.env.CLAUDE_PLUGIN_DATA = makeTempDir();
delete process.env.GEMINI_API_KEY;

function findJob(workspace, id) {
  return listJobs(workspace).find((job) => job.id === id);
}

function cancelJob(workspace, id) {
  updateState(workspace, (state) => {
    const job = state.jobs.find((entry) => entry.id === id);
    job.status = "cancelled";
    job.phase = "cancelled";
  });
}

const execution = { exitStatus: 0, threadId: "sess-1", payload: { ok: true }, rendered: "done\n", summary: "Done" };

test("runTrackedJob creates and completes a new foreground job", async () => {
  const workspace = makeTempDir();

  await runTrackedJob({ id: "task-new", workspaceRoot: workspace, title: "Antigravity Task" }, async () => execution);

  const job = findJob(workspace, "task-new");
  assert.equal(job.status, "completed");
  assert.equal(job.threadId, "sess-1");
  assert.equal(job.pid, null);
  assert.equal(readJobFile(resolveJobFile(workspace, "task-new")).rendered, "done\n");
});

test("runTrackedJob never runs a job that was cancelled before it started", async () => {
  const workspace = makeTempDir();
  upsertJob(workspace, { id: "task-cancelled", status: "cancelled", phase: "cancelled" });
  let ran = false;

  await assert.rejects(
    runTrackedJob({ id: "task-cancelled", workspaceRoot: workspace, status: "queued" }, async () => {
      ran = true;
      return execution;
    }),
    /Job task-cancelled was cancelled or removed before it started, so it did not run\./
  );

  assert.equal(ran, false);
  assert.equal(findJob(workspace, "task-cancelled").status, "cancelled");
});

test("runTrackedJob never revives a stored job whose record is gone", async () => {
  const workspace = makeTempDir();
  let ran = false;

  await assert.rejects(
    runTrackedJob({ id: "task-gone", workspaceRoot: workspace, status: "queued" }, async () => {
      ran = true;
      return execution;
    }),
    /cancelled or removed before it started/
  );

  assert.equal(ran, false);
  assert.equal(findJob(workspace, "task-gone"), undefined);
  assert.equal(fs.existsSync(resolveJobFile(workspace, "task-gone")), false);
});

test("a cancel during the run is not overwritten by the final write or by progress", async () => {
  const workspace = makeTempDir();
  const progress = createJobProgressUpdater(workspace, "task-race");

  await runTrackedJob({ id: "task-race", workspaceRoot: workspace }, async () => {
    cancelJob(workspace, "task-race");
    progress({ phase: "editing", threadId: "sess-2" });
    return execution;
  });

  const job = findJob(workspace, "task-race");
  assert.equal(job.status, "cancelled");
  assert.equal(job.phase, "cancelled");
  assert.equal(readJobFile(resolveJobFile(workspace, "task-race")).status, "running");
});

test("a cancel during a failing run is not overwritten by the failed write", async () => {
  const workspace = makeTempDir();

  await assert.rejects(
    runTrackedJob({ id: "task-fail", workspaceRoot: workspace }, async () => {
      cancelJob(workspace, "task-fail");
      throw new Error("agy exited");
    }),
    /agy exited/
  );

  assert.equal(findJob(workspace, "task-fail").status, "cancelled");
});

test("a progress write that fails keeps the job file, and the run still completes", async (t) => {
  const workspace = makeTempDir();
  const progress = createJobProgressUpdater(workspace, "task-full");

  await runTrackedJob({ id: "task-full", workspaceRoot: workspace }, async () => {
    const writeFileSync = fs.writeFileSync;
    const failingWrite = t.mock.method(fs, "writeFileSync", (filePath, ...rest) => {
      if (String(filePath).endsWith(".tmp")) {
        writeFileSync(filePath, "{ half", "utf8");
        throw Object.assign(new Error("disk full"), { code: "ENOSPC" });
      }
      return writeFileSync(filePath, ...rest);
    });
    progress({ phase: "editing" });
    failingWrite.mock.restore();
    assert.equal(readJobFile(resolveJobFile(workspace, "task-full")).status, "running");
    return execution;
  });

  const job = findJob(workspace, "task-full");
  assert.equal(job.status, "completed");
  assert.equal(job.pid, null);
  assert.equal(readJobFile(resolveJobFile(workspace, "task-full")).rendered, "done\n");
});

test("a progress value whose write failed is written by the next event", async (t) => {
  const workspace = makeTempDir();
  const progress = createJobProgressUpdater(workspace, "task-retry");

  await runTrackedJob({ id: "task-retry", workspaceRoot: workspace }, async () => {
    const failingRename = t.mock.method(fs, "renameSync", () => {
      throw Object.assign(new Error("disk full"), { code: "ENOSPC" });
    });
    progress({ phase: "editing" });
    failingRename.mock.restore();
    assert.equal(findJob(workspace, "task-retry").phase, "starting");

    progress({ phase: "editing" });
    assert.equal(findJob(workspace, "task-retry").phase, "editing");
    return execution;
  });
});

test("a failed final status write still returns the finished run and logs the error", async (t) => {
  const workspace = makeTempDir();
  const logFile = createJobLogFile(workspace, "task-final", "Antigravity Task");

  const result = await runTrackedJob({ id: "task-final", workspaceRoot: workspace }, async () => {
    t.mock.method(fs, "renameSync", () => {
      throw Object.assign(new Error("disk full"), { code: "ENOSPC" });
    });
    return execution;
  }, { logFile });
  t.mock.restoreAll();

  assert.equal(result, execution);
  const log = fs.readFileSync(logFile, "utf8");
  assert.match(log, /Could not save the final job status: disk full/);
  assert.match(log, /Final output\ndone/);
});

test("a finished run returns its result even when the state and the log cannot be written", async (t) => {
  const workspace = makeTempDir();
  const logFile = createJobLogFile(workspace, "task-full-disk", "Antigravity Task");

  const result = await runTrackedJob({ id: "task-full-disk", workspaceRoot: workspace }, async () => {
    for (const method of ["renameSync", "writeFileSync"]) {
      t.mock.method(fs, method, () => {
        throw Object.assign(new Error("disk full"), { code: "ENOSPC" });
      });
    }
    return execution;
  }, { logFile });
  t.mock.restoreAll();

  assert.equal(result, execution);
});

test("the runner's error is kept when its failed status cannot be saved", async (t) => {
  const workspace = makeTempDir();

  await assert.rejects(
    runTrackedJob({ id: "task-double-fail", workspaceRoot: workspace }, async () => {
      t.mock.method(fs, "renameSync", () => {
        throw Object.assign(new Error("disk full"), { code: "ENOSPC" });
      });
      throw new Error("agy exited with code 1");
    }),
    /agy exited with code 1/
  );
  t.mock.restoreAll();
});

test("a broken job file does not stop the final status write", async () => {
  const workspace = makeTempDir();

  await runTrackedJob({ id: "task-broken", workspaceRoot: workspace }, async () => {
    fs.writeFileSync(resolveJobFile(workspace, "task-broken"), "", "utf8");
    return execution;
  });

  assert.equal(findJob(workspace, "task-broken").status, "completed");
  assert.equal(readJobFile(resolveJobFile(workspace, "task-broken")).rendered, "done\n");
});

test("runTrackedJob checks the session in the stored record, not only the caller's copy", async () => {
  const workspace = makeTempDir();
  upsertJob(workspace, { id: "task-queued", status: "queued", sessionId: "ended-later" });
  updateState(workspace, (state) => {
    state.closedSessions = [{ id: "ended-later", closedAt: new Date().toISOString() }];
  });
  let ran = false;

  await assert.rejects(
    runTrackedJob({ id: "task-queued", workspaceRoot: workspace, status: "queued" }, async () => {
      ran = true;
      return execution;
    }),
    /Claude session ended-later has ended/
  );

  assert.equal(ran, false);
  assert.equal(findJob(workspace, "task-queued").status, "queued");
});

test("runTrackedJob refuses a new job for a Claude session that has ended", async () => {
  const workspace = makeTempDir();
  updateState(workspace, (state) => {
    state.closedSessions = [{ id: "ended", closedAt: new Date().toISOString() }];
  });

  await assert.rejects(
    runTrackedJob({ id: "task-ended", workspaceRoot: workspace, sessionId: "ended" }, async () => execution),
    /Claude session ended has ended/
  );
  assert.equal(findJob(workspace, "task-ended"), undefined);
});

const KEY = "AIza-fixture-key-0123456789";
const MARK = "[GEMINI_API_KEY]";

function useKey(t) {
  process.env.GEMINI_API_KEY = KEY;
  t.after(() => delete process.env.GEMINI_API_KEY);
}

// The text on disk, so that a key in any field or property name is found.
function readRecords(workspace, id) {
  return {
    jobFile: fs.readFileSync(resolveJobFile(workspace, id), "utf8"),
    stateFile: fs.readFileSync(resolveStateFile(workspace), "utf8")
  };
}

function savedRecords(workspace, id) {
  return [readJobFile(resolveJobFile(workspace, id)), findJob(workspace, id)];
}

const agyFields = (record) => [record.status, record.agyPid ?? null, record.runDir ?? null];

test("a run folder on the job is in both records when the runner starts, and a completed run clears it with the agy pid", async () => {
  const workspace = makeTempDir();
  const runDir = resolveRunDir("task-dir");

  await runTrackedJob({ id: "task-dir", workspaceRoot: workspace, runDir }, async () => {
    guardAgyStart(workspace, "task-dir")(() => 4242);
    for (const record of savedRecords(workspace, "task-dir")) {
      assert.deepEqual(agyFields(record), ["running", 4242, runDir]);
    }
    return execution;
  });

  for (const record of savedRecords(workspace, "task-dir")) {
    assert.deepEqual(agyFields(record), ["completed", null, null]);
  }
});

for (const [name, fail] of [
  ["a non-zero exit status", async () => ({ ...execution, exitStatus: 1 })],
  [
    "a runner that throws",
    async () => {
      throw new Error("agy exited");
    }
  ]
]) {
  test(`${name} clears the agy pid and the run folder in both records`, async () => {
    const workspace = makeTempDir();

    await runTrackedJob({ id: "task-bad", workspaceRoot: workspace, runDir: resolveRunDir("task-bad") }, async () => {
      guardAgyStart(workspace, "task-bad")(() => 4242);
      return fail();
    }).catch((error) => assert.match(error.message, /agy exited/));

    for (const record of savedRecords(workspace, "task-bad")) {
      assert.deepEqual(agyFields(record), ["failed", null, null]);
    }
  });
}

test("a failed run whose agy still runs keeps the agy pid and the run folder in both records", async () => {
  const workspace = makeTempDir();
  const runDir = resolveRunDir("task-alive");

  await assert.rejects(
    runTrackedJob({ id: "task-alive", workspaceRoot: workspace, runDir }, async () => {
      guardAgyStart(workspace, "task-alive")(() => 4242);
      throw Object.assign(new Error("agy could not be stopped"), { agyStillRunning: true });
    }),
    /could not be stopped/
  );

  for (const record of savedRecords(workspace, "task-alive")) {
    assert.deepEqual(agyFields(record), ["failed", 4242, runDir]);
  }
  assert.equal(hasPendingStop(findJob(workspace, "task-alive")), true);
});

test("guardAgyStart starts agy once for a running job and saves its pid in both records", async () => {
  const workspace = makeTempDir();
  let starts = 0;

  await runTrackedJob({ id: "task-guard", workspaceRoot: workspace }, async () => {
    guardAgyStart(workspace, "task-guard")(() => {
      starts += 1;
      return 4242;
    });
    assert.equal(starts, 1);
    assert.deepEqual(savedRecords(workspace, "task-guard").map((record) => record.agyPid), [4242, 4242]);
    return execution;
  });
});

test("guardAgyStart never starts agy for a cancelled or removed job, or for a closed Claude session", () => {
  const workspace = makeTempDir();
  const start = () => assert.fail("agy was started");
  upsertJob(workspace, { id: "task-stopped", status: "cancelled" });
  upsertJob(workspace, { id: "task-closed", status: "running", sessionId: "closed" });
  updateState(workspace, (state) => {
    state.closedSessions = [{ id: "closed", closedAt: new Date().toISOString() }];
  });

  guardAgyStart(workspace, "task-stopped")(start);
  guardAgyStart(workspace, "task-removed")(start);
  assert.throws(() => guardAgyStart(workspace, "task-closed")(start), /Claude session closed has ended/);

  assert.equal(findJob(workspace, "task-stopped").agyPid, undefined);
  assert.equal(findJob(workspace, "task-closed").agyPid, undefined);
});

test("the API key is in no record when the runner starts, and in none after a completed run", async (t) => {
  useKey(t);
  const workspace = makeTempDir();
  const job = { id: "task-key", workspaceRoot: workspace, title: `Task ${KEY}`, request: { prompt: `use ${KEY}` } };

  const result = await runTrackedJob(job, async () => {
    for (const text of Object.values(readRecords(workspace, "task-key"))) {
      assert.ok(!text.includes(KEY) && text.includes(`use ${MARK}`), text);
    }
    return {
      exitStatus: 0,
      threadId: `thread ${KEY}`,
      turnId: `turn ${KEY}`,
      summary: `summary ${KEY}`,
      payload: { list: [{ [`name ${KEY}`]: `value ${KEY}` }] },
      rendered: `answer ${KEY}\n`
    };
  }, { logFile: createJobLogFile(workspace, "task-key", `Task ${KEY}`) });

  const { jobFile, stateFile } = readRecords(workspace, "task-key");
  const log = fs.readFileSync(resolveJobLogFile(workspace, "task-key"), "utf8");
  for (const text of [jobFile, stateFile, log, JSON.stringify(result)]) {
    assert.ok(!text.includes(KEY), text);
  }
  for (const part of ["thread", "turn", "name", "value", "answer"]) {
    assert.ok(jobFile.includes(`${part} ${MARK}`), part);
  }
  assert.ok(stateFile.includes(`summary ${MARK}`));
  assert.ok(log.includes(`answer ${MARK}`));
  assert.equal(result.rendered, `answer ${MARK}\n`);
});

test("the API key in a runner's error reaches neither record nor the caller", async (t) => {
  useKey(t);
  const workspace = makeTempDir();

  await assert.rejects(
    runTrackedJob({ id: "task-key-error", workspaceRoot: workspace }, async () => {
      throw Object.assign(new Error(`agy refused ${KEY}`), { agyStillRunning: true, agyPid: 4242 });
    }),
    (error) => {
      assert.deepEqual([error.message, error.agyStillRunning, error.agyPid], [`agy refused ${MARK}`, true, 4242]);
      return !error.stack.includes(KEY);
    }
  );

  for (const text of Object.values(readRecords(workspace, "task-key-error"))) {
    assert.ok(!text.includes(KEY) && text.includes(`agy refused ${MARK}`), text);
  }
});

test("the API key in a progress event reaches neither stderr, the log nor the records", async (t) => {
  useKey(t);
  const workspace = makeTempDir();
  const logFile = createJobLogFile(workspace, "task-progress", "Task");
  let printed = "";
  t.mock.method(process.stderr, "write", (text) => {
    printed += text;
    return true;
  });

  await runTrackedJob({ id: "task-progress", workspaceRoot: workspace, logFile }, async () => {
    const report = createProgressReporter({ stderr: true, logFile, onEvent: createJobProgressUpdater(workspace, "task-progress") });
    report({ message: `reading ${KEY}`, phase: `phase ${KEY}`, threadId: `thread ${KEY}`, logTitle: `title ${KEY}`, logBody: `body ${KEY}` });
    report(`plain ${KEY}`);
    const texts = [...Object.values(readRecords(workspace, "task-progress")), fs.readFileSync(logFile, "utf8"), printed];
    for (const text of texts) {
      assert.ok(!text.includes(KEY) && text.includes(MARK), text);
    }
    return execution;
  });
});

test("a failed run whose agy still runs keeps the agy pid and the run folder when its job file is damaged", async () => {
  const workspace = makeTempDir();
  const runDir = resolveRunDir("task-damaged");

  await assert.rejects(
    runTrackedJob({ id: "task-damaged", workspaceRoot: workspace, runDir }, async () => {
      guardAgyStart(workspace, "task-damaged")(() => 4242);
      fs.writeFileSync(resolveJobFile(workspace, "task-damaged"), "{");
      throw Object.assign(new Error("agy could not be stopped"), { agyStillRunning: true });
    }),
    /could not be stopped/
  );

  for (const record of savedRecords(workspace, "task-damaged")) {
    assert.deepEqual(agyFields(record), ["failed", 4242, runDir]);
  }
});

test("a failed run saves the agy pid that its error names when the start could not save it", async () => {
  const workspace = makeTempDir();
  const runDir = resolveRunDir("task-unsaved");

  await assert.rejects(
    runTrackedJob({ id: "task-unsaved", workspaceRoot: workspace, runDir }, async () => {
      throw Object.assign(new Error("agy could not be stopped"), { agyStillRunning: true, agyPid: 4242 });
    }),
    /could not be stopped/
  );

  for (const record of savedRecords(workspace, "task-unsaved")) {
    assert.deepEqual(agyFields(record), ["failed", 4242, runDir]);
  }
  assert.equal(hasPendingStop(findJob(workspace, "task-unsaved")), true);
});

for (const [name, skip, makeLink] of [
  ["a hard link", false, ({ target, logFile }) => fs.linkSync(target, logFile)],
  ["a link to a file", skipFileLinks, ({ target, logFile }) => fs.symlinkSync(target, logFile)],
  ["a link to a missing file", skipFileLinks, ({ missing, logFile }) => fs.symlinkSync(missing, logFile)]
]) {
  test(`a job log that is ${name} is refused, and its target is unchanged`, { skip }, () => {
    const workspace = makeTempDir();
    const target = path.join(workspace, "source.txt");
    const missing = path.join(workspace, "missing.txt");
    fs.writeFileSync(target, "text");
    const logFile = createJobLogFile(workspace, "task-link", "Task");
    const mode = fs.statSync(target).mode;
    fs.rmSync(logFile);
    makeLink({ target, missing, logFile });

    assert.throws(() => createJobLogFile(workspace, "task-link", "Task"), /is a link/);
    assert.throws(() => appendLogLine(logFile, "line"), /is a link/);
    assert.throws(() => appendLogBlock(logFile, "title", "body"), /is a link/);

    assert.equal(fs.readFileSync(target, "utf8"), "text");
    assert.equal(fs.statSync(target).mode, mode);
    assert.equal(fs.existsSync(missing), false);
  });
}

for (const damaged of [false, true]) {
  test(`a cancel before a run reports that its agy still runs keeps the status, the agy pid and the run folder${damaged ? ", also with a damaged job file" : ""}`, async () => {
    const workspace = makeTempDir();
    const runDir = resolveRunDir("task-late");

    await assert.rejects(
      runTrackedJob({ id: "task-late", workspaceRoot: workspace, runDir }, async () => {
        const cancelled = { status: "cancelled", phase: "cancelled", pid: null, agyPid: null, runDir: null };
        writeJobFile(workspace, "task-late", { ...readJobFile(resolveJobFile(workspace, "task-late")), ...cancelled });
        upsertJob(workspace, { id: "task-late", ...cancelled });
        if (damaged) {
          fs.writeFileSync(resolveJobFile(workspace, "task-late"), "{");
        }
        throw Object.assign(new Error("agy could not be stopped"), { agyStillRunning: true, agyPid: 4242 });
      }),
      /could not be stopped/
    );

    for (const record of savedRecords(workspace, "task-late")) {
      assert.deepEqual(agyFields(record), ["cancelled", 4242, runDir]);
    }
    assert.equal(hasPendingStop(findJob(workspace, "task-late")), true);
  });
}

test("a job log that cannot be checked is refused, and it stays unchanged", (t) => {
  const workspace = makeTempDir();
  const logFile = createJobLogFile(workspace, "task-unchecked", "Task");
  const before = [fs.readFileSync(logFile, "utf8"), fs.statSync(logFile).mode];
  const lstatSync = fs.lstatSync;
  t.mock.method(fs, "lstatSync", (file, ...rest) => {
    if (file === logFile) {
      throw Object.assign(new Error("EACCES: permission denied"), { code: "EACCES" });
    }
    return lstatSync(file, ...rest);
  });

  assert.throws(() => createJobLogFile(workspace, "task-unchecked", "Task"), { code: "EACCES" });
  assert.throws(() => appendLogLine(logFile, "line"), { code: "EACCES" });

  assert.deepEqual([fs.readFileSync(logFile, "utf8"), fs.statSync(logFile).mode], before);
});

test("the API key in a runner that rejects with a string does not reach the caller", async (t) => {
  useKey(t);

  await assert.rejects(
    runTrackedJob({ id: "task-key-string", workspaceRoot: makeTempDir() }, () => Promise.reject(`agy refused ${KEY}`)),
    (error) => error === `agy refused ${MARK}`
  );
});

test("a progress line that cannot be logged does not stop the run, and the first error is shown once", (t) => {
  const logFile = path.join(makeTempDir(), "missing", "job.log");
  const events = [];
  const shown = [];
  t.mock.method(process.stderr, "write", (text) => shown.push(text));
  const report = createProgressReporter({ stderr: true, logFile, onEvent: (event) => events.push(event.message) });

  report("first");
  report({ message: "second", logTitle: "Output", logBody: "text" });
  t.mock.restoreAll();

  assert.deepEqual(events, ["first", "second"]);
  assert.equal(shown.filter((text) => text.startsWith("[antigravity] The job log is not complete: ")).length, 1);
  assert.equal(shown.length, 3);
});

test("a surviving agy pid is saved for cancel also when the job file cannot be replaced", async () => {
  const workspace = makeTempDir();
  const runDir = resolveRunDir("task-blocked");

  await assert.rejects(
    runTrackedJob({ id: "task-blocked", workspaceRoot: workspace, runDir }, async () => {
      const jobFile = resolveJobFile(workspace, "task-blocked");
      fs.rmSync(jobFile);
      fs.mkdirSync(path.join(jobFile, "blocker"), { recursive: true });
      throw Object.assign(new Error("agy could not be stopped"), { agyStillRunning: true, agyPid: 4242 });
    }),
    /could not be stopped/
  );

  const job = findJob(workspace, "task-blocked");
  assert.deepEqual([job.status, job.pid, job.agyPid, job.runDir], ["failed", null, 4242, runDir]);
  assert.equal(job.errorMessage, "agy could not be stopped");
  assert.equal(hasPendingStop(job), true);
});

for (const [name, runner, status] of [
  ["finished", async () => execution, "completed"],
  ["failed", async () => Promise.reject(new Error("agy failed")), "failed"]
]) {
  test(`a ${name} run whose job file cannot be replaced is not left running, and the log says so`, async () => {
    const workspace = makeTempDir();
    const logFile = createJobLogFile(workspace, "task-ended", "Task");
    const run = runTrackedJob(
      { id: "task-ended", workspaceRoot: workspace, runDir: resolveRunDir("task-ended") },
      async () => {
        guardAgyStart(workspace, "task-ended")(() => 4242);
        const jobFile = resolveJobFile(workspace, "task-ended");
        fs.rmSync(jobFile);
        fs.mkdirSync(path.join(jobFile, "blocker"), { recursive: true });
        return runner();
      },
      { logFile }
    );

    await (status === "completed" ? run : assert.rejects(run, /agy failed/));

    const job = findJob(workspace, "task-ended");
    assert.deepEqual([job.status, job.pid, job.agyPid, job.runDir], [status, null, null, null]);
    assert.match(fs.readFileSync(logFile, "utf8"), /Could not save the (final|failed) job status/);
    const shown = renderStoredJobResult(job, null);
    if (status === "failed") {
      assert.match(shown, /\n\nagy failed\n/);
    } else {
      assert.ok(shown.includes(`The final output is in the job log: ${logFile}`), shown);
      assert.match(fs.readFileSync(logFile, "utf8"), /Final output\ndone/);
    }
  });
}

test("a finished run whose job file and log cannot be written names no log for its output", async (t) => {
  const workspace = makeTempDir();
  const logFile = createJobLogFile(workspace, "task-lost", "Task");

  const result = await runTrackedJob(
    { id: "task-lost", workspaceRoot: workspace },
    async () => {
      const jobFile = resolveJobFile(workspace, "task-lost");
      fs.rmSync(jobFile);
      fs.mkdirSync(path.join(jobFile, "blocker"), { recursive: true });
      const writeFileSync = fs.writeFileSync;
      t.mock.method(fs, "writeFileSync", (file, ...rest) => {
        if (file === logFile) {
          throw Object.assign(new Error("disk full"), { code: "ENOSPC" });
        }
        return writeFileSync(file, ...rest);
      });
      return execution;
    },
    { logFile }
  );
  t.mock.restoreAll();

  assert.equal(result, execution);
  const job = findJob(workspace, "task-lost");
  assert.equal(job.status, "completed");
  assert.match(job.errorMessage, /^The result could not be saved: /);
  assert.doesNotMatch(job.errorMessage, /job log/);
  assert.doesNotMatch(fs.readFileSync(logFile, "utf8"), /Final output/);
});
