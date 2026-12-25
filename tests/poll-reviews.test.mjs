import path from "node:path";
import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

import { parseArgs, pollReviews, readGhPages } from "../.claude/skills/workflow-common/poll-reviews.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SCRIPT = path.join(ROOT, ".claude", "skills", "workflow-common", "poll-reviews.mjs");
const SHA = "a".repeat(40);

// The checks run before any gh call; the timeout stops a regression from polling GitHub in CI.
function poll(args) {
  return spawnSync(process.execPath, [SCRIPT, ...args], { encoding: "utf8", timeout: 10_000, windowsHide: true });
}

for (const [name, args] of [
  ["no arguments", []],
  ["a short sha", ["abc1234", "56"]],
  ["a pr of 0", [SHA, "0"]],
  ["a pr with a leading zero", [SHA, "056"]],
  ["a non-numeric tries", [SHA, "56", "many"]],
  ["a negative interval", [SHA, "56", "60", "-1"]],
  ["--no-copilot before the sha", ["--no-copilot", SHA, "56"]],
  ["--no-copilot before the pr", [SHA, "--no-copilot", "56"]],
  ["--no-coderabbit before the sha", ["--no-coderabbit", SHA, "56"]],
  ["--no-coderabbit before the pr", [SHA, "--no-coderabbit", "56"]],
  ["--no-copilot with --no-coderabbit", [SHA, "56", "--no-copilot", "--no-coderabbit"]],
  ["an unknown flag", [SHA, "56", "60", "30", "--wait"]],
  ["an extra argument", [SHA, "56", "60", "30", "9"]]
]) {
  test(`poll-reviews rejects ${name} before calling gh`, () => {
    const result = poll(args);
    assert.equal(result.status, 2, result.stderr);
    assert.match(result.stderr, /usage: node poll-reviews\.mjs <40-character head sha>/);
  });
}

test("poll-reviews takes --no-copilot after the pr, also between tries and interval, and twice", () => {
  const expected = { sha: SHA, pr: "56", tries: 3, intervalMs: 5000, skipCopilot: true };
  assert.deepEqual(parseArgs([SHA, "56", "3", "5", "--no-copilot"]), expected);
  assert.deepEqual(parseArgs([SHA, "56", "3", "--no-copilot", "5"]), expected);
  assert.deepEqual(parseArgs([SHA, "56", "--no-copilot", "3", "--no-copilot", "5"]), expected);
  assert.deepEqual(parseArgs([SHA, "56"]), { sha: SHA, pr: "56", tries: 60, intervalMs: 30_000, skipCopilot: false });
});

test("poll-reviews takes --no-coderabbit in any place after the pr, and twice", () => {
  const expected = { sha: SHA, pr: "56", tries: 3, intervalMs: 5000, skipCopilot: false, skipCodeRabbit: true };
  assert.deepEqual(parseArgs([SHA, "56", "--no-coderabbit", "3", "5"]), expected);
  assert.deepEqual(parseArgs([SHA, "56", "3", "--no-coderabbit", "5"]), expected);
  assert.deepEqual(parseArgs([SHA, "56", "3", "5", "--no-coderabbit"]), expected);
  assert.deepEqual(parseArgs([SHA, "56", "--no-coderabbit", "3", "--no-coderabbit", "5"]), expected);
});

// GitHub times of one push; the local clock starts the poll a minute later.
const PUSH = Date.parse("2026-10-26T18:00:00Z");
const START = PUSH + 60_000;
const at = (ms) => new Date(ms).toISOString();
const suite = (ms) => ({ app: { slug: "coderabbitai" }, created_at: at(ms) });
const request = (ms, login = "Copilot") => ({
  event: "review_requested",
  created_at: at(ms),
  requested_reviewer: { login, type: "Bot" }
});
const started = (ms) => ({ event: "copilot_work_started", created_at: at(ms) });
const copilotReview = (sha = SHA) => ({ user: { login: "copilot-pull-request-reviewer[bot]" }, commit_id: sha });
const rabbitStatus = (description) => ({ creator: { login: "coderabbitai[bot]" }, state: "success", description });
const RABBIT_DONE = [rabbitStatus("Review completed")];
// The fields of CodeRabbit's check run that the poll reads, with the text of a real clean review.
const CLEAN = "Result: Success - Review completed";
const rabbitRun = (overrides = {}) => ({
  app: { slug: "coderabbitai" },
  name: "CodeRabbit",
  status: "completed",
  conclusion: "success",
  output: { title: "Finished", summary: CLEAN },
  ...overrides
});

// A fake `gh api --paginate --slurp`: each value is the items of one page, or a function of the
// local clock, or an Error to throw. Check suites and check runs come wrapped, as GitHub sends them.
function fakeGh(data, clock) {
  const calls = [];
  const ghPages = (apiPath) => {
    calls.push(apiPath);
    const key = ["reviews", "comments", "statuses", "timeline", "check-suites", "check-runs"].find((name) =>
      apiPath.endsWith(`/${name}`)
    );
    let value = data[key] ?? [];
    if (typeof value === "function") {
      value = value(clock.now);
    }
    if (value instanceof Error) {
      throw value;
    }
    if (key === "check-suites") {
      return [{ total_count: value.length, check_suites: value }];
    }
    return key === "check-runs" ? [{ total_count: value.length, check_runs: value }] : [value];
  };
  return { ghPages, calls };
}

