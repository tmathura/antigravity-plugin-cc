---
kind: "issue"
number: 85
title: "Do not count a CodeRabbit thread reply as a review in the poll"
state: "closed"
state_reason: "completed"
labels: ["bug"]
author: "tmathura"
created_at: "2026-12-25T17:09:59Z"
closed_at: "2026-12-25T17:37:34Z"
url: "https://github.com/tmathura/antigravity-plugin-cc/issues/85"
headings: ["Problem","Expected behaviour","Solution requirements","Acceptance criteria","Plan comparison"]
---

# Issue #85: Do not count a CodeRabbit thread reply as a review in the poll

Raw copy from GitHub. Do not edit: `npm run history -- export` rewrites this file.

***

**Body** by `tmathura`, 2026-12-25T17:09:59Z, https://github.com/tmathura/antigravity-plugin-cc/issues/85

## Problem

`poll-reviews.mjs` says that CodeRabbit is done with a head as soon as a review by CodeRabbit names that head (`reviewedHead` in `.claude/skills/workflow-common/poll-reviews.mjs`). But GitHub also makes such a review when CodeRabbit only answers in a thread. That review has no text and is no review of the head.

Seen in PR #84 on 2026-12-25: CodeRabbit was rate limited on head `e313948` and had not reviewed it. A reply in a thread gave it a review with an empty body on that head, and the poll ended with `all reviewers done after 1 check(s)`. The run saw the rate limit in the check run and waited. The real review then had two findings. Without that look, the PR could be merged with no CodeRabbit review of its last head.

tmathura/copilot-plugin-cc#280 tracks the same bug there.

## Expected behaviour

The poll waits until CodeRabbit has reviewed the head. A reply in a thread does not end the wait.

## Solution requirements

- Planning: Claude plan mode. No file under `plugins/antigravity/` changes, so this is not a release.
- Read the sister repo's version first, where there is one, and translate it.
- Change `poll-reviews.mjs` and its header, and `reviewers/coderabbit.md` if its text no longer fits.
- A real CodeRabbit review of the head still ends the wait, also one whose findings are all in threads.

## Acceptance criteria

- [x] A CodeRabbit review that holds only replies in threads does not end the wait, with a test.
- [x] A real CodeRabbit review of the head ends the wait, with a test.
- [x] `npm test`, `npm run build`, `npm run check-version` and `claude plugin validate .` pass.


## Plan comparison

- All three (Codex, Copilot, Claude) agree: a CodeRabbit review with no text does not count as a review of the head. The review text is in the answer that the poll reads already, so there is no new GitHub call. The status and the check run still end the wait for a clean review. The header and `reviewers/coderabbit.md` say so.
- From Codex: a test with the order seen in PR #84 (a limited check run and an empty review, then the real review).
- Claude adds tests for a body with only spaces and for a null body.
- Sister repo: copilot-plugin-cc at `27a1915` has the same condition and no fix yet (tmathura/copilot-plugin-cc#280 is open), so there is nothing to translate.
- Plan review: 1 round, approve from Codex and needs-attention from Copilot. Applied: name the version of the sister repo that was read (Copilot). loop ended: no finding changed a requirement or a contract
