---
kind: "issue"
number: 59
title: "Post each plan review round as a comment on the issue"
state: "closed"
state_reason: "completed"
labels: ["enhancement"]
author: "tmathura"
created_at: "2026-12-23T21:37:46Z"
closed_at: "2026-12-26T09:40:09Z"
url: "https://github.com/tmathura/antigravity-plugin-cc/issues/59"
headings: ["Problem","Expected behaviour","Solution requirements","Acceptance criteria","Plan comparison"]
---

# Issue #59: Post each plan review round as a comment on the issue

Raw copy from GitHub. Do not edit: `npm run history -- export` rewrites this file.

***

**Body** by `tmathura`, 2026-12-23T21:37:46Z, https://github.com/tmathura/antigravity-plugin-cc/issues/59

## Problem

The rounds of a plan review are only in the scratchpad of the session until the first commit. A new session, or a session on another computer, cannot see which findings were rejected and why, so the reviewers raise them again. `## Plan comparison` gives only a short result.

tmathura/copilot-plugin-cc#181 asks for this as one part of a larger record file. tmathura/claude-runway#92 takes this part only, as this ticket does.

## Expected behaviour

Each plan review round is a comment on the issue. A resumed plan review goes on from these comments.

## Solution requirements

- Planning: Claude plan mode. No file under `plugins/antigravity/` changes, so this is not a release.
- The file and line numbers are those of commit `ec51735`. Earlier tickets can move the text, so find it by its section.
- Read the sister repo's version first, where there is one, and translate it. Keep what this repo changed for `agy`.
- Optional: useful when a plan review is stopped and resumed. No other ticket needs it.
- One comment for each round, in the form of #46.
- Rounds that ran before the issue exists are posted together when it exists.
- A resume takes the round number and the rejected findings from the comments of the owner's login only.
- Check each comment with the rules of #47 before it is posted.
- A comment never starts with `decision:`.
- Make no `review-rounds.md` file. The issue, the commits and the PR body hold the record.
- Depends on #46
- Depends on #47

## Acceptance criteria

- [x] Each plan review round has its comment.
- [x] A resumed plan review goes on with the next number and gives the reviewers the rejected findings.
- [x] A comment from another login is ignored.
- [x] `npm test`, `npm run build`, `npm run check-version` and `claude plugin validate .` pass.


## Plan comparison

- All three (Codex, Copilot, Claude) agree: one comment on the issue for each plan review round, in the form of a code review round; only comments of the owner's login count; the next number and the rejected findings come from them; the check of the text comes before each post; no `review-rounds.md`.
- From Codex: rounds from before the issue are posted as separate comments, in order, and a retry posts only the missing ones. Claude had one comment for all of them.
- From Codex: a round that stopped in the middle is posted too, and Step 9 reads its open findings.
- From Copilot: `docs/development.md` says it too.
- Dropped, from Copilot: a script with tests that reads the comments. One `gh api` call with a filter does it, and this ticket is optional.
- Source: tmathura/claude-runway did the same on 2026-12-26 (PR 189 there, commit 82519ce), after this plan was reviewed. The decisions here stay. The text is translated from there, and the PR lists the differences.
- Plan review: 1 round, Codex needs-attention, Copilot approve, last round: https://github.com/tmathura/antigravity-plugin-cc/issues/59#issuecomment-8089169416. loop ended: no finding changed a requirement or a contract

***

**Comment** by `tmathura`, 2026-12-26T08:57:25Z, https://github.com/tmathura/antigravity-plugin-cc/issues/59#issuecomment-8089169416

Plan review round 1 (2026-12-26): Codex needs-attention, 5 findings; Copilot approve, 0 findings

fixed: Codex: before the issue exists, the plan does not say where the round number and the rejected findings come from

fixed: Codex: a second try after a lost answer can post the same round twice

fixed: Codex: the owner is the owner of the repo, not the account that is logged in

fixed: Codex: the row for a resumed plan review comes with #42

rejected: Codex: a stop between the creation of the issue and its last queued comment: rare case: the plan review has ended by then and its result is in the issue, so only the history of rejected findings can be incomplete

loop ended: no finding changed a requirement or a contract