// readMs: how far each read moves the clock.
async function run(
  data,
  {
    start = START,
    tries = 60,
    intervalMs = 30_000,
    skipCopilot = false,
    skipCodeRabbit = false,
    requestedAt,
    readMs = 0,
    ghPages
  } = {}
) {
  const clock = { now: start };
  const fake = fakeGh(data, clock);
  const result = await pollReviews({
    sha: SHA,
    pr: "56",
    tries,
    intervalMs,
    skipCopilot,
    skipCodeRabbit,
    requestedAt,
    ghPages: (apiPath) => {
      clock.now += readMs;
      return (ghPages ?? fake.ghPages)(apiPath);
    },
    now: () => clock.now,
    sleep: async (ms) => {
      clock.now += ms;
    }
  });
  return { ...result, calls: fake.calls, waited: clock.now - start };
}

test("a Copilot request with no start is reported as dropped 2 minutes after the poll started", async () => {
  const result = await run({ statuses: RABBIT_DONE, timeline: [request(PUSH + 5000)], "check-suites": [suite(PUSH)] });
  assert.equal(result.code, 4);
  assert.equal(result.waited, 120_000);
  assert.equal(
    result.message,
    `copilot dropped the request made at ${at(PUSH + 5000)}: no copilot_work_started since then`
  );
});

test("a dropped request ends the poll while CodeRabbit is still pending", async () => {
  const result = await run({ timeline: [request(PUSH + 5000)], "check-suites": [suite(PUSH)] });
  assert.equal(result.code, 4);
});

test("a Copilot start, then a review on the head, ends the wait", async () => {
  const result = await run({
    reviews: (now) => (now >= START + 300_000 ? [copilotReview()] : []),
    statuses: RABBIT_DONE,
    timeline: [request(PUSH + 5000), started(PUSH + 35_000)],
    "check-suites": [suite(PUSH)]
  });
  assert.equal(result.code, 0, result.message);
  assert.equal(result.waited, 300_000);
});

test("a Copilot start with no review waits until the poll times out", async () => {
  const result = await run(
    { statuses: RABBIT_DONE, timeline: [request(PUSH + 5000), started(PUSH + 35_000)], "check-suites": [suite(PUSH)] },
    { tries: 10 }
  );
  assert.equal(result.code, 1);
  assert.equal(result.message, "timed out; still pending: copilot");
});

test("a dropped push leaves only an earlier push's request and start, so it is reported", async () => {
  const result = await run({
    statuses: RABBIT_DONE,
    timeline: [request(PUSH - 120_000), started(PUSH - 90_000)],
    "check-suites": [suite(PUSH)]
  });
  assert.equal(result.code, 4);
  assert.match(result.message, new RegExp(at(PUSH)));
});

test("a start before the request time does not count", async () => {
  const result = await run({
    statuses: RABBIT_DONE,
    timeline: [started(PUSH + 1000), request(PUSH + 5000)],
    "check-suites": [suite(PUSH)]
  });
  assert.equal(result.code, 4);
});

test("a request newer than the check suite wins over a start between the two", async () => {
  const result = await run({
    statuses: RABBIT_DONE,
    timeline: [started(PUSH + 20_000), request(PUSH + 30_000)],
    "check-suites": [suite(PUSH)]
  });
  assert.equal(result.code, 4);
});

test("a review on the head wins with no start event", async () => {
  const result = await run({ reviews: [copilotReview()], statuses: RABBIT_DONE, timeline: new Error("not read") });
  assert.equal(result.code, 0);
  assert.equal(result.waited, 0);
});

test("a review that arrives in the check where the drop would be reported wins", async () => {
  const result = await run({
    reviews: (now) => (now >= START + 120_000 ? [copilotReview()] : []),
    statuses: RABBIT_DONE,
    timeline: [request(PUSH + 5000)],
    "check-suites": [suite(PUSH)]
  });
  assert.equal(result.code, 0);
});

test("a Copilot review of an older commit is not a review of the head", async () => {
  const result = await run(
    {
      reviews: [copilotReview("b".repeat(40))],
      statuses: RABBIT_DONE,
      timeline: [request(PUSH + 5000), started(PUSH + 35_000)],
      "check-suites": [suite(PUSH)]
    },
    { tries: 2 }
  );
  assert.equal(result.code, 1);
  assert.equal(result.message, "timed out; still pending: copilot");
});

test("the drop is reported at 2 minutes after the poll start, not 1 ms before", async () => {
  const data = { statuses: RABBIT_DONE, timeline: [request(PUSH + 5000)], "check-suites": [suite(PUSH)] };
  assert.equal((await run(data, { tries: 2, intervalMs: 119_999 })).code, 1);
  assert.equal((await run(data, { tries: 2, intervalMs: 120_000 })).code, 4);
});

test("the window runs on the local clock, also when it is far ahead of GitHub's", async () => {
  const result = await run(
    { statuses: RABBIT_DONE, timeline: [request(PUSH + 5000)], "check-suites": [suite(PUSH)] },
    { start: PUSH + 600_000 }
  );
  assert.equal(result.code, 4);
  assert.equal(result.waited, 120_000);
});

