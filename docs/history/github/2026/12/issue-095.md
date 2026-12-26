---
kind: "issue"
number: 95
title: "Do not report a slow taskkill as a failed stop on Windows"
state: "closed"
state_reason: "completed"
labels: ["bug"]
author: "tmathura"
created_at: "2026-12-25T22:10:29Z"
closed_at: "2026-12-26T15:41:10Z"
url: "https://github.com/tmathura/antigravity-plugin-cc/issues/95"
headings: ["Problem","Expected behaviour","Solution requirements","Acceptance criteria","Plan comparison"]
---

# Issue #95: Do not report a slow taskkill as a failed stop on Windows

Raw copy from GitHub. Do not edit: `npm run history -- export` rewrites this file.

***

**Body** by `tmathura`, 2026-12-25T22:10:29Z, https://github.com/tmathura/antigravity-plugin-cc/issues/95

## Problem

On Windows the plugin stops a process with `taskkill`, and gives it 5000 ms (`TASKKILL_TIMEOUT_MS` in `plugins/antigravity/scripts/lib/process.mjs`). On a busy computer a healthy `taskkill` can need longer. The plugin then reports a failed stop, although the stop would have worked.

Measured on 2026-12-25 on the owner's Windows PC (32 processors), with one own idle program for each call:

| Calls at the same time | Slowest call |
| --- | --- |
| 1 | 897 ms |
| 8 | 1272 ms |
| 16 | 2360 ms |
| 32 | 4059 ms |

While the full test suite ran, `tests/print-mode.test.mjs:270` failed two times on that day with `taskkill /PID <pid> /T /F did not end within 5000 ms.` Alone it passed 5 of 5 times. About 24 places in `tests/print-mode.test.mjs` and `tests/antigravity.test.mjs` call `terminateProcessTree` with this limit, so each of them can fail in the same way. #92 fixed one of them in the test only.

A user can meet it too, for example when a timed-out `agy` or a job of `/antigravity:cancel` must be stopped on a busy computer.

## Expected behaviour

A `taskkill` that works, but is slow, stops the process and is not reported as a failure. A `taskkill` that really hangs still ends at a limit.

## Solution requirements

- Planning: Spec Kit bug triage, because a file under `plugins/antigravity/` changes. It is a patch release.
- Fix the limit once in the shared code, not in each test.
- A caller with its own deadline, such as the `SessionEnd` cleanup, keeps that deadline.
- Look at every caller without a deadline: a longer limit must not make a hook or a command pass its own time limit.
- Say in the assessment whether copilot-plugin-cc and codex-plugin-cc have the same limit.

## Acceptance criteria

- [x] A `taskkill` that needs more than 5 s and then works counts as a stop, with a test that does not wait that long.
- [x] A `taskkill` that hangs still ends with the clear error, with a test.
- [x] The `SessionEnd` cleanup still ends inside its budget.
- [x] The full test suite passes 5 runs in a row on the owner's Windows PC.
- [x] `npm test`, `npm run build`, `npm run check-version` and `claude plugin validate .` pass.

## Plan comparison

- All three (Codex, Copilot, Claude) agree: the limit of 5 s is one constant in the shared code, and it is raised there once. A caller with its own deadline keeps it. A `taskkill` that hangs still ends with the same error. It is a patch release, 1.0.4.
- The number differs: Codex and Copilot say 10 s, Claude first 15 s. Measured on 2026-12-26 on the owner's PC: with 64 stops at the same time, a healthy `taskkill` needed 9.9 s. So 10 s is too near. The plan review showed that 15 s is just too long for the Stop gate in the worst case. The merged plan takes 12 s.
- From Codex: a sum of all waits for the Stop gate, `/antigravity:cancel` and `/antigravity:setup`.
- From Copilot: the README section "Differences from the Codex plugin" names the limit, because codex-plugin-cc has none.
- All three: the test uses a stand-in that says how long `taskkill` needs, so no test waits. One existing test checks the number 5000, and it changes on purpose.
- Dropped: no limit at all, as in codex-plugin-cc, because a `taskkill` that hangs would hold the command forever.
- Not in this ticket: copilot-plugin-cc has the same limit of 5 s.
- Seen while measuring: at 48 or more stops at the same time, Windows itself can refuse `taskkill` with `Quota violation`. That is a true failure, and the plugin reports it as one.
- Plan review: 1 round, last result Codex needs-attention, Copilot needs-attention, last round: https://github.com/tmathura/antigravity-plugin-cc/issues/95#issuecomment-8096076484. loop ended: no finding changed a requirement or a contract

Bug notes: .specify/bugs/095-allow-slow-taskkill/

***

**Comment** by `tmathura`, 2026-12-26T15:04:42Z, https://github.com/tmathura/antigravity-plugin-cc/issues/95#issuecomment-8096076484

Plan review round 1 (2026-12-26): Codex needs-attention, 2 findings; Copilot needs-attention, 1 finding

fixed: Codex: with 15 s, the Stop gate can pass the 900 s of its hook, because a cancel can wait for the state lock three times and not two. The limit is 12 s now, and the sum is 55 s of the 60 s that are left

fixed: Codex: the sum for setup left out the state lock when a flag turns the gate on or off. With 12 s, the sum is 117 s of 120 s

fixed: Copilot: `docs/operations.md` names only 5 seconds for a cancel. The sentence will say that this is about macOS and Linux, and name the time on Windows

rejected: Codex: add a test for the sum of the waits: other: it would only repeat the same numbers. A comment at the constant says what limits it

loop ended: no finding changed a requirement or a contract
