---
kind: "issue"
number: 52
title: "Let workflow-auto take instructions from the owner and keep their answers"
state: "closed"
state_reason: "completed"
labels: ["enhancement"]
author: "tmathura"
created_at: "2026-12-23T21:37:26Z"
closed_at: "2026-12-26T05:24:29Z"
url: "https://github.com/tmathura/antigravity-plugin-cc/issues/52"
headings: ["Problem","Expected behaviour","Solution requirements","Acceptance criteria","Plan comparison"]
---

# Issue #52: Let workflow-auto take instructions from the owner and keep their answers

Raw copy from GitHub. Do not edit: `npm run history -- export` rewrites this file.

***

**Body** by `tmathura`, 2026-12-23T21:37:26Z, https://github.com/tmathura/antigravity-plugin-cc/issues/52

## Problem

- `/workflow-auto` takes an issue number and `--ask-merge`, and stops on any other argument (`.claude/skills/workflow-auto/SKILL.md:22-29`). To steer one ticket, the owner must edit the issue, or let the run stop and then answer it.
- Only a `decision:` comment after the last hold is read (`:117-123`). When a later run reaches the first question again, it holds again, and the owner must answer twice.

tmathura/copilot-plugin-cc#169 and tmathura/copilot-plugin-cc#197 track these points there.

## Expected behaviour

- `/workflow-auto 12 <instructions>` runs issue 12 and follows the text in each step. `--ask-merge` still works.
- A question that the owner answered on this ticket is not held again. The run uses the answer and lists it under "To verify".

## Solution requirements

- Planning: Claude plan mode. No file under `plugins/antigravity/` changes, so this is not a release.
- The file and line numbers are those of commit `ec51735`. Earlier tickets can move the text, so find it by its section.
- Read the sister repo's version first, where there is one, and translate it. Keep what this repo changed for `agy`.
- An instruction wins over an answer in the table and over a default of a step skill.
- An instruction never changes these: the constitution; the login check and the rule that only the owner's issues are taken; the readiness checks and `--match-head-commit`; the release run and its publish rule; a change to an existing test; a hold. An instruction that asks for one of these, or that no step can follow, holds the ticket before a branch is made.
- Store the instructions on the issue in one comment form, posted with the owner's login. A resume and a later backlog run read it. The newer instruction wins. A comment from anyone else is ignored and listed under "For you".
- Put the instructions, marked as the owner's, into each prompt that a fresh reader gets: the blind plan, the plan review, each focus text, each subagent and `code-review`. If not, a reviewer reports the work as a defect.
- The first lines of the report give the instructions, and "To verify" lists each one that was followed.
- A hold names its question, so that a later run can match the answer. A hold on the current state, such as a merge conflict, is asked each time.
- Instructions with no issue number stop, as today. `/workflow-manual` takes none.
- Update `docs/development.md`, the `description` and the `argument-hint`.
- Run after #51 (same table).

## Acceptance criteria

- [x] The form with instructions works with and without `--ask-merge`.
- [x] The skill lists what an instruction wins over and what it never changes.
- [x] A resume and a backlog run read the stored instructions, only from the owner's login.
- [x] An answered question is not held again, and the holds that are always asked are listed.
- [x] `npm test`, `npm run build`, `npm run check-version` and `claude plugin validate .` pass.


## Plan comparison

- All three (Codex, Copilot, Claude) agree: the form of claude-runway (one comment `workflow-auto: instructions`, only from the owner's login, read from all pages, newer ones win); a text with no number and a flag in the wrong place stop the run; the list of what an instruction never changes; a hold before a branch is made; the instructions go into each prompt of a fresh reader, the PR body, the report and the comparison; an answer to the same question with the same facts counts, also after a later hold; holds on the state of the moment are asked each time; an approval to merge holds only for its commit.
- From both: the prompts of the local reviews of PR fixes get the instructions too. The text on "Drop the instructions" and on a plan that followed old instructions comes from claude-runway.
- Different: Codex lets an answer in the issue text or in the chat count too. Taken for `workflow-manual`, where the owner is in the chat. `workflow-auto` reads only `decision:` comments, because it posts with the owner's account itself.
- Dropped, from Copilot: a change of `workflow-pr` ("PR body" in `REFERENCE.md` holds the rule), and tests that look for sentences in the workflow files. They break when the text is reworded, and prove no behaviour.
- Plan review: 1 round, last result Codex needs-attention, Copilot needs-attention. Applied from both: a comment that cannot be stored or read holds the ticket, and answers are read from all pages. Applied from Codex: only `--ask-merge` inside the text stops the run, not every flag; an edited instruction comment is seen; a numbered answer belongs to the newest hold before it; issue text counts as an answer only when the owner opened the issue; the page builder gets the instructions too. Rejected: none. loop ended: no finding changed a requirement or a contract