test("a second poll for the same head reports a drop 2 minutes after its own start", async () => {
  const data = { statuses: RABBIT_DONE, timeline: [request(PUSH + 5000)], "check-suites": [suite(PUSH)] };
  assert.equal((await run(data)).code, 4);
  const second = await run(data, { start: START + 300_000 });
  assert.equal(second.code, 4);
  assert.equal(second.waited, 120_000);
});

test("tries that run out before the window end in a timeout, not a drop", async () => {
  const result = await run(
    { statuses: RABBIT_DONE, timeline: [request(PUSH + 5000)], "check-suites": [suite(PUSH)] },
    { tries: 3 }
  );
  assert.equal(result.code, 1);
});

test("with no request event and no check suite, any start counts and no start is a drop", async () => {
  const none = await run({ statuses: RABBIT_DONE });
  assert.equal(none.code, 4);
  assert.match(none.message, /made at an unknown time/);
  const any = await run({ statuses: RABBIT_DONE, timeline: [started(PUSH - 600_000)] }, { tries: 10 });
  assert.equal(any.code, 1);
});

test("a request for another reviewer is ignored", async () => {
  const result = await run(
    {
      statuses: RABBIT_DONE,
      timeline: [started(PUSH + 35_000), request(PUSH + 60_000, "someone")],
      "check-suites": [suite(PUSH)]
    },
    { tries: 10 }
  );
  assert.equal(result.code, 1);
});

test("a team request and an event with no time do not break the poll", async () => {
  const result = await run(
    {
      statuses: RABBIT_DONE,
      timeline: [
        { event: "review_requested", requested_team: { slug: "core" } },
        { event: "copilot_work_started" },
        request(PUSH + 5000),
        started(PUSH + 35_000)
      ],
      "check-suites": [suite(PUSH)]
    },
    { tries: 10 }
  );
  assert.equal(result.code, 1);
});

test("a re-trigger that Copilot takes counts as started", async () => {
  const result = await run(
    {
      reviews: (now) => (now >= PUSH + 400_000 ? [copilotReview()] : []),
      statuses: RABBIT_DONE,
      timeline: [request(PUSH + 200_000), started(PUSH + 230_000)],
      "check-suites": [suite(PUSH)]
    },
    { start: PUSH + 210_000 }
  );
  assert.equal(result.code, 0);
});

test("a check suite found on a later check replaces an earlier push's request", async () => {
  const result = await run({
    statuses: RABBIT_DONE,
    timeline: [request(PUSH - 120_000), started(PUSH - 90_000)],
    "check-suites": (now) => (now >= START + 150_000 ? [suite(PUSH)] : [])
  });
  assert.equal(result.code, 4);
  assert.equal(result.waited, 150_000);
});

test("the timeline is not read before the window, nor after a start is seen", async () => {
  const early = await run({ statuses: RABBIT_DONE, timeline: new Error("not read") }, { tries: 4 });
  assert.equal(early.code, 1);
  assert.ok(!early.calls.some((call) => /timeline|check-suites/.test(call)), early.calls.join(" "));
  const seen = await run(
    { statuses: RABBIT_DONE, timeline: [request(PUSH + 5000), started(PUSH + 35_000)], "check-suites": [suite(PUSH)] },
    { tries: 10 }
  );
  assert.equal(seen.code, 1);
  assert.equal(seen.calls.filter((call) => call.endsWith("/timeline")).length, 1);
  assert.equal(seen.calls.filter((call) => call.endsWith("/check-suites")).length, 1);
  const noSuite = await run(
    { statuses: RABBIT_DONE, timeline: [request(PUSH + 5000), started(PUSH + 35_000)] },
    { tries: 10 }
  );
  assert.equal(noSuite.code, 1);
  assert.equal(noSuite.calls.filter((call) => call.endsWith("/timeline")).length, 6);
  assert.equal(noSuite.calls.filter((call) => call.endsWith("/check-suites")).length, 6);
});

test("limit: with no check suite, an earlier push's start counts and the poll times out", async () => {
  const result = await run(
    { statuses: RABBIT_DONE, timeline: [request(PUSH - 120_000), started(PUSH - 90_000)] },
    { tries: 10 }
  );
  assert.equal(result.code, 1);
});

test("limit: a check suite made after Copilot's start gives a false drop", async () => {
  const result = await run({
    statuses: RABBIT_DONE,
    timeline: [request(PUSH + 5000), started(PUSH + 35_000)],
    "check-suites": [suite(PUSH + 60_000)]
  });
  assert.equal(result.code, 4);
});

test("timeline and check suites are read over every page", async () => {
  const clock = { now: START };
  const ghPages = (apiPath) => {
    if (apiPath.endsWith("/statuses")) {
      return [RABBIT_DONE];
    }
    if (apiPath.endsWith("/timeline")) {
      return [[request(PUSH + 5000)], [started(PUSH + 35_000)]];
    }
    if (apiPath.endsWith("/check-suites")) {
      return [
        { total_count: 2, check_suites: [suite(PUSH + 50_000)] },
        { total_count: 2, check_suites: [suite(PUSH)] }
      ];
    }
    return [[]];
  };
  const result = await pollReviews({
    sha: SHA,
    pr: "56",
    tries: 10,
    intervalMs: 30_000,
    ghPages,
    now: () => clock.now,
    sleep: async (ms) => {
      clock.now += ms;
    }
  });
  assert.equal(result.code, 1, result.message);
});

