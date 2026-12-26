---
kind: "issue"
number: 9
title: "Release version 1.0.0"
state: "closed"
state_reason: "completed"
labels: ["enhancement"]
author: "tmathura"
created_at: "2026-12-17T09:40:50Z"
closed_at: "2026-12-23T05:18:15Z"
url: "https://github.com/tmathura/antigravity-plugin-cc/issues/9"
headings: ["Problem","Expected behaviour","Solution requirements","Acceptance criteria","Plan comparison"]
---

# Issue #9: Release version 1.0.0

Raw copy from GitHub. Do not edit: `npm run history -- export` rewrites this file.

***

**Body** by `tmathura`, 2026-12-17T09:40:50Z, https://github.com/tmathura/antigravity-plugin-cc/issues/9

## Problem

The plugin has no release yet.

Spec: `.specify/specs/002-antigravity-plugin-port/` (from #2). Upstream is openai/codex-plugin-cc at commit `db52e28f4d9ded852ab3942cea316258ae4ef346` (v1.0.6). Follow the porting rules in `tasks.md`: read each upstream file line by line, apply its rows in `call-site-map.md`, mark changed files, and list the ported files and the upstream commit in the PR. Code taken from copilot-plugin-cc lists the copilot commit too. Add this ticket's differences to the README section "Differences from the Codex plugin".

The tasks are `tasks.md` Phase 8, T079 to T085 (spec merged in #2).

## Expected behaviour

Version 1.0.0 is published after a release run on the owner's system, as the constitution (Principle VI) asks.

## Solution requirements

- `tasks.md` Phase 8, tasks T079 to T085. Where this list and the tasks differ, the tasks win (they were reviewed with the spec).
- Raise the version to 1.0.0 with `npm run bump-version -- 1.0.0`, add the `CHANGELOG.md` entry, and finish the README and the plugin docs (`docs/architecture.md`, `docs/configuration.md`, `docs/operations.md`).
- Fill in step 3a of the release run in `.claude/skills/workflow-common/RELEASE.md` (a review that tries a write while the user's `agy` settings allow everything) with the command that the port spec proved.
- Remove the "Before the first release" rule in `.claude/skills/workflow-common/REFERENCE.md` and the references that it lists.
- After the merge, do the release run in `.claude/skills/workflow-common/RELEASE.md` and publish `v1.0.0` ("Initial Release") only if it passes.

## Acceptance criteria

- [x] The release run table is a comment on the merged PR, with every step passed.
- [x] The GitHub release `v1.0.0` points to the merge commit.
- [x] `claude plugin validate .` and `npm test` pass.

## Plan comparison

Codex and Copilot each planned from the task alone.

- **Same in all three:** no change of the plugin's code; the version by `npm run bump-version`; the README with every command and its flags; a new `docs/architecture.md`; a check of `UPSTREAM.md` and both `NOTICE` files; one row in `RELEASE.md` for each check of `quickstart.md`; the "Before the first release" rule goes; the release run on the merge commit, then the release.
- **Taken from Codex:** the row for the CI run on the merge commit stays in the table, next to the rows from `quickstart.md`.
- **Taken from Copilot:** the root `NOTICE` also lists the docs that come from copilot-plugin-cc.
- **Only in this plan:** the whole release run is done once on the branch before the merge, as a rehearsal that writes no record. A version whose release run fails on the merge commit gets no release, and its number is not used again, so a defect must show up before.

Spec: .specify/specs/002-antigravity-plugin-port/
