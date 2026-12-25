// Wait until every online reviewer has finished with one PR head.
// Usage: node poll-reviews.mjs <head sha> <pr> [tries=60] [intervalSec=30]
//   [--no-copilot | --no-coderabbit] [--requested-at <yyyy-mm-ddThh:mm:ssZ>]
// Exit 0: all reviewers done. Exit 1: timed out (prints who is still pending).
// Exit 2: bad arguments (prints the usage line, at once) or gh failed (prints "gh failed" and the last
//   error): every check failed for 10 minutes, or the last check failed when the time ran out.
// Exit 4: Copilot dropped its request (prints the request time): 2 minutes after this poll started,
//   the PR timeline has no copilot_work_started event since the request, and a last read of the
//   reviews shows no Copilot review of the head. Ends the poll at once.
// --no-copilot: wait for CodeRabbit only (after Copilot dropped a second request for this head).
// --no-coderabbit: wait for Copilot only (when CodeRabbit is rate-limited for this head).
// --requested-at: the UTC time of a re-trigger, because a dropped re-trigger can leave no event on the
//   PR. A start counts only from this time on, and the 2 minutes run from it.
//   Limit: this time is from the local clock and the start event from GitHub's. A local clock that is
//   more than about 30 seconds ahead can give a false drop.
//
// The poll ends (tries - 1) x interval after its start, by the clock. A failed read ends only its own
// check; the next check reads everything again. Each gh call is cut off after 2 minutes, so a call that
// hangs can end the poll up to 2 minutes after its end time.
//
// Reviewers (keep in step with the online table in "Reviewers" in REFERENCE.md):
// - copilot: done when it has a review on the head SHA. Its request time is --requested-at, or else the
//   later of its newest review_requested event and the head's first check suite (made at the push),
//   because a dropped request can leave no event. Those two are GitHub times; the 2-minute window uses
//   only the local clock.
//   Limits: copilot_work_started names no head, so a late start of an earlier push's review counts
//   as a start (the poll then times out, as before). A head whose first check suite comes after
//   Copilot's start gives a false drop.
// - coderabbit: done when it has a review with text on the head SHA (a reply in a thread makes a
//   review with no text, which does not count), or, when its reviews are paused, when it
//   posted "Review finished" after this script started and is no longer "Currently processing", or when
//   its commit status on the head SHA is "success", or its "CodeRabbit" check run on the head SHA is
//   "success" with a summary that starts "Result: Success - Review completed" (a review with no
//   findings posts no review) or "Result: Success - Prior review carried forward" (an earlier review
//   also holds for this head). No path counts while a CodeRabbit comment says "Currently
//   processing". A paused or limited status or run never counts. A "Review finished"
//   from before this poll started does not count, also when an earlier poll for the same head saw
//   none. reviewers/coderabbit.md gives the triggers and where findings live.
//   Limits: a success on the head counts also while a re-run of the same head is going, and a status
//   that skipped the review for another reason than a pause or a limit counts too.
import fs from "node:fs";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const repo = "repos/tmathura/antigravity-plugin-cc";
const DROP_GRACE_MS = 120_000;
const FAILURE_LIMIT_MS = 600_000;
const USAGE =
  "usage: node poll-reviews.mjs <40-character head sha> <pr number> [tries] [intervalSec] [--no-copilot | --no-coderabbit] [--requested-at <yyyy-mm-ddThh:mm:ssZ>]";

// Exact bot logins, so a look-alike account cannot end the wait. The REST API may add "[bot]".
const isCopilot = (login) => /^copilot-pull-request-reviewer(\[bot\])?$/.test(login);
const isCodeRabbit = (login) => /^coderabbitai(\[bot\])?$/.test(login);
const time = (value) => Date.parse(value ?? "");
// A paused or limited CodeRabbit also reports success; that is not a review of the head. Its status
// says "rate limited" and its comment "Review limit reached"; a check run's words are not known.
const NOT_REVIEWED = /paused|rate limit|limit reached/i;

// `gh api --paginate --slurp` prints one entry per page; a check-suites or check-runs page wraps its list.
function items(pages) {
  return pages.flatMap((page) => (Array.isArray(page) ? page : (page?.check_suites ?? page?.check_runs ?? [])));
}

