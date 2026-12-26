---
kind: "issue"
number: 64
title: "End a review loop on approval only when no finding is left to fix"
state: "closed"
state_reason: "completed"
labels: ["bug"]
author: "tmathura"
created_at: "2026-12-23T23:43:45Z"
closed_at: "2026-12-24T00:08:32Z"
url: "https://github.com/tmathura/antigravity-plugin-cc/issues/64"
headings: ["Problem","Expected behaviour","Solution requirements","Acceptance criteria","Plan comparison"]
---

# Issue #64: End a review loop on approval only when no finding is left to fix

Raw copy from GitHub. Do not edit: `npm run history -- export` rewrites this file.

***

**Body** by `tmathura`, 2026-12-23T23:43:45Z, https://github.com/tmathura/antigravity-plugin-cc/issues/64

## Problem

- End condition 2 of a local review loop says only: "Every reviewer that ran says `approve`" (`.claude/skills/workflow-common/REVIEW-LOOP.md:48`).
- Codex or Copilot can say `approve` and still list a finding. Condition 2 then ends the loop, also when that finding is confirmed or unclear.
- Condition 2 is tested before condition 3. So the checks of condition 3 are skipped: a finding that changes a requirement or a contract, an unclear finding, a `not applied:` line, and a `HEAD` that moved.
- `code-review` does not have this gap. It counts as `approve` only when it has no finding left that is not rejected (`REVIEW-LOOP.md:165-166`).

The sister repo has the missing words since tmathura/copilot-plugin-cc#214 (ticket tmathura/copilot-plugin-cc#183). They were not taken over in #28.

## Expected behaviour

- A round in which every reviewer approves ends the loop by condition 2 only when no finding of the round is confirmed or unclear.
- A round with approvals and a confirmed finding goes on to condition 3, which decides if the loop ends.

## Solution requirements

- Planning: Claude plan mode. No file under `plugins/antigravity/` changes, so this is not a release.
- The line numbers are those of commit `19001d0`.
- `REVIEW-LOOP.md`, condition 2: use the sister repo's words: "Every reviewer that ran says `approve`, and no finding of the round is confirmed or unclear."
- `docs/development.md:53`: "when all three approve" becomes "when all three approve with no finding to fix".
- Change no other end condition, and add no round limit.

## Acceptance criteria

- [x] Condition 2 needs both: every reviewer approves, and no finding of the round is confirmed or unclear.
- [x] `docs/development.md` says the same as `REVIEW-LOOP.md`.
- [x] No other workflow file states the old rule.
- [x] `npm test`, `npm run build`, `npm run check-version` and `claude plugin validate .` pass.


## Plan comparison

- Codex, Copilot and Claude wrote blind plans on 2026-12-24. All three give the same root cause and the same two text edits, and leave the other end conditions as they are.
- No differences. Codex could not read the repo in its run, because the request named tools that it does not have. It planned from the issue text only.
- Copilot's first run failed, because it started a search tool that a read-only run does not allow. Its second run gave the plan.
- Plan review (Codex, Copilot): 1 round, both approve with no findings.
