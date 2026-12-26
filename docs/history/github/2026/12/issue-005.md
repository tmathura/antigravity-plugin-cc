---
kind: "issue"
number: 5
title: "Add the agy adapter and /antigravity:setup"
state: "closed"
state_reason: "completed"
labels: ["enhancement"]
author: "tmathura"
created_at: "2026-12-17T09:40:37Z"
closed_at: "2026-12-22T23:30:40Z"
url: "https://github.com/tmathura/antigravity-plugin-cc/issues/5"
headings: ["Problem","Expected behaviour","Solution requirements","Acceptance criteria","Notes from #4","Plan comparison","Plan","Handoff"]
---

# Issue #5: Add the agy adapter and /antigravity:setup

Raw copy from GitHub. Do not edit: `npm run history -- export` rewrites this file.

***

**Body** by `tmathura`, 2026-12-17T09:40:37Z, https://github.com/tmathura/antigravity-plugin-cc/issues/5

## Problem

No module calls `agy` yet, and users cannot check that the CLI is ready.

Spec: `.specify/specs/002-antigravity-plugin-port/` (from #2). Upstream is openai/codex-plugin-cc at commit `db52e28f4d9ded852ab3942cea316258ae4ef346` (v1.0.6). Follow the porting rules in `tasks.md`: read each upstream file line by line, apply its rows in `call-site-map.md`, mark changed files, and list the ported files and the upstream commit in the PR. Code taken from copilot-plugin-cc lists the copilot commit too. Add this ticket's differences to the README section "Differences from the Codex plugin".

The tasks are `tasks.md` Phase 4, T033 to T047 (spec merged in #2).

## Expected behaviour

`scripts/lib/antigravity.mjs` is the one adapter for every `agy` call (Principle III). `/antigravity:setup` says whether `agy` is installed, supported and signed in.

## Solution requirements

- `tasks.md` Phase 4, tasks T033 to T047. Where this list and the tasks differ, the tasks win (they were reviewed with the spec).
- The adapter builds every `agy` argument and setting, and sets the mode and permission rules on every call (Principle IV). It never passes `--dangerously-skip-permissions` or `--mode auto`.
- The adapter reads the run status, the permission mode and refused-tool notices, not only the exit code.
- Port `commands/setup.md` and the `setup` subcommand of the companion.
- `setup` gives a clear error for a missing CLI, an unsupported version and no sign-in.
- Extend the fake `agy` CLI for these cases.

## Acceptance criteria

- [x] Tests cover a missing CLI, an unsupported version, no sign-in, broken or cut-off JSON, a non-zero exit, a refused tool with exit 0, and a timeout.
- [x] Tests prove that no call passes `--dangerously-skip-permissions` or `--mode auto`.
- [x] Tests cover arguments with spaces and shell characters.
- [x] `claude plugin validate .` and `npm test` pass.

## Notes from #4

Scope change, 2026-12-22: the review of #4 (PR #14) found these points, which this ticket must handle.

- When `agy` starts, its pid cannot be saved and it cannot be stopped, the adapter must throw an error with `agyStillRunning: true` and `agyPid`, so the failed job keeps the pid.

## Plan comparison

Codex, Copilot and Claude each planned this ticket on their own (2026-12-22).

- **Agree:** the reviewed spec is the plan. `print-mode.mjs` holds the process and the event stream, `antigravity.mjs` alone builds arguments, settings and permissions, and the companion gets only `setup`. Start from copilot-plugin-cc's `prompt-mode.mjs`, `copilot.mjs` and setup code. Reuse `guardAgyStart`, `renderSetupReport`, `ensureRunDir`, `ensureAgyHomeDir` and `replaceApiKey` from #4. Add the type check, and take out the "build waits for #5" exception.
- **Differ:** Copilot also names the `NOTICE` files and `UPSTREAM.md`. Codex also names the point from #4: a run whose pid cannot be saved and that cannot be stopped keeps `agyPid` and its run folder.
- **Rejected:** calling `agy --version` and `agy login --status` straight from setup (Copilot named it as the simpler option and rejected it too). It would skip the settings, the customization check and the time limits.
- **Taken into the plan:** the `NOTICE` and `UPSTREAM.md` updates, and a test for a failed pid save together with a failed stop.

## Plan

`tasks.md` T033 to T047 is the plan. Where a line below is shorter than a task, the task wins.

1. **Fake `agy` first (T033).** Extend `tests/fake-agy-fixture.mjs` with the stream-JSON print mode and every failure mode in T033. The existing tests of the fake stay as they are.
2. **Transport (T034, T038).** `print-mode.mjs` starts from copilot's `prompt-mode.mjs`. Changes: nested events; the stdin message goes out only after `onInit` passes; a strict event check (unknown type, missing payload, early or repeated events); a 60 s wait for `init`; a run timer that fails the run also after `result` (a failed `result` with no `init` ends both limits, so that `agy`'s own error is shown); `runShortCommand` names a failed stop. It holds no `agy` argument and no policy.
3. **Adapter (T035, T036a, T036, T040).** `antigravity.mjs` alone builds arguments, settings files, agent files, the environment and the working folder for the three profiles. It holds the version check, the sign-in routes, the customization check, `checkInit`, `checkStep`, `checkResult` and the start order of `contracts/agy-cli-usage.md`. It reuses `resolveLauncher`, `terminateProcessTree`, `ensureRunDir`, `ensureAgyHomeDir`, `assertPluginDataPlacement`, `writeFileAtomic`, `replaceApiKey` and `guardAgyStart`. Review, task and resume functions stay for #6 and #7. The profiles and `runPrintModeTurn` come now, because the tasks test them now.
4. **Failed start (note from #4).** When the pid cannot be saved and the stop fails too, the adapter throws an error with `agyStillRunning: true` and `agyPid`, and the run folder stays. A test runs this through `runTrackedJob` and checks that the job keeps the pid and `runDir`. When the failed stop says that `agy` itself has ended and only its children are left, the job keeps no pid (Codex plan review, 2026-12-22).
5. **Companion (T037, T041).** `antigravity-companion.mjs` has `setup` (with `--json`, `--enable-review-gate`, `--disable-review-gate`), usage and the shared helpers. An unknown subcommand is an error.
6. **Command, skill, docs (T042 to T044, T046).** `commands/setup.md`, the runtime skill, `docs/configuration.md`, the README differences, `NOTICE` and `UPSTREAM.md`.
7. **Type check (T039).** `print-mode-protocol.d.ts`, `tsconfig.print-mode.json`, the `build` script, the two dev dependencies, the CI step, and removal of the "build waits for #5" exception in three files.
8. **Checks (T047).** `npm run build`, `npm test`, `npm run check-version`, `claude plugin validate .`.
9. **Real `agy` (T045).** Runs last, in a throwaway repo. The PR is not merged before T045 has run.

## Handoff

State on 2026-12-22. The work moves to another machine, because the first one has no `agy`.

**Done:** the blind plans, the comparison and the plan above. Copilot approved the plan with no findings.

**Not done:**

- Codex reviewed the plan on 2026-12-22. Its confirmed findings are in `tasks.md` (T034 to T036a) and the contracts. Both reviewers look at the changed plan again.
- No code, no commit and no branch on GitHub. Start from `main` (`56e53c0` or later). Planning mode: Spec Kit spec flow. The spec folder below exists, so do not make a new one, and do not run the blind plan again.

**The machine needs:**

- `agy` 1.6.0 or later, signed in with `agy login`. Check with `agy --version` and `agy login --status`.
- The tools in `.claude/skills/workflow-common/REFERENCE.md` ("Shell and paths"), and `gh` signed in as the repo owner.
- The Codex and Copilot plugins for Claude Code. Both `setup --json` checks must say ready. The install commands are in `REVIEW-LOOP.md`.
- The source to port from: codex-plugin-cc at `db52e28f4d9ded852ab3942cea316258ae4ef346` and copilot-plugin-cc at `5fef77a4a24506682e969518bd4cea6de2d603ed`. The `main` branch of copilot-plugin-cc is newer, so check out that commit.

**Start with** `/workflow-manual 5` for this ticket, or `/workflow-auto` for all open tickets.

**Owner decisions that still apply:**

- **macOS CI:** GitHub has too few macOS machines ([discussion](https://github.com/orgs/community/discussions/211885)). A `CI (macos-latest)` job that was cancelled with no steps is not a failure: restart it with `gh run rerun --job <id>`. While the shortage lasts, a PR may merge without it with `gh pr merge --admin`, only when every other check, review and thread is done, and the PR says so. A macOS job that ran and failed is a real failure.
- **Ruleset:** the check stays required in "Protect main + Copilot review". The repository admin role is on its bypass list, for pull requests only. Take it off when macOS machines work again, or when the port is finished.
- **CodeRabbit:** when it has no reviews left, go on without it, as long as Copilot reviews the PR. Say so in the PR. This wins over the wait in `PR-REVIEW-LOOP.md`.

**Still open from #4:** the macOS job of [the CI run on `main`](https://github.com/tmathura/antigravity-plugin-cc/actions/runs/51092156848). Linux and Windows passed.

**Order of the tickets:** #5, #15, #6, #7, #16, #8, #9. The review of #4 added its open points to #5, #6, #7 and #8 ("Notes from #4").

Spec: .specify/specs/002-antigravity-plugin-port/