test("a check-suites page with no list or no page at all does not break the poll", async () => {
  const clock = { now: START };
  const ghPages = (apiPath) => {
    if (apiPath.endsWith("/statuses")) {
      return [RABBIT_DONE];
    }
    if (apiPath.endsWith("/timeline")) {
      return [[request(PUSH + 5000), started(PUSH + 35_000)]];
    }
    return apiPath.endsWith("/check-suites") ? [{ total_count: 0 }, null] : [[]];
  };
  const result = await pollReviews({
    sha: SHA,
    pr: "56",
    tries: 10,
    intervalMs: 30_000,
    ghPages,
    now: () => clock.now,
    sleep: async (ms) => {
      clock.now += ms;
    }
  });
  assert.equal(result.code, 1, result.message);
});

test("check runs are read over every page, and a page with no list or no page at all does not break the poll", async () => {
  const clock = { now: START };
  const ghPages = (apiPath) =>
    apiPath.endsWith("/check-runs")
      ? [{ total_count: 0 }, null, { total_count: 2, check_runs: [rabbitRun({ name: "CI" })] }, { total_count: 2, check_runs: [rabbitRun()] }]
      : [[]];
  const result = await pollReviews({
    sha: SHA,
    pr: "56",
    tries: 2,
    intervalMs: 30_000,
    skipCopilot: true,
    ghPages,
    now: () => clock.now,
    sleep: async (ms) => {
      clock.now += ms;
    }
  });
  assert.equal(result.code, 0, result.message);
});

test("a review and comments with no user are skipped", async () => {
  const ghost = (body) => ({ user: null, updated_at: at(START + 1000), body });
  const ghosts = {
    reviews: [{ user: null, commit_id: SHA }],
    comments: [ghost("Currently processing"), ghost("Review finished.")]
  };
  const done = await run({
    ...ghosts,
    reviews: [...ghosts.reviews, copilotReview()],
    statuses: RABBIT_DONE
  });
  assert.equal(done.code, 0, done.message);
  const pending = await run(ghosts, { tries: 2 });
  assert.equal(pending.code, 1);
  assert.equal(pending.message, "timed out; still pending: copilot, coderabbit");
});

test("a clean CodeRabbit review with only a check run ends the wait", async () => {
  const skippedFiles = { title: "Finished", summary: "Result: Success - Review completed. Files skipped from review: 1" };
  const noTitle = { title: null, summary: "Result: Success - Review completed" };
  // A whole summary as CodeRabbit sent it, with its run id and step table.
  const full = {
    title: "Finished",
    summary: [
      "Result: Success - Review completed",
      "Run ID: `d71b15b7-55e9-4532-9639-587a756f303a`",
      "",
      "| Step | Status | Time |",
      "| --- | --- | --- |",
      "| Prepare review scope | Completed | 6s 850ms |",
      "| Prepare repository workspace | Completed | 2ms |",
      "| Run analysis checks | Completed | 1m 31s 433ms |",
      "| Generate review feedback | Completed | 1m 23s 712ms |",
      "| Publish review results | Completed | 2s 196ms |",
      "| Time taken | | 3m 4s 195ms |"
    ].join("\n")
  };
  for (const runOfHead of [rabbitRun(), rabbitRun({ output: skippedFiles }), rabbitRun({ output: noTitle }), rabbitRun({ output: full })]) {
    const alone = await run({ "check-runs": [runOfHead] }, { skipCopilot: true });
    assert.equal(alone.code, 0, alone.message);
    assert.ok(alone.calls.includes(`repos/tmathura/antigravity-plugin-cc/commits/${SHA}/check-runs`), alone.calls.join(" "));
  }
  const withCopilot = await run({ reviews: [copilotReview()], "check-runs": [rabbitRun()] });
  assert.equal(withCopilot.code, 0, withCopilot.message);
  const copilotPending = await run({ "check-runs": [rabbitRun()] }, { tries: 2 });
  assert.equal(copilotPending.message, "timed out; still pending: copilot");
});

for (const [name, runOfHead] of [
  // Each pause or limit text comes with the clean summary start, so NOT_REVIEWED decides.
  ["a paused title", rabbitRun({ output: { title: "Review paused", summary: `${CLEAN}` } })],
  ["a paused summary", rabbitRun({ output: { title: "Finished", summary: `${CLEAN}. Reviews paused` } })],
  ["a null title and a paused summary", rabbitRun({ output: { title: null, summary: `${CLEAN}. Reviews paused` } })],
  ["a rate-limited summary", rabbitRun({ output: { title: "Finished", summary: `${CLEAN}. Review rate limited` } })],
  ["a rate-limit-exceeded summary", rabbitRun({ output: { title: "Finished", summary: `${CLEAN}. Rate limit exceeded` } })],
  ["a limit-reached summary", rabbitRun({ output: { title: "Finished", summary: `${CLEAN}. Review limit reached` } })],
  ["a limit-reached title", rabbitRun({ output: { title: "Review limit reached", summary: CLEAN } })],
  // Only the summary start of a real clean review counts.
  ["a skipped review", rabbitRun({ output: { title: "Review skipped", summary: "Result: Success - Draft pull request" } })],
  ["the clean words only in the title", rabbitRun({ output: { title: CLEAN, summary: "" } })],
  ["the clean words after other text", rabbitRun({ output: { title: "Finished", summary: `Skipped. ${CLEAN}` } })],
  ["other words around 'review completed'", rabbitRun({ output: { title: "Finished", summary: "Result: Success - No review completed" } })],
  ["no output", rabbitRun({ output: undefined })],
  ["a null output", rabbitRun({ output: null })],
  ["a failure", rabbitRun({ conclusion: "failure" })],
  ["a neutral conclusion", rabbitRun({ conclusion: "neutral" })],
  ["a skipped conclusion", rabbitRun({ conclusion: "skipped" })],
  ["no conclusion", rabbitRun({ conclusion: null })],
  ["a run in progress", rabbitRun({ status: "in_progress", conclusion: null })],
  ["a run in progress that says success", rabbitRun({ status: "in_progress" })],
  ["another app", rabbitRun({ app: { slug: "github-actions" } })],
  ["no app", rabbitRun({ app: null })],
  ["another name", rabbitRun({ name: "CodeRabbit lint" })]
]) {
  test(`a CodeRabbit check run with ${name} does not end the wait`, async () => {
    const result = await run({ "check-runs": [runOfHead] }, { skipCopilot: true, tries: 2 });
    assert.equal(result.code, 1, result.message);
  });
}