// Date.parse takes other forms too, and moves a day such as 02-30 into the next month.
function parseUtcTime(value) {
  const ms = time(value);
  return Number.isFinite(ms) && new Date(ms).toISOString() === value.replace(/Z$/, ".000Z") ? ms : null;
}

export function parseArgs(argv) {
  const noCopilot = argv.indexOf("--no-copilot");
  const noCodeRabbit = argv.indexOf("--no-coderabbit");
  const timeFlag = argv.indexOf("--requested-at");
  const rest = [...argv];
  // A second --requested-at stays in the list and fails the checks below.
  const requestedAt = timeFlag === -1 ? undefined : parseUtcTime(rest.splice(timeFlag, 2)[1]);
  const [rawSha = "", pr = "", tries = "60", intervalSec = "30", ...extra] = rest.filter(
    (arg) => arg !== "--no-copilot" && arg !== "--no-coderabbit"
  );
  const positive = /^[1-9]\d*$/;
  // A short SHA never matches a review's commit_id, so the poll would wait until it timed out.
  if (
    [noCopilot, noCodeRabbit, timeFlag].some((flag) => flag !== -1 && flag < 2) ||
    // Both together would wait for nobody.
    (noCopilot !== -1 && noCodeRabbit !== -1) ||
    requestedAt === null ||
    extra.length > 0 ||
    !/^[0-9a-f]{40}$/i.test(rawSha) ||
    ![pr, tries, intervalSec].every((value) => positive.test(value))
  ) {
    return null;
  }
  return {
    sha: rawSha.toLowerCase(),
    pr,
    tries: Number(tries),
    intervalMs: Number(intervalSec) * 1000,
    skipCopilot: noCopilot !== -1,
    ...(noCodeRabbit !== -1 && { skipCodeRabbit: true }),
    ...(requestedAt !== undefined && { requestedAt })
  };
}

export function readGhPages(apiPath, { execFileSyncImpl = execFileSync, timeoutMs = 120_000 } = {}) {
  return JSON.parse(
    execFileSyncImpl("gh", ["api", apiPath, "--paginate", "--slurp"], {
      encoding: "utf8",
      maxBuffer: 64 * 1024 * 1024,
      timeout: timeoutMs
    })
  );
}

