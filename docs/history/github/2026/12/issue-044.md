---
kind: "issue"
number: 44
title: "Make the review poll survive a gh outage and see each finished review"
state: "closed"
state_reason: "completed"
labels: ["bug"]
author: "tmathura"
created_at: "2026-12-23T21:37:03Z"
closed_at: "2026-12-25T14:07:08Z"
url: "https://github.com/tmathura/antigravity-plugin-cc/issues/44"
headings: ["Problem","Expected behaviour","Solution requirements","Acceptance criteria","Plan comparison"]
---

# Issue #44: Make the review poll survive a gh outage and see each finished review

Raw copy from GitHub. Do not edit: `npm run history -- export` rewrites this file.

***

**Body** by `tmathura`, 2026-12-23T21:37:03Z, https://github.com/tmathura/antigravity-plugin-cc/issues/44

## Problem

Three defects in `.claude/skills/workflow-common/poll-reviews.mjs`:

- **A short outage ends the wait.** The first failed `gh` call gives exit 2. No call has a time limit, so a call that hangs blocks the poll.
- **A dropped re-trigger is not seen.** The start time of Copilot's request comes from the PR's own data. After a timeout, a second request that Copilot drops leaves no trace, so the start event of the first request counts. Exit 4 never comes, and the second poll waits the full 30 minutes.
- **A review that is carried forward is not counted.** Line 112 accepts only a CodeRabbit summary that starts "Result: Success - Review completed". CodeRabbit can also report "Result: Success - Prior review carried forward". The poll then waits until it times out.

tmathura/copilot-plugin-cc#186, tmathura/copilot-plugin-cc#187 and tmathura/copilot-plugin-cc#255 track these. They change one script, so they are one ticket here.

## Expected behaviour

- A short `gh` outage does not end the poll. A long one ends it with the last error.
- A dropped re-trigger gives exit 4 about 2 minutes after it.
- A review that is carried forward to the head ends the wait.

## Solution requirements

- Planning: Claude plan mode. No file under `plugins/antigravity/` changes, so this is not a release.
- The file and line numbers are those of commit `ec51735`. Earlier tickets can move the text, so find it by its section.
- Read the sister repo's version first, where there is one, and translate it. Keep what this repo changed for `agy`.
- Try a failed read again at the next interval. Give exit 2 only after 10 minutes of failures in a row, with the last error. Bad arguments still give exit 2 at once.
- Limit each `gh` call to 120 seconds, and end the poll by the clock, not by the number of tries.
- When the time runs out while `gh` fails, give exit 2, not exit 1. Exit 1 lets the workflow treat a reviewer as not available.
- Add the option `--requested-at <time>`. The start check and the 2-minute clock use it. Without it, the poll works as today. Read the reviews once more just before exit 4.
- Before a re-trigger, check that the PR head is still the same commit.
- First check on a PR whether a dropped request leaves a `review_requested` event, and write the result in the PR.
- Update the header of the script, the online reviewer files that #33 made, the PR review loop and the poll row of `workflow-auto`.
- Run after #35.

## Acceptance criteria

- [x] Tests: one failed read and then a success goes on; 10 minutes of failures give exit 2 with the error; a call that hangs is cut off; the time runs out during an outage and gives exit 2.
- [x] Tests: a dropped re-trigger gives exit 4 near 2 minutes; a review between the two requests gives exit 0; without the option nothing changes.
- [x] Test: a CodeRabbit run that is carried forward ends the wait. Other results count as before.
- [x] The tests use no network and no fixed sleep.
- [x] `npm test`, `npm run build`, `npm run check-version` and `claude plugin validate .` pass.


## Plan comparison

- All three (Codex, Copilot, Claude) agree on the causes and on one retry path for every read, a 10-minute window for failures in a row, a 120-second limit for each `gh` call, an end by the clock, `--requested-at` for both the start check and the 2 minutes, one more read of the reviews before exit 4, the pattern of claude-runway for a review that is carried forward, and exit 2 apart from a timeout in the workflow text.
- End time: Codex and Copilot take tries x interval. Claude takes (tries - 1) x interval, because that is the time of today's last check, and existing tests check it.
- Time limit of a call: Codex also cuts it to the time that is left. Not taken: a call can pass the end by 2 minutes at most.
- Tests: Copilot changes the tests that expect exit 2 at the first failure. Claude keeps them: with a failure that stays, they still end with exit 2.
- Notes: Copilot adds a bug folder under `.specify/bugs/`. Not taken, because the issue asks for Claude plan mode.
- Taken from Codex: a test that a success starts the 10 minutes again, and a test with a real child process that hangs.
- Plan review: 1 round, last result needs-attention from both. Applied: a rule for a re-trigger command that fails (Codex), tests for output that is not JSON (both) and for a failed last read before exit 4 (Codex), the source notes in the PR (both). Rejected:
  - Codex, Copilot: the last check can pass the end time: a hung call ends its check after 2 minutes, and several calls that are slow but do not fail are rare.
  - Codex: a new poll after exit 2 can miss a "Review finished" comment from between the polls: this limit exists today between any two polls, and only for a paused CodeRabbit that leaves no review and no status.
  - Copilot: a local clock that is ahead can give a false drop: a start comes about 30 seconds after the request, so only a clock that is wrong by more than that matters. This is rare, and the header names it.

loop ended: no finding changed a requirement or a contract