test("a successful CodeRabbit check run does not end the wait while it is still processing", async () => {
  const processing = { user: { login: "coderabbitai[bot]" }, updated_at: at(START), body: "Currently processing new changes" };
  const result = await run({ comments: [processing], "check-runs": [rabbitRun()] }, { skipCopilot: true, tries: 2 });
  assert.equal(result.code, 1, result.message);
});

test("a CodeRabbit check run that shows on the second try ends the wait then", async () => {
  const result = await run({ "check-runs": (now) => (now > START ? [rabbitRun()] : []) }, { skipCopilot: true });
  assert.equal(result.code, 0, result.message);
  assert.equal(result.waited, 30_000);
  assert.equal(result.calls.filter((call) => call.endsWith("/check-runs")).length, 2);
});

for (const name of ["reviews", "comments", "statuses", "check-runs"]) {
  test(`a failed ${name} read exits 2`, async () => {
    const result = await run({ statuses: RABBIT_DONE, reviews: [copilotReview()], [name]: new Error("HTTP 502") });
    assert.equal(result.code, 2);
    assert.equal(result.message, "gh failed: HTTP 502");
  });
}

test("a failed timeline or check-suites read exits 2", async () => {
  const timeline = await run({ statuses: RABBIT_DONE, timeline: new Error("HTTP 502") });
  assert.equal(timeline.code, 2);
  assert.equal(timeline.message, "gh failed: HTTP 502");
  const suites = await run({ statuses: RABBIT_DONE, "check-suites": new Error("HTTP 403") });
  assert.equal(suites.code, 2);
});

test("finished reviewers skip the timeline and check-suites reads", async () => {
  const result = await run({
    reviews: [copilotReview()],
    statuses: RABBIT_DONE,
    timeline: new Error("not read"),
    "check-suites": new Error("not read")
  });
  assert.equal(result.code, 0);
  assert.ok(!result.calls.some((call) => /timeline|check-suites/.test(call)), result.calls.join(" "));
});

test("--no-copilot waits for CodeRabbit only and reads no timeline", async () => {
  const pending = await run({ timeline: new Error("not read") }, { skipCopilot: true, tries: 2 });
  assert.equal(pending.code, 1);
  assert.equal(pending.message, "timed out; still pending: coderabbit");
  assert.ok(!pending.calls.some((call) => /timeline|check-suites/.test(call)));
  const done = await run({ statuses: RABBIT_DONE }, { skipCopilot: true });
  assert.equal(done.code, 0);
});

// What only CodeRabbit's rule reads; an error shows that a read was made.
const RABBIT_NOT_READ = {
  comments: new Error("not read"),
  statuses: new Error("not read"),
  "check-runs": new Error("not read")
};

test("--no-coderabbit waits for Copilot only and does not read what only CodeRabbit's rule uses", async () => {
  const limited = await run(
    { reviews: [copilotReview()], statuses: [rabbitStatus("Review rate limited")] },
    { skipCodeRabbit: true, tries: 2 }
  );
  assert.equal(limited.code, 0, limited.message);
  const failing = await run({ ...RABBIT_NOT_READ, reviews: [copilotReview()] }, { skipCodeRabbit: true });
  assert.equal(failing.code, 0, failing.message);
  assert.ok(!failing.calls.some((call) => /comments|statuses|check-runs/.test(call)), failing.calls.join(" "));
});

test("--no-coderabbit still reports a dropped Copilot request", async () => {
  const result = await run(
    { ...RABBIT_NOT_READ, timeline: [request(PUSH + 5000)], "check-suites": [suite(PUSH)] },
    { skipCodeRabbit: true }
  );
  assert.equal(result.code, 4, result.message);
});

test("--no-coderabbit does not take a Copilot review of an older head", async () => {
  const result = await run(
    {
      reviews: [copilotReview("b".repeat(40))],
      timeline: [request(PUSH + 5000), started(PUSH + 35_000)],
      "check-suites": [suite(PUSH)]
    },
    { skipCodeRabbit: true, tries: 10 }
  );
  assert.equal(result.code, 1);
  assert.equal(result.message, "timed out; still pending: copilot");
});

