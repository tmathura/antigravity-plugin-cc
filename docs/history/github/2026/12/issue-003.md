---
kind: "issue"
number: 3
title: "Add the base layout, version check, CI and test setup"
state: "closed"
state_reason: "completed"
labels: ["enhancement"]
author: "tmathura"
created_at: "2026-12-17T09:40:30Z"
closed_at: "2026-12-19T00:13:49Z"
url: "https://github.com/tmathura/antigravity-plugin-cc/issues/3"
headings: ["Problem","Expected behaviour","Solution requirements","Acceptance criteria","Plan comparison"]
---

# Issue #3: Add the base layout, version check, CI and test setup

Raw copy from GitHub. Do not edit: `npm run history -- export` rewrites this file.

***

**Body** by `tmathura`, 2026-12-17T09:40:30Z, https://github.com/tmathura/antigravity-plugin-cc/issues/3

## Problem

The repo has no plugin yet. Before runtime code can land, it needs the marketplace and plugin manifests, the license files, the upstream sync record, the version check, CI and the test setup.

Spec: `.specify/specs/002-antigravity-plugin-port/` (from #2). Upstream is openai/codex-plugin-cc at commit `db52e28f4d9ded852ab3942cea316258ae4ef346` (v1.0.6). Follow the porting rules in `tasks.md`: read each upstream file line by line, apply its rows in `call-site-map.md`, mark changed files, and list the ported files and the upstream commit in the PR. Code taken from copilot-plugin-cc lists the copilot commit too. Add this ticket's differences to the README section "Differences from the Codex plugin".

The tasks are `tasks.md` Phase 2, T007 to T020 (spec merged in #2).

## Expected behaviour

The repo is a valid Claude Code marketplace (`tmathura-antigravity`) with an empty `antigravity` plugin. The package, plugin and marketplace versions match, and a script checks it. CI runs the tests on Ubuntu, macOS and Windows. The tests have helpers and a fake `agy` CLI.

## Solution requirements

- `tasks.md` Phase 2, tasks T007 to T020. Where this list and the tasks differ, the tasks win (they were reviewed with the spec).
- `.claude-plugin/marketplace.json` (name `tmathura-antigravity`) and `plugins/antigravity/.claude-plugin/plugin.json`, version `0.1.0`.
- `plugins/antigravity/LICENSE`, `NOTICE` and `CHANGELOG.md`; root `NOTICE` "Changes" list.
- `package.json` scripts `bump-version`, `check-version` and `test`, and `package-lock.json`. No `build` yet: it comes with ticket #5 (T010, T039).
- Port `scripts/bump-version.mjs` and its test.
- Port `.github/workflows/pull-request-ci.yml` with an Ubuntu, macOS and Windows matrix and no CLI install.
- The rest of upstream `tests/helpers.mjs`, and `tests/fake-agy-fixture.mjs` (version and help only).
- `UPSTREAM.md` with the checked commit and the status format.
- README with the install commands and the section "Differences from the Codex plugin".
- Change the "Before the plugin exists" rule in `.claude/skills/workflow-common/REFERENCE.md` so that only `npm run build` waits for #5, and the references that it lists (T019).
- After the merge, the owner sets the ruleset "Protect main + Copilot review" on `main` with the three CI jobs.

## Acceptance criteria

- [x] `npm run check-version` passes, and fails when one manifest version differs (tested).
- [x] CI runs on Ubuntu, macOS and Windows.
- [x] `UPSTREAM.md` records commit `db52e28`.
- [x] `claude plugin validate .` and `npm test` pass.

## Plan comparison

Claude's plan is `tasks.md` Phase 2 (T007 to T020) of the port spec, reviewed with the spec in #2.
Codex and Copilot each wrote a blind plan from this issue alone.

**Where all three agree:** the marketplace `tmathura-antigravity` and the empty `antigravity`
plugin at `0.1.0`; `bump-version.mjs` and its test as copilot, with a test that `--check` fails on
one stale manifest; no `build` script until #5; copilot's `helpers.mjs` merged into the existing one
(`run()` with no shell) and `helpers.test.mjs`; a fake `agy` with `--version` and `login --status`
only, its behaviour set by an environment variable (both followed `tasks.md`, not this issue's
"version and help"); copilot's CI workflow with the three-OS matrix, pinned actions,
`persist-credentials: false` and no `agy` install; `.gitignore` needs no change; `UPSTREAM.md` at
`db52e28`; the README differences; T019's change to the "Before the plugin exists" rule.

**Where they differ, and what Claude took:**

- Copilot added `tests/fake-agy-fixture.test.mjs`, which runs the fake and checks each answer.
  Taken: the fake has no other user until #4 (T030), so without it a broken fake would pass CI. T014 now
  says so.
- Copilot saw that T017 puts the copilot PRs of research.md §8 in `UPSTREAM.md`, while
  `docs/development.md` "Sister repo" says `UPSTREAM.md` tracks only codex-plugin-cc. Taken: the
  copilot list is its own section, outside the upstream sync, and that doc sentence says so. T017
  now says so.
- Copilot suggested `npm install --package-lock-only`, which updates the lockfile without making
  `node_modules/`. Taken; T010 only asks for the lockfile to be updated.
- Codex noted that the existing `spec-review-page` tests need a Python in CI (one test fails in CI
  when there is none). The GitHub runners have Python 3 on all three systems, and copilot-plugin-cc
  runs the same test there, so no CI step is added. CI on this PR is the proof.
- Codex asked to check that the branch can be added as a marketplace (the Phase 2 checkpoint).
  Claude runs `claude plugin marketplace add` with a throwaway `CLAUDE_CONFIG_DIR`, so the owner's
  own Claude settings do not change.
- Claude also takes copilot's later fixture fixes at `5fef77a`: the npm-style `.cmd` wrapper on
  Windows that copilot's `resolveLauncher` reads (#4 ports it), and a `buildEnv` that drops the
  machine's sign-in variables, so a test never uses a real login.

**Plan review:** Codex and Copilot reviewed the merged plan in 18 rounds, until both approved. The confirmed findings are in `tasks.md` Phase 2 (T007 to T020), the matching rows of `plan.md` and `call-site-map.md`, and the dated entries in `spec.md` and `research.md` §8. Rejected: a stricter SemVer check and a bump that checks every file first (both change upstream behaviour), tests of a read-only manifest (not reliable on Windows or as root), and more inputs for rules that a test already covers.

Spec: .specify/specs/002-antigravity-plugin-port/
