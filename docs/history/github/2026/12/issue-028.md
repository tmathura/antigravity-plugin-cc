---
kind: "issue"
number: 28
title: "End a review loop when no finding changes a requirement or a contract"
state: "closed"
state_reason: "completed"
labels: ["enhancement"]
author: "tmathura"
created_at: "2026-12-23T21:36:18Z"
closed_at: "2026-12-23T23:07:52Z"
url: "https://github.com/tmathura/antigravity-plugin-cc/issues/28"
headings: ["Problem","Expected behaviour","Solution requirements","Acceptance criteria","Plan comparison"]
---

# Issue #28: End a review loop when no finding changes a requirement or a contract

Raw copy from GitHub. Do not edit: `npm run history -- export` rewrites this file.

***

**Body** by `tmathura`, 2026-12-23T21:36:18Z, https://github.com/tmathura/antigravity-plugin-cc/issues/28

## Problem

- A local review loop ends only when every reviewer approves, or when every finding left was rejected before (`.claude/skills/workflow-common/REVIEW-LOOP.md:45-48`). Each fix gives the reviewers new text, so small findings keep a loop open.
- The limit is 10 rounds (`REVIEW-LOOP.md:50-53`), and `workflow-auto` has no limit: "One more round. There is no cap" (`.claude/skills/workflow-auto/SKILL.md:138`).
- Ticket #4 took 18 review rounds, and the plan of #5 took 68.
- Nothing tells the check of findings to reject a rare case (`.claude/skills/workflow-common/REFERENCE.md:200-222`).

tmathura/copilot-plugin-cc#183 added the end rule there.

## Expected behaviour

- A local loop ends when a round has no unclear finding, and no confirmed finding changes a requirement, an acceptance criterion, a decision, the scope, a published contract or an output shape.
- A finding on a rare case is rejected with one line of reason.

## Solution requirements

- Planning: Claude plan mode. No file under `plugins/antigravity/` changes, so this is not a release.
- The file and line numbers are those of commit `ec51735`. Earlier tickets can move the text, so find it by its section.
- Read the sister repo's version first, where there is one, and translate it. Keep what this repo changed for `agy`.
- `REVIEW-LOOP.md`: give the end conditions in this order: (1) each finding of the round was rejected before and is rejected again; (2) every reviewer that ran approves; (3) no finding of the round changes a requirement or a contract. Test condition 3 after the round's fixes and checks.
- A finding that shows that the code breaks a requirement or a contract counts as such a change. A fix that only adds a test or corrects wording does not.
- Condition 3 is not true when a ready reviewer gave no report, when a finding was left unapplied, or when `HEAD` moved during the round.
- It covers the plan review, the code review round, and the local round inside a PR review loop round (`PR-REVIEW-LOOP.md:62-67`). The bot reviews of the PR and CI must still finish.
- Do not add a round limit. The existing limits and the "no cap" rule of `workflow-auto` stay as they are; the end rule above is what ends a loop sooner.
- `workflow-manual` asks **End the loop here (Recommended)** / **Run one more round**. `workflow-auto` ends the loop and lists the round's findings under "To verify". Add a row for this end rule, and keep the round limit row at `:138` as it is.
- A fix that changes a test that `origin/main` has is never applied by this rule. It is asked, and under `workflow-auto` it is Not done.
- A confirmed or unclear finding that is skipped gets the line `not applied: <reviewer>: <finding>: <reason>` in the round's record.
- The record of the last round ends with `loop ended: no finding changed a requirement or a contract`. For a code review round, a line `reviewed head: <sha>` comes before it, and the end line counts only when that head is the parent of the round commit. A resume does not open an ended loop again.
- "Checking review findings": fix a finding only when it can happen in normal use, loses data, is a security problem, or breaks something that the ticket asks for. Reject any other rare case with one line of reason, and add no code, option or test for it.
- Remove the "Later rounds take substance only (from round 3 on)" rule (`REVIEW-LOOP.md:154-161`) and the words that point to it (`REFERENCE.md:212-213`).
- Update `docs/development.md:47-53`.

## Acceptance criteria

- [x] The three end conditions and the cases in which condition 3 is not true are in `REVIEW-LOOP.md`.
- [x] No round limit is added or changed.
- [x] The end line and the `not applied:` line are defined, and a resume reads the end line.
- [x] A fix that changes an existing test is asked, or holds the ticket.
- [x] The rare-case rule is in "Checking review findings", and the "from round 3 on" rule is gone.
- [x] `npm test`, `npm run build`, `npm run check-version` and `claude plugin validate .` pass.


## Plan comparison

- **Plans:** Claude, Codex and Copilot. Copilot's first call failed, because it started a tool named `rg`, which a read-only run does not allow. The second call, with a prompt that names the allowed tools, worked.
- **Agree:** the rule is workflow text only, with no script, because it is a judgement. `REVIEW-LOOP.md` holds it once, and the other files point to it. The end lines go in the records that a round already has. All limits stay.
- **Differ:** Codex adds one test that the collector leaves the new record lines out. Copilot adds a new test file that matches the policy text. Claude's first draft had the collector test too.
- **Taken:** the collector test. The test that matches policy text is left out, because it checks wording and no behaviour.
- **Left out from the sister repo's version (copilot-plugin-cc PR #214):** the `head moved:` line and the check for changes in the round commit that no finding explains. This ticket asks for neither.
- **Plan review (Codex, Copilot):** 4 rounds. Copilot approves. Codex's last round left two small wording points, which were applied, and two points that were rejected: "Edit first" after a plan review is a choice of the owner that exists today, and an interrupted build of the review page is a rare case that this ticket does not ask about.
