---
kind: "issue"
number: 62
title: "Make the process tests pass in every full test run on Windows"
state: "closed"
state_reason: "completed"
labels: ["bug"]
author: "tmathura"
created_at: "2026-12-23T23:08:20Z"
closed_at: "2026-12-24T15:47:24Z"
url: "https://github.com/tmathura/antigravity-plugin-cc/issues/62"
headings: ["Problem","Expected behaviour","Solution requirements","Acceptance criteria","Plan comparison"]
---

# Issue #62: Make the process tests pass in every full test run on Windows

Raw copy from GitHub. Do not edit: `npm run history -- export` rewrites this file.

***

**Body** by `tmathura`, 2026-12-23T23:08:20Z, https://github.com/tmathura/antigravity-plugin-cc/issues/62

## Problem

- The test "SessionEnd returns within 1.5 s and its cleanup stops three running jobs, also an agy whose companion is dead, and removes only those jobs" (`tests/runtime-session.test.mjs:110`) often fails in a full local run on Windows: `Condition not met within 15000 ms`. It waits for the jobs' processes to end (line 138) or for their records to go (line 139).
- It fails the same way on a clean copy of `main` at `ec51735`. With the process-heavy test files only and `--test-concurrency=12`, it failed in one of two runs (20.6 s), and passed in the other (10.3 s). On its own, the file passes, and the test takes about 5 s.
- `npm test` must pass before every commit, so this test can hold a ticket that has no fault. CI on Windows passed at the same time.
- The test "a change that does not fit goes to agy as files, and stale gate folders go" (`tests/runtime-gate.test.mjs:198`) failed once in a local run, and once in CI on Windows on `main`: https://github.com/tmathura/antigravity-plugin-cc/actions/runs/51460217542 (attempt 1; the rerun passed). The folder `stop-gate-6504-old1` of an ended process was still there.
- The cause is not proven. A likely one for the gate test: Windows gave the pid of the ended process to a new process, so the folder looked in use. The SessionEnd test also waits until pids are gone, so the same cause can fit there. A slow cleanup on a loaded computer is the other candidate.
- "an event that is cut off after the result stops the run" (`tests/print-mode.test.mjs`) failed once in a full local run: `still alive; the stop reported no error`.

**Measured on 2026-12-24** (`main` at `2ec454a`, Windows 11, Node 24.18.0, 32 cores, 1119 processes open), in a scratch copy whose cleanup and `taskkill` calls write their times to a file:

- Full `node --test tests/*.test.mjs`, 3 runs: the SessionEnd test failed in 3 of 3, each time at line 138.
- In each failed run, every `taskkill` of the cleanup ended with `ETIMEDOUT` at the stop limit of about 2000 ms (`STOP_WAIT_MS` in `plugins/antigravity/scripts/session-lifecycle-hook.mjs`). The cleanup kept both jobs with their pids, and it ended 2.4 s after its start.
- The processes that were still alive were the jobs' own: the two `task-worker` companions, their two `agy` and the two children, with start times before the hook. No pid belonged to a new process.
- One `taskkill /PID <n> /T /F` of a pid that does not exist takes about 1.56 s on this computer with no test running. In the full runs, a single `taskkill` with the 5 s limit took 1.2 to 4.3 s (788 calls, median 1.6 s, none timed out).
- With the stop limit raised to 30 s in the scratch copy, the SessionEnd test passed in 2 of 2 full runs. The six stops of the cleanup took 2.5 to 2.9 s.
- The cleanup is a detached process that the hook starts. Claude Code's 1.5 s limit is for the hook, which returns at once, so nothing outside limits the cleanup.

## Expected behaviour

`npm test` passes on a clean `main` on the owner's Windows computer, run after run.

## Solution requirements

- Find out first whether a reused pid or a slow cleanup makes each test fail, and whether the plugin itself or only the test is at fault.
- If the plugin is at fault, fix the plugin. If only the test is, fix the test or how the suite runs.
- Do not hide the problem with a fixed sleep or a retry in the test.
- The test still proves that the hook returns within 1.5 s, that the three jobs' processes end, and that the other session's job stays.
- Where a cause is the same as in copilot-plugin-cc #103 (PR #263, commit `0bca11d`) or #114 (PR #265, commit `eb042c6`), take that fix, changed only where `agy` needs it. Check first that the defect exists here.

## Acceptance criteria

- [x] The cause is written in the ticket or the PR, with the times that show it.
- [x] Five full `npm test` runs in a row pass on Windows.
- [x] No test gets a fixed sleep or a retry.
- [x] A cancel or a SessionEnd does not stop a program that got the pid of an ended job process, and a test shows it.

Scope change (2026-12-24): the owner decided that this ticket also takes the copilot-plugin-cc fixes for #103 and #114 where the cause is the same here, so one ticket closes the pid gaps and the time limit together. Before, the ticket covered only the failing tests.

## Plan comparison

Codex and Copilot each wrote a plan from the issue text and a summary of the two copilot-plugin-cc fixes.