export async function pollReviews({
  sha,
  pr,
  tries,
  intervalMs,
  skipCopilot = false,
  skipCodeRabbit = false,
  requestedAt,
  ghPages,
  now = Date.now,
  sleep,
  dropGraceMs = DROP_GRACE_MS
}) {
  const startedAt = now();
  const endAt = startedAt + (tries - 1) * intervalMs;
  const read = (path) => items(ghPages(`${repo}/${path}`));
  let pushedAt;
  let copilotStarted = false;

  const reviewers = {
    // A deleted account leaves `user: null`; its login is then undefined and matches no reviewer.
    copilot: (reviews) => reviews.some((r) => isCopilot(r.user?.login) && r.commit_id === sha),
    coderabbit: (reviews, comments, statuses, runs) => {
      const mine = comments.filter((c) => isCodeRabbit(c.user?.login));
      if (mine.some((c) => /Currently processing/.test(c.body))) {
        return false;
      }
      // GitHub also makes a review, with no text, when CodeRabbit only replies in a thread.
      const reviewedHead = reviews.some(
        (r) => isCodeRabbit(r.user?.login) && r.commit_id === sha && r.body?.trim()
      );
      const finishedSince = mine.some(
        (c) => time(c.updated_at) > startedAt && /Review finished|Review completed/.test(c.body)
      );
      // A review with no findings posts no review object, only a commit status or a check run on the head.
      const headStatusDone = statuses.some(
        (s) => isCodeRabbit(s.creator?.login) && s.state === "success" && !NOT_REVIEWED.test(s.description ?? "")
      );
      // A run also ends with success when it skipped the review, so only the summary text of a real
      // clean review, or of one that is carried forward to the head, counts.
      const headRunDone = runs.some(
        (run) =>
          run.app?.slug === "coderabbitai" &&
          run.name === "CodeRabbit" &&
          run.status === "completed" &&
          run.conclusion === "success" &&
          /^Result: Success - (Review completed|Prior review carried forward)\b/.test(run.output?.summary ?? "") &&
          !NOT_REVIEWED.test(`${run.output?.title ?? ""} ${run.output?.summary ?? ""}`)
      );
      return reviewedHead || finishedSince || headStatusDone || headRunDone;
    }
  };
  if (skipCopilot) {
    delete reviewers.copilot;
  }
  if (skipCodeRabbit) {
    delete reviewers.coderabbit;
  }

  const pendingAfter = (...reads) =>
    Object.entries(reviewers)
      .filter(([, done]) => !done(...reads))
      .map(([name]) => name);

  // Returns the result that ends the poll, or else the names that are still pending. A failed read throws.
  function check(attempt) {
    const allDone = { code: 0, message: `all reviewers done after ${attempt} check(s)` };
    const reviews = read(`pulls/${pr}/reviews`);
    // Only CodeRabbit's rule uses these.
    const [comments, statuses, runs] = skipCodeRabbit
      ? []
      : [read(`issues/${pr}/comments`), read(`commits/${sha}/statuses`), read(`commits/${sha}/check-runs`)];
    let pending = pendingAfter(reviews, comments, statuses, runs);
    if (pending.length === 0) {
      return { result: allDone };
    }
    // The timeline is long and paged; read it only when a drop could be reported, until a start shows.
    if (pending.includes("copilot") && !copilotStarted && now() - (requestedAt ?? startedAt) >= dropGraceMs) {
      const timeline = read(`issues/${pr}/timeline`);
      // Suites do not change once made; an empty read is asked again on the next check.
      if (requestedAt === undefined && pushedAt === undefined) {
        const suiteTimes = read(`commits/${sha}/check-suites`)
          .map((s) => time(s.created_at))
          .filter(Number.isFinite);
        pushedAt = suiteTimes.length > 0 ? Math.min(...suiteTimes) : undefined;
      }
      const requestTimes = timeline
        .filter((e) => e.event === "review_requested" && e.requested_reviewer?.login === "Copilot")
        .map((e) => time(e.created_at))
        .filter(Number.isFinite);
      const requestTime = requestedAt ?? Math.max(pushedAt ?? -Infinity, ...requestTimes);
      const started = timeline.some((e) => e.event === "copilot_work_started" && time(e.created_at) >= requestTime);
      if (started) {
        // Without the push time, the start may be an earlier push's; read again until a suite shows.
        copilotStarted = requestedAt !== undefined || pushedAt !== undefined;
        return { pending };
      }
      // Copilot can post a review with no start event, also after the first read of this check.
      pending = pendingAfter(read(`pulls/${pr}/reviews`), comments, statuses, runs);
      if (pending.length === 0) {
        return { result: allDone };
      }
      if (pending.includes("copilot")) {
        const at = Number.isFinite(requestTime) ? new Date(requestTime).toISOString() : "an unknown time";
        return {
          result: { code: 4, message: `copilot dropped the request made at ${at}: no copilot_work_started since then` }
        };
      }
    }
    return { pending };
  }

  let failingSince;
  for (let attempt = 1; ; attempt += 1) {
    let timedOut;
    try {
      const { result, pending } = check(attempt);
      if (result) {
        return result;
      }
      failingSince = undefined;
      timedOut = { code: 1, message: `timed out; still pending: ${pending.join(", ")}` };
    } catch (error) {
      failingSince ??= now();
      timedOut = { code: 2, message: `gh failed: ${error.message}` };
      if (now() - failingSince >= FAILURE_LIMIT_MS) {
        return timedOut;
      }
    }
    const left = endAt - now();
    if (left <= 0) {
      return timedOut;
    }
    await sleep(Math.min(intervalMs, left));
  }
}

const entry = process.argv[1];
if (entry && fs.realpathSync(entry) === fs.realpathSync(fileURLToPath(import.meta.url))) {
  const options = parseArgs(process.argv.slice(2));
  if (!options) {
    console.error(USAGE);
    process.exit(2);
  }
  const result = await pollReviews({
    ...options,
    ghPages: readGhPages,
    sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms))
  });
  (result.code === 2 ? console.error : console.log)(result.message);
  process.exit(result.code);
}
