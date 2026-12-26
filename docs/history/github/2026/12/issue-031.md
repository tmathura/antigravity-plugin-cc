---
kind: "issue"
number: 31
title: "Split workflow-manual into step files read at the step that needs them"
state: "closed"
state_reason: "completed"
labels: ["enhancement"]
author: "tmathura"
created_at: "2026-12-23T21:36:26Z"
closed_at: "2026-12-24T08:51:53Z"
url: "https://github.com/tmathura/antigravity-plugin-cc/issues/31"
headings: ["Problem","Expected behaviour","Solution requirements","Acceptance criteria","Plan comparison"]
---

# Issue #31: Split workflow-manual into step files read at the step that needs them

Raw copy from GitHub. Do not edit: `npm run history -- export` rewrites this file.

***

**Body** by `tmathura`, 2026-12-23T21:36:26Z, https://github.com/tmathura/antigravity-plugin-cc/issues/31

## Problem

`.claude/skills/workflow-manual/SKILL.md` is one file of 20,050 bytes. A session loads all of it at the start of each run, and again after each summary of the conversation. Most runs do not need these parts at that point:

- "Resume" (`:67-89`), only for a ticket that already has a branch;
- the Spec Kit and bug triage parts of Step 1 (`:109-116`, `:127-129`), only in those planning modes;
- Steps 8, 8b and 9 (`:214-313`), only at the end.

tmathura/copilot-plugin-cc#205 made this split there.

## Expected behaviour

- `SKILL.md` keeps the input, the rules for when to ask, the step list and the short steps.
- Each long part is in its own file, and is read once, at the step that needs it.
- A fresh start in Claude plan mode loads less text than today.

## Solution requirements

- Planning: Claude plan mode. No file under `plugins/antigravity/` changes, so this is not a release.
- The file and line numbers are those of commit `ec51735`. Earlier tickets can move the text, so find it by its section.
- Read the sister repo's version first, where there is one, and translate it. Keep what this repo changed for `agy`.
- Make `resume.md`, `plan.md` and `pr-and-merge.md` in `.claude/skills/workflow-manual/`. In place of each part, keep a stub of one or two lines: what it does, the file, and when to read it.
- Move the text as it is. Change only the pointers that the move breaks. Change no rule.
- Keep what this repo changed after its copy: both CI jobs must be listed and passed, and a missing job is not ready (`:246-250`).
- Add the files to the table in `REFERENCE.md` (`:14-19`).
- `workflow-auto` (`SKILL.md:10-18`) reads each file at its step.
- The after-compaction hook text in `.claude/settings.json` names the file of the current step. Update `tests/shared-settings.test.mjs`.
- Update `docs/development.md:83-87`, and its steps to turn the macOS job on again (`:70-73`), which name Step 9 in `SKILL.md`.
- Run after #30 (same steps).

## Acceptance criteria

- [x] `SKILL.md` holds the input, the ask rules, the short steps and one stub for each moved part.
- [x] The moved text is unchanged but for pointers.
- [x] The file table, `workflow-auto`, the hook and `docs/development.md` name the new files, and the hook test passes.
- [x] The PR body gives the size of `SKILL.md` before and after.
- [x] `npm test`, `npm run build`, `npm run check-version` and `claude plugin validate .` pass.


## Plan comparison

Three plans were made: Claude, Codex and Copilot. Copilot's first run was stopped, because it started the search tool `rg`, which its plugin does not allow in a read-only run. The second run, told not to use that tool, gave a plan.

- **Same in all three plans:** three new files next to `SKILL.md` (`resume.md`, `plan.md`, `pr-and-merge.md`), moved as they are; rows in the `REFERENCE.md` table; pointers in `workflow-auto`; the after-compaction hook with its test; `docs/development.md`.
- **Taken from Codex:** the hook also names the case where Step 9 sends the session to Step 5. The size "before" is that of the file now (20,780 bytes), not the older number in this issue.
- **Not taken from Codex:** the sister repo's fallback for a checkout from before the split. This repo has no branch or PR from before the split.
- **From Copilot:** nothing new. It dropped its simpler option, one file for all long parts, because a run would then load parts it does not need.
- **Differences that need the owner's decision:** none.
- **Plan review:** 1 round. Applied: Codex: the report of `workflow-auto` points to Step 9, point 8 in `pr-and-merge.md`; Copilot: `RELEASE.md` says where the Step 9 report is. Rejected: Codex: keep a fallback for the merge of this ticket itself: until `main` is pulled, its `SKILL.md` still holds the whole text, and the hook reads that file.

loop ended: no finding changed a requirement or a contract
