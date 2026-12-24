// Changed from upstream codex-plugin-cc (Apache-2.0), through copilot-plugin-cc: renamed for the
// antigravity plugin; a job shows its conversation id and no resume command.
import test from "node:test";
import assert from "node:assert/strict";

import { renderCancelReport, renderJobStatusReport, renderReviewResult, renderSetupReport, renderStatusReport, renderStoredJobResult } from "../plugins/antigravity/scripts/lib/render.mjs";

// Splits a Markdown table row as CommonMark reads it: a backslash escapes the next character, so only
// a pipe that is not escaped ends a cell.
function tableCells(row) {
  const cells = [];
  let cell = "";
  for (let index = 0; index < row.length; index += 1) {
    if (row[index] === "\\") {
      cell += row.slice(index, index + 2);
      index += 1;
    } else if (row[index] === "|") {
      cells.push(cell.trim());
      cell = "";
    } else {
      cell += row[index];
    }
  }
  cells.push(cell.trim());
  return cells.slice(1, -1);
}

test("renderReviewResult degrades gracefully when JSON is missing required review fields", () => {
  const output = renderReviewResult(
    {
      parsed: {
        verdict: "approve",
        summary: "Looks fine."
      },
      rawOutput: JSON.stringify({
        verdict: "approve",
        summary: "Looks fine."
      }),
      parseError: null
    },
    {
      reviewLabel: "Adversarial Review",
      targetLabel: "working tree diff"
    }
  );

  assert.match(output, /Antigravity returned JSON with an unexpected review shape\./);
  assert.match(output, /Missing array `findings`\./);
  assert.match(output, /Raw final message:/);
});

test("renderStoredJobResult prefers rendered output for structured review jobs", () => {
  const output = renderStoredJobResult(
    {
      id: "review-123",
      status: "completed",
      title: "Antigravity Adversarial Review",
      jobClass: "review",
      threadId: "thr_123"
    },
    {
      threadId: "thr_123",
      rendered: "# Antigravity Adversarial Review\n\nTarget: working tree diff\nVerdict: needs-attention\n",
      result: {
        result: {
          verdict: "needs-attention",
          summary: "One issue.",
          findings: [],
          next_steps: []
        },
        rawOutput:
          '{"verdict":"needs-attention","summary":"One issue.","findings":[],"next_steps":[]}'
      }
    }
  );

  assert.match(output, /^# Antigravity Adversarial Review/);
  assert.doesNotMatch(output, /^\{/);
  assert.match(output, /Antigravity conversation ID: thr_123/);
  assert.doesNotMatch(output, /Resume in Antigravity/);
});

test("renderStoredJobResult shows the conversation id and no resume command for a write and a read-only task", () => {
  const job = { id: "task-1", status: "completed", jobClass: "task", threadId: "sess-1" };
  const storedJob = { threadId: "sess-1", result: { rawOutput: "Done." } };

  const writeOutput = renderStoredJobResult({ ...job, write: true }, { ...storedJob, write: true });
  const readOnlyOutput = renderStoredJobResult(job, storedJob);

  assert.equal(writeOutput, "Done.\n\nAntigravity conversation ID: sess-1\n");
  assert.equal(readOnlyOutput, "Done.\n\nAntigravity conversation ID: sess-1\n");
});

test("renderStoredJobResult reads the native review text from the antigravity payload", () => {
  const output = renderStoredJobResult(
    { id: "review-1", status: "completed", jobClass: "review" },
    { result: { antigravity: { stdout: "No issues found." } } }
  );

  assert.equal(output, "No issues found.\n");
});

test("renderStatusReport keeps each value with a backslash or a pipe in its own status table cell", () => {
  const output = renderStatusReport({
    sessionRuntime: { label: "direct" },
    config: { stopReviewGate: false },
    running: [
      {
        id: "task-1",
        kindLabel: " rescue\r\nrun ",
        status: "running",
        phase: "x\\",
        elapsed: "`C:\\a` `x\\|y`",
        threadId: "c\\\\|d",
        summary: "a\\|b"
      }
    ],
    latestFinished: null,
    recent: [],
    needsReview: false
  });
  const lines = output.split("\n");
  const header = lines.find((line) => line.startsWith("| Job |"));
  const row = lines.find((line) => line.startsWith("| task-1 |"));

  assert.equal(tableCells(header).length, 8);
  assert.deepEqual(tableCells(row).slice(0, 7), [
    "task-1",
    "rescue run",
    "running",
    "x\\",
    "`C:\\a` `x\\\\\\|y`",
    "c\\\\\\\\\\|d",
    "a\\\\\\|b"
  ]);
  assert.equal(tableCells(row).length, 8);
});

test("renderCancelReport says when a failed job keeps its outcome", () => {
  assert.match(renderCancelReport({ id: "task-1", status: "cancelled" }), /\nCancelled task-1\.\n/);
  assert.match(renderCancelReport({ id: "task-2", status: "failed" }), /\nStopped the remaining processes of task-2, which stays failed\.\n/);
});

test("renderCancelReport names each pid that now belongs to another program", () => {
  const note = (pid) => `PID ${pid} now belongs to another program, so it was not stopped.`;
  const report = renderCancelReport({ id: "task-1", status: "cancelled", errorMessage: `Cancelled by user. ${note(12)} ${note(34)}` });
  assert.ok(report.includes(`\n- ${note(12)}\n- ${note(34)}\n`), report);
  assert.doesNotMatch(renderCancelReport({ id: "task-1", status: "cancelled", errorMessage: "Cancelled by user." }), /by user/);
});

test("renderJobStatusReport uses antigravity hints and shows no resume command", () => {
  const output = renderJobStatusReport({
    id: "task-2",
    status: "running",
    kindLabel: "rescue",
    jobClass: "task",
    threadId: "sess-2"
  });

  assert.match(output, /^# Antigravity Job Status/);
  assert.match(output, /Antigravity conversation ID: sess-2/);
  assert.match(output, /Cancel: \/antigravity:cancel task-2/);
  assert.doesNotMatch(output, /Resume in Antigravity/);
});

test("renderSetupReport shows the agy check and no npm line", () => {
  const output = renderSetupReport({
    ready: false,
    node: { detail: "v22.0.0" },
    agy: { detail: "not found" },
    auth: { detail: "not checked" },
    sessionRuntime: { label: "direct startup" },
    reviewGateEnabled: false,
    actionsTaken: [],
    nextSteps: ["Install agy."]
  });

  assert.match(output, /^# Antigravity Setup\n/);
  assert.match(output, /\n- agy: not found\n/);
  assert.doesNotMatch(output, /npm/);
  assert.match(output, /Next steps:\n- Install agy\.\n$/);
});

test("the status table names the conversation id, and no job shows a resume command", () => {
  const job = { id: "task-1", kindLabel: "rescue", status: "running", jobClass: "task", write: true, threadId: "conv-1" };
  const output = renderStatusReport({
    sessionRuntime: { label: "direct startup" },
    config: { stopReviewGate: false },
    running: [job],
    latestFinished: { ...job, id: "task-2", status: "completed" },
    recent: [{ ...job, id: "task-3", status: "failed", write: false }],
    needsReview: false
  });

  assert.match(output, /\| Antigravity Conversation ID \|/);
  assert.equal(output.split("  Antigravity conversation ID: conv-1\n").length, 4);
  assert.doesNotMatch(output, /resume/i);
});
