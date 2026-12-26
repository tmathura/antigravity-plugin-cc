---
kind: "issue"
number: 101
title: "Do not take a live process for gone when Windows misses its pipe"
state: "closed"
state_reason: "completed"
labels: ["bug"]
author: "tmathura"
created_at: "2026-12-26T02:02:31Z"
closed_at: "2026-12-26T13:30:40Z"
url: "https://github.com/tmathura/antigravity-plugin-cc/issues/101"
headings: ["Problem","Expected behaviour","Solution requirements","Acceptance criteria","Plan comparison"]
---

# Issue #101: Do not take a live process for gone when Windows misses its pipe

Raw copy from GitHub. Do not edit: `npm run history -- export` rewrites this file.

***

**Body** by `tmathura`, 2026-12-26T02:02:31Z, https://github.com/tmathura/antigravity-plugin-cc/issues/101

## Problem

On Windows the plugin marks a process with a named pipe, and looks for the pipe in the folder list of `\\.\pipe\` to see if the process still lives (`pipeExists` in `plugins/antigravity/scripts/lib/process.mjs`). While other programs start and stop, Windows can give a list that misses a pipe that exists.

Measured on 2026-12-26 on a Windows 11 PC, for 45 seconds, while about 24 programs started and stopped all the time:

| Look | Looks | Pipe missing | Still missing in a second look at once |
| --- | --- | --- | --- |
| At a pipe that was just made | 1155 | 13 | 0 |
| At 20 pipes that stayed open | 23100 | 1 | 0 |

What this does:

- `isKnownReuse` returns `true` for a lock holder that lives, when its pipe is missing from the list. `state.mjs` then takes the state lock away from it, and two processes can write the state at the same time.
- `matchesMark` can treat a running companion as gone, so a cancel leaves its process running.
- `openPipe` closes a good pipe and uses the slower fallback. That is safe, but two tests fail from it now and then in a full test run: `tests/process.test.mjs:1121` ("a process's own mark ends with it, and does not keep it running") and `tests/runtime-jobs.test.mjs:737` ("a cancel stops a live companion with no start time lookup, and the agy of a companion that was killed"). They failed in 2 of 5 runs on that day.

copilot-plugin-cc has the same code.

## Expected behaviour

A pipe that exists is found, also while many programs start and stop. A process counts as gone only when its pipe is really gone.

## Solution requirements

- Planning: Spec Kit bug triage, because a file under `plugins/antigravity/` changes. It is a patch release.
- Fix it once in `pipeExists`, so that each caller gets it.
- Do not connect to the pipe: a connect uses it up while the holder is busy.
- A pipe that is really gone is still reported as gone, without a long wait, because the state lock and the `SessionEnd` hook have a time limit.

## Acceptance criteria

- [x] A list that misses the pipe once does not make a living process count as gone, with a test.
- [x] A pipe that is gone counts as gone, with a test.
- [x] The full test suite passes 5 runs in a row on a Windows PC, apart from the `taskkill` limit of #95.
- [x] `npm test`, `npm run build`, `npm run check-version` and `claude plugin validate .` pass.

## Plan comparison

- All three (Codex, Copilot, Claude) agree: the cause is in `pipeExists`, which takes one list of `\\.\pipe\` as proof. When the name is missing, the list is read once more at once, with no connect and no wait. No caller changes. It is a patch release, 1.0.2.
- All three agree on the tests: a first list that misses the pipe, and lists that both miss it. The check of a lock owner is tested directly, and not through the state lock: the lock code checks an owner twice before it deletes a lock. So a lock is lost only after two misses, and not after one as the problem text says.
- From Claude: a measurement during a full test run, before the fix: 4 of 14574 new pipes were missing in the first list, and none in the second. So two looks stay enough.
- From Codex: `tests/runtime-gate.test.mjs:313` is checked too, but its cause is not proved, and the test does not change.
- Dropped, from Codex: a change of the existing test with the replaced list. New tests do the same, and the old one stays as it is.
- Dropped, from Codex: a new line in the README. It says which mark is used, and not how the list is read.
- Not in this ticket, from Codex: a ticket in copilot-plugin-cc, which has the same code. The owner gets it in the report.
- Plan review: 1 round, last result Codex needs-attention, Copilot needs-attention, last round: https://github.com/tmathura/antigravity-plugin-cc/issues/101#issuecomment-8093456236. loop ended: no finding changed a requirement or a contract

Bug notes: .specify/bugs/101-missed-pipe-live-process/

***

**Comment** by `tmathura`, 2026-12-26T10:07:03Z, https://github.com/tmathura/antigravity-plugin-cc/issues/101#issuecomment-8090410744

One more test failed once, in the checks of #58 on 2026-12-26, on a busy Windows PC. #58 changes only Markdown.

- `tests/runtime-gate.test.mjs:313` ("the whole hook, with a short limit, blocks as timed out and leaves no process and no folder, also after an ALLOW"): 15 seconds after the stop, a process of the run was still there, or another program had its number. The full test run right after it passed.

It can have the same cause: when the pipe is missed, the stop takes a living process for gone. This is not proved. The fix of this ticket must check this test too.

***

**Comment** by `tmathura`, 2026-12-26T12:52:11Z, https://github.com/tmathura/antigravity-plugin-cc/issues/101#issuecomment-8093456236

Plan review round 1 (2026-12-26): Codex needs-attention, 3 findings; Copilot needs-attention, 1 finding

fixed: Codex: the planned state lock test passes before the fix, because the lock code checks the owner again before it deletes the lock. The test is dropped, `isKnownReuse` is tested directly, and the assessment says that a lock is lost only after two misses

fixed: Codex, Copilot: no test covers `openPipe`, where a miss drops the mark

fixed: Codex: no test covers a first miss that is followed by a lookup error

fixed: Codex: the Constitution Check leaves out the start time as the second way to check a process

loop ended: no finding changed a requirement or a contract