for (const description of ["Review rate limited", "Review paused", "Rate limit exceeded", "Review limit reached"]) {
  test(`a CodeRabbit success status "${description}" is not a review of the head`, async () => {
    const result = await run({ statuses: [rabbitStatus(description)] }, { skipCopilot: true, tries: 2 });
    assert.equal(result.code, 1);
  });
}

test("a CodeRabbit success status that mentions skipped files ends the wait", async () => {
  const result = await run(
    { statuses: [rabbitStatus("Review completed. Files skipped from review: 1")] },
    { skipCopilot: true }
  );
  assert.equal(result.code, 0, result.message);
});

test("a CodeRabbit review completed after a rate limit ends the wait, in any order", async () => {
  const result = await run(
    { statuses: [rabbitStatus("Review rate limited"), rabbitStatus("Review completed")] },
    { skipCopilot: true }
  );
  assert.equal(result.code, 0);
});

test("a clean CodeRabbit check run with a rate-limited status ends the wait", async () => {
  const result = await run(
    { statuses: [rabbitStatus("Review rate limited")], "check-runs": [rabbitRun()] },
    { skipCopilot: true }
  );
  assert.equal(result.code, 0, result.message);
});

test("a CodeRabbit rate-limit comment does not end the wait", async () => {
  const result = await run(
    {
      statuses: [rabbitStatus("Review rate limited")],
      comments: [{ user: { login: "coderabbitai[bot]" }, updated_at: at(START + 1000), body: "Review limit reached" }]
    },
    { skipCopilot: true, tries: 2 }
  );
  assert.equal(result.code, 1);
});

test("limit: a CodeRabbit 'Review finished' from before the poll start does not end the wait", async () => {
  const finished = { user: { login: "coderabbitai[bot]" }, updated_at: at(START - 1000), body: "Review finished." };
  const before = await run({ comments: [finished] }, { skipCopilot: true, tries: 2 });
  assert.equal(before.code, 1);
  const after = await run(
    { comments: [{ ...finished, updated_at: at(START + 1000) }] },
    { skipCopilot: true, tries: 2 }
  );
  assert.equal(after.code, 0);
});

const countReads = (result, name) => result.calls.filter((call) => call.endsWith("/" + name)).length;

for (const name of ["reviews", "comments", "statuses", "check-runs", "timeline", "check-suites"]) {
  test(`one failed ${name} read does not end the poll`, async () => {
    const failAt = START + 120_000;
    const data = {
      reviews: (now) => (now >= START + 300_000 ? [copilotReview()] : []),
      statuses: RABBIT_DONE,
      timeline: [request(PUSH + 5000), started(PUSH + 35_000)],
      "check-suites": [suite(PUSH)]
    };
    const good = data[name] ?? [];
    let failures = 0;
    data[name] = (now) => {
      if (now === failAt) {
        failures += 1;
        return new Error("HTTP 502");
      }
      return typeof good === "function" ? good(now) : good;
    };
    const result = await run(data);
    assert.equal(failures, 1);
    assert.equal(result.code, 0, result.message);
    assert.equal(result.waited, 300_000);
  });
}

test("10 minutes of failed checks end the poll with the last error", async () => {
  const result = await run({ reviews: (now) => new Error(`failed at ${now - START}`) });
  assert.equal(result.code, 2);
  assert.equal(result.waited, 600_000);
  assert.equal(result.message, "gh failed: failed at 600000");
});

test("a good check starts the 10 minutes of failures again", async () => {
  const result = await run({ reviews: (now) => (now === START + 570_000 ? [] : new Error("HTTP 502")) }, { skipCopilot: true });
  assert.equal(result.code, 2);
  assert.equal(result.waited, 1_200_000);
});

test("time that runs out during an outage exits 2, and 1 when the last check is good", async () => {
  const during = await run(
    { statuses: (now) => (now >= START + 200_000 ? new Error("HTTP 502") : []) },
    { skipCopilot: true, tries: 10 }
  );
  assert.equal(during.code, 2);
  assert.equal(during.message, "gh failed: HTTP 502");
  assert.equal(during.waited, 270_000);
  const over = await run(
    { statuses: (now) => (now < START + 270_000 ? new Error("HTTP 502") : []) },
    { skipCopilot: true, tries: 10 }
  );
  assert.equal(over.code, 1);
  assert.equal(over.message, "timed out; still pending: coderabbit");
});

test("slow gh calls do not move the end of the poll", async () => {
  // A check takes 16 s. The seventh starts at the end time, 270 s, after a shorter sleep.
  const result = await run({}, { skipCopilot: true, tries: 10, readMs: 4000 });
  assert.equal(result.code, 1);
  assert.equal(countReads(result, "reviews"), 7);
  assert.equal(result.waited, 286_000);
});

test("a gh call that never ends is cut off", () => {
  const execFileSyncImpl = (_file, _args, options) =>
    execFileSync(process.execPath, ["-e", "setInterval(() => {}, 1000)"], options);
  assert.throws(() => readGhPages("repos/x", { execFileSyncImpl, timeoutMs: 200 }), { code: "ETIMEDOUT" });
});

