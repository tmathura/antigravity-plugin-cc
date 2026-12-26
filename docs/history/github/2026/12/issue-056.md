---
kind: "issue"
number: 56
title: "Tick the acceptance criteria when a ticket is done"
state: "closed"
state_reason: "completed"
labels: ["enhancement"]
author: "tmathura"
created_at: "2026-12-23T21:37:38Z"
closed_at: "2026-12-26T08:00:24Z"
url: "https://github.com/tmathura/antigravity-plugin-cc/issues/56"
headings: ["Problem","Expected behaviour","Solution requirements","Acceptance criteria","Plan comparison"]
---

# Issue #56: Tick the acceptance criteria when a ticket is done

Raw copy from GitHub. Do not edit: `npm run history -- export` rewrites this file.

***

**Body** by `tmathura`, 2026-12-23T21:37:38Z, https://github.com/tmathura/antigravity-plugin-cc/issues/56

## Problem

- `docs/development.md:130` says "Do not tick the acceptance boxes", so a closed issue does not show which criteria were met.
- The readiness check of Step 9 (`.claude/skills/workflow-manual/SKILL.md:241-254`) does not look at the criteria, at open tasks in `tasks.md`, or at the results in `fix.md` and `test.md`.
- When the plan review changes a criterion, the issue is not updated.

tmathura/copilot-plugin-cc#109 tracks this there.

## Expected behaviour

- A PR is ready only when each criterion is met, or is recorded as not met with its reason.
- After the merge, each met criterion is ticked. A criterion that was not met stays open, with a comment that says why.

## Solution requirements

- Planning: Claude plan mode. No file under `plugins/antigravity/` changes, so this is not a release.
- The file and line numbers are those of commit `ec51735`. Earlier tickets can move the text, so find it by its section.
- Read the sister repo's version first, where there is one, and translate it. Keep what this repo changed for `agy`.
- Also not ready: an open task in `tasks.md`; a `fix.md` that is `partial` or `not-applied`; a `test.md` that is not `verified`, unless the PR body gives the reason; an open issue that the ticket depends on.
- When the plan review ends, or a later round changes a criterion or the scope, update the issue to match.
- Edit only the `- [ ]` lines under `## Acceptance criteria`. Stop when the body cannot be read or is empty. A second run changes nothing.
- An issue closed as duplicate, invalid or not planned keeps its boxes open.
- Tick the boxes of the issues that are closed already (#1 to #9, #15, #16, #20 and #26) from what their merged PRs show. Leave a box open when the PR does not show it, and say why in one comment.
- Run after #41 and #51 (same steps).

## Acceptance criteria

- [x] `docs/development.md` says when to tick a box and when to leave it.
- [x] Step 9 checks the criteria and the planning files before the merge question, and ticks the boxes after the merge.
- [x] Each closed issue follows the rule.
- [x] `npm test`, `npm run build`, `npm run check-version` and `claude plugin validate .` pass.


## Plan comparison

- All three (Codex, Copilot, Claude) agree: `docs/development.md` gets the rule for ticking; Step 9 checks the criteria, `tasks.md`, `fix.md`, `test.md` and the issues that the ticket depends on, before the question and again at the merge; the PR body holds the reason for a criterion that is not met; the issue is changed when the plan review changes a criterion; the boxes are ticked after the merge, with one comment for the open ones; a second run changes nothing; the closed issues are done in the same way.
- Different: Claude's first plan had a small script with tests for the box edit. Dropped, as Codex and Copilot say: it is a small edit that runs once for each ticket, and a `diff` shows that only box lines changed.
- From Codex: a resume of a merged ticket ticks the boxes too, and the ticket draft is changed when there is no issue yet.
- Plan review: 1 round, last result Codex needs-attention, Copilot needs-attention. Applied from both: the live issue body is read again just before the write. Applied from Codex: the checks of `fix.md`, `test.md` and `tasks.md` hold only for a ticket that has them; the body that goes into the merge is checked for the criteria; the comment is looked up on all pages. Applied from Copilot: a rewrite of the PR body keeps the `Not met:` lines; an issue closed as not planned is left alone on a resume. Rejected: Codex: a reason in the PR is enough for a criterion that is not met: by design: less scope needs the owner's answer since #51; five files: wrong: the limit is only for a manual run. loop ended: no finding changed a requirement or a contract
