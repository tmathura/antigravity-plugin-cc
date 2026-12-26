---
kind: "issue"
number: 42
title: "Give resume a table of where each ticket state goes on"
state: "closed"
state_reason: "completed"
labels: ["enhancement"]
author: "tmathura"
created_at: "2026-12-23T21:36:57Z"
closed_at: "2026-12-26T03:27:11Z"
url: "https://github.com/tmathura/antigravity-plugin-cc/issues/42"
headings: ["Problem","Expected behaviour","Solution requirements","Plan comparison`.","Acceptance criteria","Plan comparison"]
---

# Issue #42: Give resume a table of where each ticket state goes on

Raw copy from GitHub. Do not edit: `npm run history -- export` rewrites this file.

***

**Body** by `tmathura`, 2026-12-23T21:36:57Z, https://github.com/tmathura/antigravity-plugin-cc/issues/42

## Problem

Resume only says to find where the run stopped "from `git status`, `git log origin/main..HEAD` and `gh pr view`" (`.claude/skills/workflow-manual/SKILL.md:78-79`). No rule says which state goes to which step, so each session guesses. For example, a `spec.md` with no `tasks.md` is planning that is not finished, and a round commit that is not pushed needs a push, not a new review of the whole branch.

tmathura/copilot-plugin-cc#193 tracks this there.

## Expected behaviour

Resume takes the first matching row of a table, and says in one line which row matched. A state with no row stops and asks. Under `workflow-auto` this is Not done.

## Solution requirements

- Planning: Claude plan mode. No file under `plugins/antigravity/` changes, so this is not a release.
- The file and line numbers are those of commit `ec51735`. Earlier tickets can move the text, so find it by its section.
- Read the sister repo's version first, where there is one, and translate it. Keep what this repo changed for `agy`.
- Put the table in `resume.md`, the file that #31 made.
- Planning rows: spec flow with no `tasks.md`; no clean `/speckit-analyze`; a plan review that has not ended; bug triage with no Constitution Check; plan mode with no `Scope change 2026-12-26: new work on a merged ticket that is reopened gets a new ticket. The table made plain that such work met its old plan, folder and PR (found in review round 3).

## Plan comparison`.
- Git rows: changes of the ticket that are not committed; commits not pushed, with and without a PR; a PR head equal to `HEAD` with an open loop; an ended loop; changes that nobody can place; and a worktree in which only the review page is not committed.
- Use the end line of #28 to see that a loop has ended.
- Never run `/speckit-specify` over an existing spec, or `/speckit-bug-assess` over an existing `assessment.md`.
- Keep the table to states that a normal stop can leave. The last row covers the rest.
- Run after #41 (same section).

## Acceptance criteria

- [x] Each planning mode and each git state above has a row with its step.
- [x] Resume names the row that matched.
- [x] A state with no row stops and asks.
- [x] A fresh start does not load the table.
- [x] `npm test`, `npm run build`, `npm run check-version` and `claude plugin validate .` pass.


## Plan comparison

- All three (Codex, Copilot, Claude) agree: one numbered table in `resume.md`, the first row that fits, one line that names the row and the step, a stop when no row fits, and "Not done" for that in `workflow-auto`. The table comes from claude-runway PR 169. Existing `spec.md` and `assessment.md` files are never written again by their skills.
- From Codex: the review page as the only change gets its own row before the row for other changes. A stop for changes that nobody can place comes before each row that acts.
- From Copilot: "no commit on the branch" becomes "no commit with work outside the planning folder", so that a branch with only planning files still gets its plan review.
- From Claude: a ticket that was held during planning or coding goes on after the owner's answer. So the row "Resume stops" in `workflow-auto` loses "changes in the worktree" and "plugin work with no planning notes", and the table decides.
- Dropped, from Codex and Copilot: a test that looks for the words of the table. It breaks when the text is reworded, and proves no behaviour. Each row is walked through by hand instead, and the states that `git` can show are tried in a scratch repo.
- Plan review: 1 round, last result Codex needs-attention, Copilot needs-attention. Applied from Codex: the stop for a file that nobody can place comes before the row for a merge; an approved plan that was only in the scratchpad is written again; a draft that the run made is marked ready before the PR review loop goes on; an upstream port with verdict `invalid` misses no bug file; an unfinished PR body or reply is finished first. Rejected: Copilot: run `npm test` and not `npm run test:short`: it is the same test run with a shorter report. loop ended: no finding changed a requirement or a contract
