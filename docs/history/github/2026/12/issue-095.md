---
kind: "issue"
number: 95
title: "Do not report a slow taskkill as a failed stop on Windows"
state: "open"
state_reason: null
labels: ["bug"]
author: "tmathura"
created_at: "2026-12-25T22:10:29Z"
closed_at: null
url: "https://github.com/tmathura/antigravity-plugin-cc/issues/95"
headings: ["Problem","Expected behaviour","Solution requirements","Acceptance criteria"]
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

- [ ] A `taskkill` that needs more than 5 s and then works counts as a stop, with a test that does not wait that long.
- [ ] A `taskkill` that hangs still ends with the clear error, with a test.
- [ ] The `SessionEnd` cleanup still ends inside its budget.
- [ ] The full test suite passes 5 runs in a row on the owner's Windows PC.
- [ ] `npm test`, `npm run build`, `npm run check-version` and `claude plugin validate .` pass.
