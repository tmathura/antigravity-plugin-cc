---
kind: "issue"
number: 92
title: "Make two tests with a short time limit pass on a busy computer"
state: "closed"
state_reason: "completed"
labels: ["bug"]
author: "tmathura"
created_at: "2026-12-25T20:34:37Z"
closed_at: "2026-12-25T22:10:00Z"
url: "https://github.com/tmathura/antigravity-plugin-cc/issues/92"
headings: ["Problem","Expected behaviour","Solution requirements","Acceptance criteria","Plan comparison"]
---

# Issue #92: Make two tests with a short time limit pass on a busy computer

Raw copy from GitHub. Do not edit: `npm run history -- export` rewrites this file.

***

**Body** by `tmathura`, 2026-12-25T20:34:37Z, https://github.com/tmathura/antigravity-plugin-cc/issues/92

## Problem

Two tests fail now and then on the owner's Windows PC, with no code change. Both were seen on 2026-12-25 during #41, which changed only Markdown files. CI passed on Windows and Ubuntu, and the next local run of the same text passed both times.

- `tests/antigravity.test.mjs:119`, "a hang is a failed version check, never an old version". It expects that the hung program is stopped. `taskkill` took more than its limit of 5000 ms (`TASKKILL_TIMEOUT_MS` in `plugins/antigravity/scripts/lib/process.mjs`), so the message said "and it could not be stopped (... did not end within 5000 ms.)". The run folder could not be removed (EPERM).
- `tests/runtime-session.test.mjs:333`, "SessionEnd still closes the session and stops a job whose job file cannot be written". It allows 1500 ms for the cleanup without the stop. The run took 2272 ms.

The line numbers are those of commit `9eaed11`. The full suite starts many programs at once on this PC (32 processors), and that load alone can cause such a delay. A test that fails now and then hides real failures.

tmathura/copilot-plugin-cc#72 dealt with the second test there before. #82 is the same kind of problem in this repo.

## Expected behaviour

Both tests pass on a busy computer, and each still fails when the behaviour that it names is broken.

## Solution requirements

- Find the cause of each delay before you change a test. If the code is slow or wrong, fix the code in a ticket of its own.
- Planning: Claude plan mode, as long as no file under `plugins/antigravity/` changes. Then this is not a release.
- This ticket changes these two existing tests on purpose, and no other test.
- No sleep and no retry in a test. A larger limit needs a reason in the PR.
- The second test must still show that a job file that cannot be written gets only a short retry, not the 2 s of the state.

## Acceptance criteria

- [x] The cause of each failure is written in the PR.
- [x] Each test passes 20 runs in a row on Windows while the computer is busy.
- [x] Each test still fails when its behaviour is broken on purpose.
- [x] `npm test`, `npm run build`, `npm run check-version` and `claude plugin validate .` pass.


## Plan comparison

- All three (Codex, Copilot, Claude) agree on the causes: `taskkill` itself was slower than its limit, and the 1500 ms check measured the whole computer, not the retry. All three change only the two tests, and check the tries on the job file in place of the total time.
- From Codex: measure where the time goes before the change. Done: in 60 runs beside the full test suite, the tries took 191 to 209 ms each time, and only the time around them grew.
- Codex and Copilot replace the real `taskkill` in the first test. Not taken: a limit of 30 s for the test keeps the real stop under test, and `tests/runtime-session.test.mjs` does the same.
- Codex and Copilot use a fake clock and a fake rename error in the second test. Not taken: the folder in the way gives a real error, and the number of late tries needs no clock.
- Plan review: 1 round, last result Codex needs-attention, Copilot approve. Applied: none. Rejected: Codex: a stall of 2 s right after the first try hides a broken limit: very rare, and only for that one run. Codex: a retry of the read of the job file is not checked: a folder at that path gives an error that is not retried, and the first rename starts within 266 ms. Codex: the cause of the 2272 ms run is not proven: true, and the PR says so; the new check does not depend on such a stall. loop ended: no finding changed a requirement or a contract
