---
kind: "issue"
number: 41
title: "Resume a ticket from its real state on GitHub"
state: "closed"
state_reason: "completed"
labels: ["enhancement"]
author: "tmathura"
created_at: "2026-12-23T21:36:55Z"
closed_at: "2026-12-25T20:33:26Z"
url: "https://github.com/tmathura/antigravity-plugin-cc/issues/41"
headings: ["Problem","Expected behaviour","Solution requirements","Acceptance criteria","Plan comparison"]
---

# Issue #41: Resume a ticket from its real state on GitHub

Raw copy from GitHub. Do not edit: `npm run history -- export` rewrites this file.

***

**Body** by `tmathura`, 2026-12-23T21:36:55Z, https://github.com/tmathura/antigravity-plugin-cc/issues/41

## Problem

- "Input" and "Resume" (`.claude/skills/workflow-manual/SKILL.md:47-89`) never read the state of the issue and never look for a merged PR. A run that stops after the merge, but before the cleanup and the release run, cannot be resumed: a new run goes on as if the work were open. A run on a closed issue with no branch plans it again.
- The branch search lists local branches only (`:74`). A branch from another computer is missed, and the ticket starts again from `main`.
- Nothing compares the worktree with `origin/<branch>`. A commit from GitHub is seen only when the push is rejected.
- After a merge, nothing checks that the issue is closed.

tmathura/copilot-plugin-cc#191 and tmathura/copilot-plugin-cc#192 track these points there.

## Expected behaviour

- A run on a closed issue with no merged PR says so, stops and changes nothing.
- A run on a ticket whose PR has merged goes on with the cleanup, the pull, a release run that is due, and the report.
- The branch is found locally or on `origin`, by its number, and the worktree catches up before any work.

## Solution requirements

- Planning: Claude plan mode. No file under `plugins/antigravity/` changes, so this is not a release.
- The file and line numbers are those of commit `ec51735`. Earlier tickets can move the text, so find it by its section.
- Read the sister repo's version first, where there is one, and translate it. Keep what this repo changed for `agy`.
- Read the state of the issue and the ticket's PRs before the "Tickets" check and before a worktree is entered.
- Search `origin` with `git ls-remote --heads` for `feature/<n>-*` and `bugfix/<n>-*`. More than one match: stop and ask.
- After `git fetch origin`: only remote commits, `git merge --ff-only`; only local commits, keep them; both, stop and ask (Not done under `workflow-auto`).
- After a merge, check that the issue is closed. If it is open, close it with a comment that names the PR.
- Never do a release run twice. The release record decides.
- Say what `workflow-auto` does with a closed issue that has cleanup left.
- Run after #40 (same step).

## Acceptance criteria

- [x] A resume on a closed issue with no merged PR changes nothing.
- [x] A resume after a merge finishes the open parts and makes no worktree or branch.
- [x] A branch that is only on `origin` is reused, and a worktree behind it is brought forward.
- [x] A branch that differs on both sides stops and asks.
- [x] `npm test`, `npm run build`, `npm run check-version` and `claude plugin validate .` pass.


## Plan comparison

- All three (Codex, Copilot, Claude) agree: a run first reads the issue and the ticket's PRs from GitHub, a closed issue with no merged PR changes nothing, a merged PR goes on with the points after the merge, branches are also searched on `origin`, and the worktree catches up only by a fast-forward.
- From Codex: the points after a merge stay in Step 9, one text for a new merge and for a resume. `workflow-auto` still leaves a closed issue alone, and names `/workflow-manual <n>` for what is left. Copilot let `workflow-auto` finish it. Not taken, because the first way is smaller and the issue only asks to say what happens.
- Copilot also planned word tests for the texts. Not taken: such a test does not show that a rule works.
- Plan review: 2 rounds, last result needs-attention from both. Applied: a closed issue with no merged PR stops also when it has an open PR; a lookup that fails twice stops the run; the worktree and the local branch are cleaned up each on its own; a PR merged into another base stops the run; an issue that cannot be closed is named in the report. Rejected: Codex and Copilot: more than 1000 PRs: the repo has fewer than 100. Codex: the remote branch stays after a merge: the repo setting deletes it. Codex: a release run from another computer: release runs are done only on the owner's one system. Codex: more than 3 files: `workflow-auto` goes on. Codex: old packages after a fast-forward: Step 5 installs them each time. Codex: `workflow-auto` looks at releases before it looks at the closed ticket: as on `main`. Copilot: `npm run test:short` in place of `npm test`: it runs the same tests. loop ended: no finding changed a requirement or a contract
