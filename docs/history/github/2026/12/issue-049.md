---
kind: "issue"
number: 49
title: "Allow a refactor that a change needs, and reuse code first"
state: "closed"
state_reason: "completed"
labels: ["enhancement"]
author: "tmathura"
created_at: "2026-12-23T21:37:18Z"
closed_at: "2026-12-26T06:35:29Z"
url: "https://github.com/tmathura/antigravity-plugin-cc/issues/49"
headings: ["Problem","Expected behaviour","Solution requirements","Acceptance criteria","Plan comparison"]
---

# Issue #49: Allow a refactor that a change needs, and reuse code first

Raw copy from GitHub. Do not edit: `npm run history -- export` rewrites this file.

***

**Body** by `tmathura`, 2026-12-23T21:37:18Z, https://github.com/tmathura/antigravity-plugin-cc/issues/49

## Problem

- `.claude/skills/workflow-manual/SKILL.md:157` says "Make one change per ticket. Do not change things nobody asked for." A refactor that a feature needs can then be rejected as out of scope.
- The constitution and `docs/conventions.md` have no rule to look for existing code before new code is written. `docs/conventions.md:14` says that helpers stay private to their module.

tmathura/copilot-plugin-cc#202 tracks this there.

## Expected behaviour

- A feature or a fix may hold a refactor that it needs: existing code changes shape so that a new caller can use it, and each existing caller keeps its behaviour. Any other refactor is its own ticket.
- Existing code that does the same thing is used, not copied.

## Solution requirements

- Planning: Claude plan mode. No file under `plugins/antigravity/` changes, so this is not a release.
- The file and line numbers are those of commit `ec51735`. Earlier tickets can move the text, so find it by its section.
- Read the sister repo's version first, where there is one, and translate it. Keep what this repo changed for `agy`.
- The plan, the spec or the bug notes name the refactor, the callers that change, and the reason.
- Principle I still wins: code that mirrors upstream codex-plugin-cc keeps the upstream module boundaries, also when that means a copy.
- A duplicate on `main` that the change does not need is out of scope.
- Change the constitution and raise its version. Change `docs/conventions.md` ("Code"), `docs/development.md` and `workflow-manual`.
- `workflow-auto` lists such a refactor under "To verify".
- Run after #48 (both change the constitution).

## Acceptance criteria

- [x] The four files give the same two rules.
- [x] The reuse rule names the upstream exception.
- [x] A needed refactor is named in the plan, with its callers and its reason.
- [x] `npm test`, `npm run build`, `npm run check-version` and `claude plugin validate .` pass.


## Plan comparison

- All three (Codex, Copilot, Claude) agree: the constitution holds the two rules and goes up by a MINOR version; `docs/conventions.md` ("Code"), `docs/development.md` ("Ticket workflow") and `workflow-manual` Step 4 give them in short, each with the upstream exception; a needed refactor is named in the planning text with its callers and its reason, also when the need shows only during the work; `workflow-auto` lists it under "To verify".
- From Codex: the search for existing code starts in the planning, not only in the coding.
- Dropped, from Copilot: tests that look for sentences in the workflow files. They break when the text is reworded, and prove no behaviour. The constitution goes from 2.2.0 to 2.3.0, not from 2.1.0, because #48 runs first.
- Plan review: 1 round, last result Codex needs-attention, Copilot approve. Applied from Codex: `docs/development.md` gives both rules and the upstream exception, not only the point on the plan; a review finding that needs such a refactor does not go to the owner. Rejected: Codex: five files are more than three: that limit is for a manual run. loop ended: no finding changed a requirement or a contract
