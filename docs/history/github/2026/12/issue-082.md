---
kind: "issue"
number: 82
title: "Stop a state lock test from failing on a slow computer"
state: "closed"
state_reason: "completed"
labels: ["bug"]
author: "tmathura"
created_at: "2026-12-25T14:12:19Z"
closed_at: "2026-12-25T15:02:21Z"
url: "https://github.com/tmathura/antigravity-plugin-cc/issues/82"
headings: ["Problem","Expected behaviour","Solution requirements","Acceptance criteria","Plan comparison"]
---

# Issue #82: Stop a state lock test from failing on a slow computer

Raw copy from GitHub. Do not edit: `npm run history -- export` rewrites this file.

***

**Body** by `tmathura`, 2026-12-25T14:12:19Z, https://github.com/tmathura/antigravity-plugin-cc/issues/82

## Problem

The CI run on `main` for `abf3b5e` failed on `windows-latest`, attempt 1 of https://github.com/tmathura/antigravity-plugin-cc/actions/runs/51797107748:

`not ok 763 - a reclaimer whose read of a passed level is stale backs off when the level was released`

`Timed out after 200 ms waiting for the state lock ...\state.json.lock. The state was not changed. Process 999999 has ended; retry.`

The test (`tests/state.test.mjs:939`) expects that `updateState` gets the lock at its second try, but gives it only `lockTimeoutMs: 200` of real time. On a slow or busy computer the second try comes too late. The commit did not change this test or the lock code, and the same test passed on its PR.

The other tests with a short limit are not affected: they expect the timeout, or they get the lock at the first try, which comes before the limit is checked.

tmathura/copilot-plugin-cc#277 tracks the same test there.

## Expected behaviour

The test passes on a slow computer, and still fails when the lock is not freed.

## Solution requirements

- Planning: Claude plan mode. No file under `plugins/antigravity/` changes, so this is not a release.
- The line numbers are those of commit `abf3b5e`.
- This ticket changes an existing test on purpose: only the time limit of the "released" case. The "taken by a live reclaimer" case keeps its 200 ms, because its timeout must end the call.
- Use 20000 ms, as the test at `tests/state.test.mjs:422` does. A call that gets the lock still ends at once.
- No sleep and no retry in the test.

## Acceptance criteria

- [x] The "released" case does not depend on 200 ms of real time.
- [x] It still fails when the lock is not freed.
- [x] `npm test`, `npm run build`, `npm run check-version` and `claude plugin validate .` pass.

Scope, 2026-12-25: this ticket first named two more tests (lines 732 and 1939). They get the lock at the first try, so a slow computer cannot fail them, and they stay as they are.

## Plan comparison

- All three (Codex, Copilot, Claude) agree on the cause and on the change: 20000 ms for a call that expects success, and 200 ms stays for the "taken by a live reclaimer" case.
- Claude adds a proof with temporary copies of the test: it fails with the old limit on a slow computer, passes with the new one, and still fails when the lock stays.
- Plan review: 2 rounds, last result approve from Codex; needs-attention from Copilot with only a repeat of a rejected finding. Round 1: Applied: only one of the three tests can fail on a slow computer, so the other two stay as they are (Codex); the proof uses a mocked clock and no delay (Codex); each principle has its own line (Copilot). Rejected: Codex, Copilot: run `npm test` and not `npm run test:short`: both run the same tests.
