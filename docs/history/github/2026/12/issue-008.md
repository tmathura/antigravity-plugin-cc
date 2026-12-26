---
kind: "issue"
number: 8
title: "Add the Stop-hook review gate and session hooks"
state: "closed"
state_reason: "completed"
labels: ["enhancement"]
author: "tmathura"
created_at: "2026-12-17T09:40:47Z"
closed_at: "2026-12-23T04:13:10Z"
url: "https://github.com/tmathura/antigravity-plugin-cc/issues/8"
headings: ["Problem","Expected behaviour","Solution requirements","Acceptance criteria","Notes from #4","Plan comparison"]
---

# Issue #8: Add the Stop-hook review gate and session hooks

Raw copy from GitHub. Do not edit: `npm run history -- export` rewrites this file.

***

**Body** by `tmathura`, 2026-12-17T09:40:47Z, https://github.com/tmathura/antigravity-plugin-cc/issues/8

## Problem

The optional Stop-hook review gate and the session hooks are not ported yet.

Spec: `.specify/specs/002-antigravity-plugin-port/` (from #2). Upstream is openai/codex-plugin-cc at commit `db52e28f4d9ded852ab3942cea316258ae4ef346` (v1.0.6). Follow the porting rules in `tasks.md`: read each upstream file line by line, apply its rows in `call-site-map.md`, mark changed files, and list the ported files and the upstream commit in the PR. Code taken from copilot-plugin-cc lists the copilot commit too. Add this ticket's differences to the README section "Differences from the Codex plugin".

The tasks are `tasks.md` Phase 7, T072 to T078 (spec merged in #2).

## Expected behaviour

The review gate and the session hooks work as upstream's do. The gate review is read-only.

## Solution requirements

- `tasks.md` Phase 7, tasks T072 to T078. Where this list and the tasks differ, the tasks win (they were reviewed with the spec).
- Port `hooks/hooks.json`, `session-lifecycle-hook.mjs`, `stop-review-gate-hook.mjs` and the gate prompt.
- The gate uses the same read-only review path as #6.

## Acceptance criteria

- [x] Tests cover the gate when it blocks a stop and when it lets Claude stop.
- [x] Tests cover a gate review that fails or times out.
- [x] `claude plugin validate .` and `npm test` pass.

## Notes from #4

Scope change, 2026-12-22: the review of #4 (PR #14) found these points, which this ticket must handle.

- The gate hook must read the state with `strict`, as copilot-plugin-cc does. Without it, a damaged state file looks like "no jobs".

## Plan comparison

Codex and Copilot each planned from the task alone.

- **Same in all three:** port the two hooks, `hooks.json` and the gate prompt from copilot-plugin-cc; start the companion's `task --json` with the gate's run id; read the state with `strict`; add a field to `getAgyAvailability` that marks a customization refusal; the time limits 5 s, 5 s and 900 s; tests with the fake `agy`.
- **Taken from Codex:** the measure of the message size and the text that names the context files stay in one place, `lib/antigravity.mjs`, and the hook uses them. `NOTICE` and `UPSTREAM.md` get their rows.
- **Different:** Codex and Copilot put the tests in `tests/runtime.test.mjs`. This plan puts them in new files of their own (`tests/runtime-gate.test.mjs` and `tests/runtime-session.test.mjs`), as copilot-plugin-cc does, because the tests of the other commands are in their own files too.

Spec: .specify/specs/002-antigravity-plugin-port/
