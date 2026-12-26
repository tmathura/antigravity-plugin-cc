---
kind: "issue"
number: 51
title: "Ask the owner about open requirements, drift and findings that change the scope"
state: "closed"
state_reason: "completed"
labels: ["enhancement"]
author: "tmathura"
created_at: "2026-12-23T21:37:23Z"
closed_at: "2026-12-26T01:20:02Z"
url: "https://github.com/tmathura/antigravity-plugin-cc/issues/51"
headings: ["Problem","Expected behaviour","Solution requirements","Acceptance criteria","Plan comparison"]
---

# Issue #51: Ask the owner about open requirements, drift and findings that change the scope

Raw copy from GitHub. Do not edit: `npm run history -- export` rewrites this file.

***

**Body** by `tmathura`, 2026-12-23T21:37:23Z, https://github.com/tmathura/antigravity-plugin-cc/issues/51

## Problem

`workflow-auto` takes the recommended answer for any question that it has no row for (`.claude/skills/workflow-auto/SKILL.md:149`), and can then merge. So it can decide three things that belong to the owner:

- **Open requirements.** `/speckit-clarify` runs when the spec has open questions (`REFERENCE.md:138`), and its questions get the recommended answer.
- **Drift.** When the scope changes during the work, the run only adds a dated line to the issue (`workflow-manual/SKILL.md:156`).
- **Findings that change the scope.** A confirmed finding is applied without asking (`REFERENCE.md:211`), also when it adds a dependency or changes a published contract.

tmathura/copilot-plugin-cc#207 tracks this there.

## Expected behaviour

`workflow-manual` asks in these three cases. `workflow-auto` holds the ticket and names the question, so that the owner can answer with a `decision:` comment.

## Solution requirements

- Planning: Claude plan mode. No file under `plugins/antigravity/` changes, so this is not a release.
- The file and line numbers are those of commit `ec51735`. Earlier tickets can move the text, so find it by its section.
- Read the sister repo's version first, where there is one, and translate it. Keep what this repo changed for `agy`.
- An issue that is too thin to plan is asked about, not filled in by a guess.
- Drift means: a scope cut, a different approach, or an acceptance criterion that is wrong.
- A finding changes the scope when it needs a new dependency, a change to a published contract (a command, a flag, an output shape or a file format), a constitution change, or work outside the issue. Use the same words as the end rule of #28.
- `workflow-auto`: one row for each case, above "Any other choice".
- A small choice inside the agreed plan is not drift. The run still makes it and lists it under "To verify".
- Run after #46 (same files).

## Acceptance criteria

- [x] `workflow-manual` lists the three cases under "When to ask the user".
- [x] `workflow-auto` has a row that holds the ticket for each case.
- [x] `REFERENCE.md` says that a finding that changes the scope is never applied without asking.
- [x] `npm test`, `npm run build`, `npm run check-version` and `claude plugin validate .` pass.


## Plan comparison

- All three (Codex, Copilot, Claude) agree: `workflow-manual` defines the three cases under "When to ask the user"; `REFERENCE.md` says that a confirmed finding that changes the scope is never applied without **Apply it** / **Reject it** from the owner; `workflow-auto` gets one row for each case, "Not done", above "Any other choice"; a fix that restores a requirement or a contract stays a normal fix; a small choice inside the plan is made and listed under "To verify".
- From Codex: the walk through the cases also covers a small choice inside the plan and a fix that restores a contract, which must not stop the run. The gate covers the plan review and the PR review too, not only the code review.
- Different: Codex and Copilot change three files. Claude also changes `docs/development.md` ("Scope change", and "`/speckit-clarify` (optional)") and points `REVIEW-LOOP.md` to the one definition of a published contract, so that no text says something else.
- Dropped, from Copilot: only the three rows in `workflow-auto` (simpler). Then `workflow-manual` and `REFERENCE.md` still say to go on without asking.
- Dropped, from Copilot: a test that looks for sentences in the workflow files. It breaks when the text is reworded, and proves no behaviour.
- Plan review: 1 round, last result Codex needs-attention, Copilot needs-attention. Applied from Codex: the texts of both review loops name the new question; a change that the ticket cannot do without goes to the owner and is not rejected. Rejected: Codex: two of the three rows can fit at once: both hold the ticket, and the comment names every open question. Codex: five files are more than three: that limit is for a manual run. Codex, Copilot: run `npm test` and not `npm run test:short`: it is the same test run with a shorter report. loop ended: no finding changed a requirement or a contract
