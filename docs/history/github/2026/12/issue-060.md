---
kind: "issue"
number: 60
title: "Let workflow-auto start from a new task text"
state: "closed"
state_reason: "completed"
labels: ["enhancement"]
author: "tmathura"
created_at: "2026-12-23T21:37:49Z"
closed_at: "2026-12-26T10:55:09Z"
url: "https://github.com/tmathura/antigravity-plugin-cc/issues/60"
headings: ["Problem","Expected behaviour","Solution requirements","Acceptance criteria","Plan comparison"]
---

# Issue #60: Let workflow-auto start from a new task text

Raw copy from GitHub. Do not edit: `npm run history -- export` rewrites this file.

***

**Body** by `tmathura`, 2026-12-23T21:37:49Z, https://github.com/tmathura/antigravity-plugin-cc/issues/60

## Problem

`/workflow-auto` takes only an issue number or nothing (`.claude/skills/workflow-auto/SKILL.md:22-29`). To run a new idea without questions, the owner must first write the issue, or run Step 1 of `/workflow-manual`.

tmathura/copilot-plugin-cc#196 tracks this there.

## Expected behaviour

`/workflow-auto new <task text>` plans the task, creates the issue with `workflow-ticket`, and runs it as one ticket. The report lists the plan and the draft that the run approved under "To verify".

## Solution requirements

- Planning: Claude plan mode. No file under `plugins/antigravity/` changes, so this is not a release.
- The file and line numbers are those of commit `ec51735`. Earlier tickets can move the text, so find it by its section.
- Read the sister repo's version first, where there is one, and translate it. Keep what this repo changed for `agy`.
- Optional: this saves the owner one step. No other ticket needs it.
- Say how the form differs from the instructions of #52 and from `--ask-merge`.
- The Step 1 row of the table (`:128`) gives the answers to the plan question and the draft question.
- The readiness check of the local reviewers runs before an issue is made.
- `new` with no text stops before anything is done. A stop before the issue exists puts the task and the question under "Not done".
- A task text that leaves a requirement open holds, as #51 says.
- Update `docs/development.md`, the `description` and the `argument-hint`.
- Depends on #52

## Acceptance criteria

- [x] `/workflow-auto new <text>` makes and runs one issue, and lists the approvals under "To verify".
- [x] `/workflow-auto new` with no text stops with a message.
- [x] `--ask-merge` still works with it.
- [x] `npm test`, `npm run build`, `npm run check-version` and `claude plugin validate .` pass.


## Plan comparison

- All three (Codex, Copilot, Claude) agree: `new <task text>` is a one-ticket run that uses Step 1 of `workflow-manual`; `new` with no text stops first; the login and the local reviewers are checked before an issue is made; both approvals go under "To verify"; a stop before the issue exists goes under "Not done" and posts nothing; `--ask-merge` keeps its meaning.
- Different: Codex puts `--ask-merge` after the text. Taken: right after `new`, and a flag in or after the text stops the run, as for the instructions of #52, so that a task text can never change how the run merges.
- Different: Copilot plans always in Claude plan mode. Taken: the mode that the table picks, because a task can change the plugin.
- Dropped, from Copilot: a test file that looks for sentences in the skill text. It would only repeat the text.
- Plan review: 1 round, Codex needs-attention, Copilot approve, last round: https://github.com/tmathura/antigravity-plugin-cc/issues/60#issuecomment-8090049790. loop ended: no finding changed a requirement or a contract

***

**Comment** by `tmathura`, 2026-12-26T09:46:33Z, https://github.com/tmathura/antigravity-plugin-cc/issues/60#issuecomment-8090049790

Plan review round 1 (2026-12-26): Codex needs-attention, 3 findings; Copilot approve, 0 findings

fixed: Codex: a second issue can be made when the answer of GitHub is lost

fixed: Codex: the plan that was approved in Step 1 is made again for the new issue

fixed: Codex: the check for secrets does not cover each copy of the task text

loop ended: no finding changed a requirement or a contract