test("a gh call reads every page and has a limit of 120 seconds", () => {
  let call;
  const execFileSyncImpl = (file, args, options) => {
    call = { file, args, timeout: options.timeout };
    return "[[1],[2]]";
  };
  assert.deepEqual(readGhPages("repos/x", { execFileSyncImpl }), [[1], [2]]);
  assert.deepEqual(call, { file: "gh", args: ["api", "repos/x", "--paginate", "--slurp"], timeout: 120_000 });
});

test("gh output that is not JSON is a failed read", async () => {
  let reads = 0;
  const execFileSyncImpl = (_file, args) => {
    reads += 1;
    if (reads === 1) {
      return "<html>";
    }
    return JSON.stringify(args[1].endsWith("/check-runs") ? [{ check_runs: [rabbitRun()] }] : [[]]);
  };
  const result = await run(
    {},
    { skipCopilot: true, ghPages: (apiPath) => readGhPages(apiPath, { execFileSyncImpl }) }
  );
  assert.equal(result.code, 0, result.message);
  assert.equal(result.waited, 30_000);
});

// A second request, long after the first one was started. A dropped one leaves no event.
const RETRIGGER = PUSH + 2_000_000;
const OLD_START = {
  statuses: RABBIT_DONE,
  timeline: [request(PUSH + 5000), started(PUSH + 35_000)],
  "check-suites": [suite(PUSH)]
};

test("a dropped re-trigger is reported 2 minutes after the requested time, and not without it", async () => {
  const data = { ...OLD_START, "check-suites": new Error("not read") };
  const result = await run(data, { start: RETRIGGER, requestedAt: RETRIGGER });
  assert.equal(result.code, 4, result.message);
  assert.equal(result.waited, 120_000);
  assert.equal(
    result.message,
    `copilot dropped the request made at ${at(RETRIGGER)}: no copilot_work_started since then`
  );
  assert.equal(countReads(result, "check-suites"), 0);
  assert.equal((await run(OLD_START, { start: RETRIGGER })).code, 1);
});

test("--no-coderabbit reports a dropped re-trigger when only the earlier request has a start", async () => {
  const options = parseArgs([SHA, "56", "--no-coderabbit", "--requested-at", at(RETRIGGER).replace(".000Z", "Z")]);
  assert.ok(options);
  const result = await run({ ...OLD_START, ...RABBIT_NOT_READ }, { ...options, start: RETRIGGER });
  assert.equal(result.code, 4, result.message);
  assert.equal(result.waited, 120_000);
});

test("a poll that starts after the requested time reports the drop at the first check past 2 minutes", async () => {
  const soon = await run(OLD_START, { start: RETRIGGER + 80_000, requestedAt: RETRIGGER });
  assert.equal(soon.code, 4);
  assert.equal(soon.waited, 60_000);
  const late = await run(OLD_START, { start: RETRIGGER + 300_000, requestedAt: RETRIGGER });
  assert.equal(late.code, 4);
  assert.equal(late.waited, 0);
});

test("a start at or after the requested time counts, and the timeline is not read again", async () => {
  for (const delay of [0, 30_000]) {
    const result = await run(
      { ...OLD_START, timeline: [...OLD_START.timeline, started(RETRIGGER + delay)] },
      { start: RETRIGGER, requestedAt: RETRIGGER, tries: 10 }
    );
    assert.equal(result.code, 1, result.message);
    assert.equal(countReads(result, "timeline"), 1);
  }
});

test("a review of the head from between the two requests ends the wait", async () => {
  const review = { ...copilotReview(), submitted_at: at(RETRIGGER - 60_000) };
  const result = await run({ ...OLD_START, reviews: [review] }, { start: RETRIGGER, requestedAt: RETRIGGER });
  assert.equal(result.code, 0, result.message);
  assert.equal(result.waited, 0);
});

// The checks at 0, 30, 60, 90 and 120 seconds read the reviews once each; read 6 is the one before exit 4.
const reviewsFromRead = (first, before = () => []) => {
  let reads = 0;
  return () => {
    reads += 1;
    return reads >= first ? [copilotReview()] : before(reads);
  };
};

for (const [name, options] of [
  ["without a requested time", {}],
  ["with a requested time", { requestedAt: START }]
]) {
  test(`a review that shows only in the last read is not a drop, ${name}`, async () => {
    const done = await run({ statuses: RABBIT_DONE, reviews: reviewsFromRead(6) }, options);
    assert.equal(done.code, 0, done.message);
    assert.equal(done.waited, 120_000);
    const rabbitPending = await run(
      { statuses: (now) => (now >= START + 180_000 ? RABBIT_DONE : []), reviews: reviewsFromRead(6) },
      options
    );
    assert.equal(rabbitPending.code, 0, rabbitPending.message);
    assert.equal(rabbitPending.waited, 180_000);
  });
}

test("a failed last read gives no drop in that check; the next good check gives it", async () => {
  const reviews = reviewsFromRead(Infinity, (reads) => (reads === 6 ? new Error("HTTP 502") : []));
  const result = await run({ statuses: RABBIT_DONE, reviews });
  assert.equal(result.code, 4, result.message);
  assert.equal(result.waited, 150_000);
});

const TIME = "2026-10-26T18:00:00Z";

