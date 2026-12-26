---
kind: "issue"
number: 86
title: "Skip a rate-limited CodeRabbit in the PR review loop"
state: "closed"
state_reason: "completed"
labels: ["enhancement"]
author: "tmathura"
created_at: "2026-12-25T17:17:39Z"
closed_at: "2026-12-25T18:15:34Z"
url: "https://github.com/tmathura/antigravity-plugin-cc/issues/86"
headings: ["Problem","Expected behaviour","Solution requirements","Acceptance criteria","Plan comparison"]
---

# Issue #86: Skip a rate-limited CodeRabbit in the PR review loop

Raw copy from GitHub. Do not edit: `npm run history -- export` rewrites this file.

***

**Body** by `tmathura`, 2026-12-25T17:17:39Z, https://github.com/tmathura/antigravity-plugin-cc/issues/86

## Problem

When CodeRabbit reaches its review limit, the PR review loop waits until the limit resets (`.claude/skills/workflow-common/reviewers/coderabbit.md`, "Wait and try again"). The plan gives one included review per hour, and each push to a PR needs one. On PR #84 the run waited 20 minutes for the first head and 48 minutes for the second one.

The owner's rule is to skip a limited CodeRabbit. tmathura/claude-runway has this rule since tmathura/claude-runway#101 (PR tmathura/claude-runway#118, commit `0e2970c`). It was not taken over here. The poll here has `--no-copilot`, but no option to leave CodeRabbit out.

## Expected behaviour

A limited CodeRabbit does not hold a PR, as long as Copilot reviews the head. The PR body names it as not available.

## Solution requirements

- Planning: Claude plan mode. No file under `plugins/antigravity/` changes, so this is not a release.
- Read the text and the code of claude-runway first, and translate them. Keep what this repo changed.
- Add `--no-coderabbit` to `poll-reviews.mjs`, in the way `--no-copilot` works. The check for a dropped Copilot request stays on. The two options together are bad arguments, because the poll would then wait for nobody.
- `reviewers/coderabbit.md` says how a limit is seen (the `CodeRabbit` check run on the head), when CodeRabbit is skipped, and what its skip record is.
- When Copilot is not available for the head, CodeRabbit is not skipped: the run waits for the limit to end.
- Change each other text that says to wait for the limit: the CodeRabbit row in `REFERENCE.md`, and "Reviews" in `workflow-auto/SKILL.md`.

## Acceptance criteria

- [x] A test covers `--no-coderabbit`: the poll ends with exit 0 when Copilot has reviewed the head and CodeRabbit is limited.
- [x] A test covers a dropped Copilot request with `--no-coderabbit` (exit 4), and both options together (exit 2).
- [x] The reviewer file, `REFERENCE.md` and `workflow-auto` give the same rule.
- [x] `npm test`, `npm run build`, `npm run check-version` and `claude plugin validate .` pass.


## Plan comparison

- All three (Codex, Copilot, Claude) agree: translate the change of claude-runway (commit `0e2970c`). The poll gets `--no-coderabbit`, refuses it next to `--no-copilot`, and does not read what only CodeRabbit's rule uses. The workflow reads CodeRabbit's check run on the head before the poll, skips a limited one while Copilot reviews the head, and names it in the PR body. Without Copilot, it waits for the limit.
- All three also keep the decision in the workflow and not in the poll, because the run has to write and take back the record in the PR body.
- From Codex: `--no-coderabbit` stays on the poll after Copilot is asked again, next to `--requested-at`.
- Plan review: 1 round, approve from Copilot and needs-attention from Codex. Applied, all from Codex: wait only when the limit still holds, counted from the check run; a CodeRabbit that the owner marked unavailable stays so; a poll that times out with only a limited CodeRabbit pending goes on to the reviews; the timeout row of `workflow-auto` checks for a limit first; a test for a dropped re-trigger with both flags. loop ended: no finding changed a requirement or a contract

***

**Comment** by `tmathura`, 2026-12-25T17:18:22Z, https://github.com/tmathura/antigravity-plugin-cc/issues/86#issuecomment-8072093724

Closed: the owner wants to skip a rate-limited CodeRabbit only in the current session, not as a rule of the workflow.

***

**Comment** by `tmathura`, 2026-12-25T17:21:59Z, https://github.com/tmathura/antigravity-plugin-cc/issues/86#issuecomment-8072163991

Reopened: the owner wants this ticket, like tmathura/claude-runway#101. The earlier close was a misunderstanding.