- **All three agree on the causes.** The SessionEnd failure is the cleanup's 2 s stop limit, as measured, and no reused pid. The gate test and the print-mode test use a bare pid as proof. Cancel, SessionEnd and the state lock trust a stored pid.
- **All three agree on the change.** A longer limit for the detached cleanup, with the hook still back within 1.5 s; the mark next to each saved pid from copilot-plugin-cc commit `eb042c6`; the connection check of commit `0bca11d` in the SessionEnd test; pid 2147483644 in the gate test; the child's own `close` event in the print-mode test.
- **They differ in the limit.** Codex asks for a limit sized from the measurements, Copilot names 30 s. Taken: 10 s for the stops and 11.5 s in all. That is about 3.5 times the 2.9 s that six stops took, and the two tests that wait for the whole limit stay near 10 s.
- **Not taken from Copilot:** marks for the stops in `print-mode.mjs` and in the Stop hook. They stop a child that they hold, so its pid cannot change hands. The copilot fix leaves them out too.
- **Not taken from Codex:** a new reproduction of the gate and print-mode failures under load before the change. Each was seen once in many runs, and the code leaves one way to each failure text.
- **From Codex:** the stop order on Windows is shared by cancel and SessionEnd, and the proof pairs a live process with an old record for both.

Plan review (Codex, Copilot): 1 round, last result needs-attention from both. Applied: the plan now says that cancel and the cleanup save the time mark of an older record, so a second cancel compares with the old time (Codex); that the "taskkill never ends" test still reaches `taskkill` (Codex); and that the print-mode checks wait for the `close` event (Codex). Rejected:

- Codex: `saveSurvivingAgy` can save the mark of a new process: `agy` must end and its pid must be used again in the moment between the failed stop and the save, and on Windows the pipe must also have failed to open.
- Codex: the Stop hook can signal a reused pid after its time limit: `main` does this today, the issue does not ask for it, and the copilot fix leaves it out. It needs a companion that ended while a child holds its output.
- Codex: a slow lookup for a lock owner can pass the cleanup's limit: not so, because the lock never uses PowerShell; the plan now says which check each system uses.
- Copilot: another local user can make a pipe with the name of an ended one: it needs a second user who watches the pipes, a stale job, a reused pid and a cancel, and the result is one stopped process. The copilot fix has the same limit.
- Copilot: other tests also wait until a bare pid is gone (`print-mode.test.mjs:248,542`, `runtime-gate.test.mjs:313,349,370,391` and more): none of them failed in the runs that the issue lists, and such a wait fails only when a long-running process gets the pid.

loop ended: no finding changed a requirement or a contract

Bug notes: .specify/bugs/062-process-tests-pass-windows/

***

**Comment** by `tmathura`, 2026-12-24T01:09:37Z, https://github.com/tmathura/antigravity-plugin-cc/issues/62#issuecomment-8015594510

More evidence, from the work on #29 (2026-12-24, Windows, Node 24.18.0, 32 cores):

- The SessionEnd test failed in 4 of 4 full runs, at line 138 (3 times) and line 139 (once). It passed on its own (17 s for the file), and the other 23 files passed together.
- After the first two failed runs, four `antigravity-companion.mjs task-worker` processes of those runs were still alive, 2 for each run. Their start times are those of the runs. So at least in these runs the job processes were really still there, and a reused pid is not needed to explain the failure. This points to a cleanup that ran out of time or failed.
- The first failed `test:short` run failed at line 139 instead: the processes had ended, but the job records were still there after 15 s.
- Older workers of the same kind, from earlier test runs of #28 and #64, are also still running on this computer.
- The disk was very busy (over 100 % disk time) while the CPU was almost idle and no test ran.

***

**Comment** by `tmathura`, 2026-12-24T02:47:31Z, https://github.com/tmathura/antigravity-plugin-cc/issues/62#issuecomment-8018081413

More evidence, from the work on #30 (2026-12-24, Windows, Node 24.18.0):

- The SessionEnd test failed in 2 of 2 full `npm run test:short` runs, both times at line 138 (20.9 s). One run had the type check, the version check and `claude plugin validate` beside it, and the other had nothing beside it.
- In two parts, all tests passed each time (3 times): `runtime-session.test.mjs` alone, and then the other 23 files.
- After the failed runs, 3 `antigravity-companion.mjs task-worker` processes of this ticket's worktree were still alive.
- CI on Windows passed.

***

**Comment** by `tmathura`, 2026-12-24T08:52:16Z, https://github.com/tmathura/antigravity-plugin-cc/issues/62#issuecomment-8027204046

More evidence, from the work on #31 (2026-12-24). That ticket changed no plugin code.

**Local, Windows, full `npm run test:short`:** 3 of 3 runs failed, each with `Condition not met within 15000 ms`, all in `tests/runtime-session.test.mjs`:

| Run | Code | Failed tests |
| --- | --- | --- |
| 1 | branch of #31 | "SessionEnd returns within 1.5 s and its cleanup stops three running jobs, ..." (line 138, 21.3 s) |
| 2 | branch of #31 | the same test (line 138, 22.6 s), and "SessionEnd still closes the session and stops a job whose job file cannot be written" (line 268, 17.7 s) |
| 3 | clean `main` at `84b0ada` | the same test (line 138, 22.6 s), and "SessionEnd keeps a job whose stop fails, with its run folder, and a job whose earlier stop did not finish" (line 171, 17.9 s) |

In run 1, the build, the version check and the plugin validation ran at the same time. Runs 2 and 3 ran without them. A full run took more than 4 minutes. In two parts (`runtime-session.test.mjs` alone, then the other 23 files), all tests passed, three times out of three.

**Real processes stayed alive:** minutes after each failed run, two `task-worker` processes and their two fake `agy` processes from it still ran. So at line 138 at least some of the awaited processes had not ended. That points away from a reused pid for this test.

**CI on Windows, a test this ticket does not name yet:** "a write, a read outside the review folder and an unsafe mode stop both reviews" (`tests/runtime-review.test.mjs:202`, wait at line 222) failed with the same message after 75 s: https://github.com/tmathura/antigravity-plugin-cc/actions/runs/51547917006 (attempt 1; the rerun of the job passed).