test("poll-reviews takes --requested-at after the pr, also with --no-copilot", () => {
  const expected = { sha: SHA, pr: "56", tries: 3, intervalMs: 5000, skipCopilot: false, requestedAt: PUSH };
  assert.deepEqual(parseArgs([SHA, "56", "3", "5", "--requested-at", TIME]), expected);
  assert.deepEqual(parseArgs([SHA, "56", "--requested-at", TIME, "3", "5"]), expected);
  assert.deepEqual(parseArgs([SHA, "56", "3", "--no-copilot", "--requested-at", TIME, "5"]), {
    ...expected,
    skipCopilot: true
  });
});

for (const [name, args] of [
  ["no value", [SHA, "56", "--requested-at"]],
  ["a flag as its value", [SHA, "56", "--requested-at", "--no-copilot"]],
  ["a place before the sha", ["--requested-at", TIME, SHA, "56"]],
  ["a place before the pr", [SHA, "--requested-at", TIME, "56"]],
  ["a second use", [SHA, "56", "--requested-at", TIME, "--requested-at", TIME]],
  ["a date only", [SHA, "56", "--requested-at", "2026-10-26"]],
  ["no zone", [SHA, "56", "--requested-at", "2026-10-26T18:00:00"]],
  ["an offset", [SHA, "56", "--requested-at", "2026-10-26T18:00:00+02:00"]],
  ["milliseconds", [SHA, "56", "--requested-at", "2026-10-26T18:00:00.000Z"]],
  ["a day that does not exist", [SHA, "56", "--requested-at", "2026-02-30T18:00:00Z"]],
  ["an hour that does not exist", [SHA, "56", "--requested-at", "2026-10-26T25:00:00Z"]]
]) {
  test(`poll-reviews rejects --requested-at with ${name} before calling gh`, () => {
    const result = poll(args);
    assert.equal(result.status, 2, result.stderr);
    assert.match(result.stderr, /usage: node poll-reviews\.mjs .*--requested-at/);
  });
}

const CARRIED = "Result: Success - Prior review carried forward";

test("a CodeRabbit review that is carried forward to the head ends the wait", async () => {
  const summary = [
    CARRIED,
    "Run ID: `036814a5-4d9e-44b6-a1b0-a1d5724d578d`",
    "",
    "| Step | Status | Time |",
    "| --- | --- | --- |",
    "| Prepare review scope | Completed | 20s 804ms |",
    "| Prepare repository workspace | Skipped | 0s |",
    "| Run analysis checks | Skipped | 0s |",
    "| Generate review feedback | Skipped | 0s |",
    "| Publish review results | Skipped | 0s |",
    "| Time taken | | 20s 804ms |"
  ].join("\n");
  const result = await run({ "check-runs": [rabbitRun({ output: { title: "Finished", summary } })] }, { skipCopilot: true });
  assert.equal(result.code, 0, result.message);
});

for (const [name, runOfHead] of [
  ["a paused title", rabbitRun({ output: { title: "Review paused", summary: CARRIED } })],
  ["a rate-limited summary", rabbitRun({ output: { title: "Finished", summary: `${CARRIED}. Review rate limited` } })],
  ["a failure", rabbitRun({ conclusion: "failure", output: { title: "Finished", summary: CARRIED } })]
]) {
  test(`a carried-forward CodeRabbit run with ${name} does not end the wait`, async () => {
    const result = await run({ "check-runs": [runOfHead] }, { skipCopilot: true, tries: 2 });
    assert.equal(result.code, 1, result.message);
  });
}

const rabbitReview = (body, sha = SHA) => ({ user: { login: "coderabbitai[bot]" }, commit_id: sha, body });
const REAL_REVIEW = "**Actionable comments posted: 2**";

for (const [name, body] of [
  ["an empty body", ""],
  ["only spaces", " \n "],
  ["a null body", null]
]) {
  test(`a CodeRabbit review of the head with ${name} does not end the wait`, async () => {
    const result = await run({ reviews: [rabbitReview(body)] }, { skipCopilot: true, tries: 2 });
    assert.equal(result.code, 1, result.message);
    assert.equal(result.message, "timed out; still pending: coderabbit");
  });
}

test("a CodeRabbit review of the head with text ends the wait, also next to an empty one", async () => {
  for (const reviews of [[rabbitReview(REAL_REVIEW)], [rabbitReview(""), rabbitReview(REAL_REVIEW)]]) {
    const result = await run({ reviews }, { skipCopilot: true });
    assert.equal(result.code, 0, result.message);
    assert.equal(result.waited, 0);
  }
});

test("a CodeRabbit review with text of another commit does not end the wait", async () => {
  const reviews = [rabbitReview(REAL_REVIEW, "b".repeat(40)), rabbitReview("")];
  const result = await run({ reviews }, { skipCopilot: true, tries: 2 });
  assert.equal(result.code, 1, result.message);
});

test("a thread reply while CodeRabbit is rate limited does not end the wait; the real review does", async () => {
  const limited = rabbitRun({
    conclusion: "neutral",
    output: { title: "Review rate limited", summary: "Result: Rate limited - Review rate limited" }
  });
  const reply = rabbitReview("");
  const result = await run(
    {
      reviews: (now) => (now >= START + 300_000 ? [reply, rabbitReview(REAL_REVIEW)] : [reply]),
      "check-runs": [limited]
    },
    { skipCopilot: true }
  );
  assert.equal(result.code, 0, result.message);
  assert.equal(result.waited, 300_000);
});
