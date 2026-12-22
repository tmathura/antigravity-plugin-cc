// Changed from upstream codex-plugin-cc (Apache-2.0), through copilot-plugin-cc: not in upstream;
// renamed for the antigravity plugin.
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import assert from "node:assert/strict";

import { makeTempDir } from "./helpers.mjs";
import {
  buildSingleJobSnapshot,
  buildStatusSnapshot,
  readJobProgressPreview,
  resolveCancelableJob,
  resolveResultJob
} from "../plugins/antigravity/scripts/lib/job-control.mjs";
import { updateState } from "../plugins/antigravity/scripts/lib/state.mjs";

process.env.CLAUDE_PLUGIN_DATA = makeTempDir();
delete process.env.ANTIGRAVITY_COMPANION_SESSION_ID;

function workspaceWithJobs(jobs) {
  const workspace = makeTempDir();
  updateState(workspace, (state) => {
    state.jobs = jobs.map((job, index) => ({
      updatedAt: new Date(Date.UTC(2026, 0, 1, 0, index)).toISOString(),
      ...job
    }));
  });
  return workspace;
}

test("job lookup finds a job by exact id and by unique prefix", () => {
  const workspace = workspaceWithJobs([
    { id: "task-abc", status: "completed" },
    { id: "task-abcdef", status: "completed" },
    { id: "review-xyz", status: "completed" }
  ]);

  assert.equal(buildSingleJobSnapshot(workspace, "task-abc").job.id, "task-abc");
  assert.equal(buildSingleJobSnapshot(workspace, "review-x").job.id, "review-xyz");
  assert.equal(resolveResultJob(workspace, "review").job.id, "review-xyz");
});

test("job lookup rejects an ambiguous prefix and an unknown reference", () => {
  const workspace = workspaceWithJobs([
    { id: "task-abc1", status: "completed" },
    { id: "task-abc2", status: "completed" }
  ]);

  assert.throws(() => buildSingleJobSnapshot(workspace, "task-abc"), /Job reference "task-abc" is ambiguous\. Use a longer job id\./);
  assert.throws(() => buildSingleJobSnapshot(workspace, "nope"), /No job found for "nope"\. Run \/antigravity:status/);
});

test("result refuses a job that is still running", () => {
  const workspace = workspaceWithJobs([{ id: "task-live", status: "running" }]);

  assert.throws(
    () => resolveResultJob(workspace),
    /Job task-live is still running\. Check \/antigravity:status and try again once it finishes\./
  );
});

test("result with the exact id of a running job says it is still running, not another job's result", () => {
  const workspace = workspaceWithJobs([
    { id: "task-abc", status: "running" },
    { id: "task-abcdef", status: "completed" },
    { id: "task-queued", status: "queued" }
  ]);

  assert.throws(() => resolveResultJob(workspace, "task-abc"), /Job task-abc is still running\. Check \/antigravity:status/);
  assert.throws(() => resolveResultJob(workspace, "task-queued"), /Job task-queued is still queued\./);
  assert.equal(resolveResultJob(workspace, "task-abcd").job.id, "task-abcdef");
  assert.throws(() => resolveResultJob(workspace, "task-ab"), /Job reference "task-ab" is ambiguous\./);
});

test("result with the exact id of a finished job wins over a longer id that shares its prefix", () => {
  const workspace = workspaceWithJobs([
    { id: "task-abc", status: "failed" },
    { id: "task-abcdef", status: "completed" }
  ]);

  assert.equal(resolveResultJob(workspace, "task-abc").job.id, "task-abc");
  assert.throws(() => resolveResultJob(workspace, "task-ab"), /Job reference "task-ab" is ambiguous\./);
  assert.throws(() => resolveResultJob(workspace, "task-zzz"), /No job found for "task-zzz"\. Run \/antigravity:status/);
});

test("result without a reference picks the newest finished job, not a newer running one", () => {
  const finished = workspaceWithJobs([
    { id: "task-old", status: "completed" },
    { id: "task-new", status: "cancelled" },
    { id: "task-live", status: "running" }
  ]);

  assert.equal(resolveResultJob(finished).job.id, "task-new");
});

test("result reports when no job has finished", () => {
  const workspace = workspaceWithJobs([]);

  assert.throws(() => resolveResultJob(workspace), /No finished Antigravity jobs found for this repository yet\./);
});

test("cancel picks the only active job and refuses when there are none or several", () => {
  const single = workspaceWithJobs([
    { id: "task-done", status: "completed" },
    { id: "task-live", status: "running" }
  ]);
  const several = workspaceWithJobs([
    { id: "task-one", status: "running" },
    { id: "task-two", status: "queued" }
  ]);
  const none = workspaceWithJobs([{ id: "task-done", status: "completed" }]);

  assert.equal(resolveCancelableJob(single).job.id, "task-live");
  assert.throws(() => resolveCancelableJob(several), /Multiple Antigravity jobs are active\. Pass a job id to \/antigravity:cancel\./);
  assert.throws(() => resolveCancelableJob(none), /No active Antigravity jobs to cancel\./);
  assert.throws(() => resolveCancelableJob(none, "task-done"), /Job task-done is already completed, so there is nothing to cancel\./);
  assert.throws(() => resolveCancelableJob(none, "task-gone"), /No job found for "task-gone"\. Run \/antigravity:status/);
});

test("cancel with the exact id of a finished job refuses it instead of a running job with that prefix", () => {
  const workspace = workspaceWithJobs([
    { id: "task-abc", status: "completed" },
    { id: "task-abcdef", status: "running" }
  ]);

  assert.throws(() => resolveCancelableJob(workspace, "task-abc"), /Job task-abc is already completed/);
  assert.equal(resolveCancelableJob(workspace, "task-abcd").job.id, "task-abcdef");
});

test("status reports direct startup and filters jobs by the Claude session", () => {
  const workspace = workspaceWithJobs([
    { id: "task-mine", status: "running", sessionId: "session-a" },
    { id: "task-other", status: "running", sessionId: "session-b" }
  ]);

  const snapshot = buildStatusSnapshot(workspace, { env: { ANTIGRAVITY_COMPANION_SESSION_ID: "session-a" } });

  assert.equal(snapshot.sessionRuntime.label, "direct startup");
  assert.deepEqual(snapshot.running.map((job) => job.id), ["task-mine"]);
});

test("a job log that cannot be read hides only its own progress in the status", () => {
  const folder = makeTempDir();
  const workspace = workspaceWithJobs([
    { id: "task-bad", status: "running", logFile: folder },
    { id: "task-good", status: "running" }
  ]);

  const { running } = buildStatusSnapshot(workspace);

  assert.deepEqual(running.map((job) => job.id).sort(), ["task-bad", "task-good"]);
  assert.deepEqual(running.find((job) => job.id === "task-bad").progressPreview, []);
});

test("the progress preview gives the last lines, and none for a limit of zero", () => {
  const logFile = path.join(makeTempDir(), "job.log");
  fs.writeFileSync(logFile, "[2026-01-01T00:00:00.000Z] one\n[2026-01-01T00:00:01.000Z] two\n");

  assert.deepEqual(readJobProgressPreview(logFile, 1), ["two"]);
  assert.deepEqual(readJobProgressPreview(logFile, 5), ["one", "two"]);
  assert.deepEqual(readJobProgressPreview(logFile, 0), []);
});
