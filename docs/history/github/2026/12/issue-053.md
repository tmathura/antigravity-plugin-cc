---
kind: "issue"
number: 53
title: "Give the spec review and the assessment review their own focus text"
state: "closed"
state_reason: "completed"
labels: ["enhancement"]
author: "tmathura"
created_at: "2026-12-23T21:37:29Z"
closed_at: "2026-12-26T06:07:42Z"
url: "https://github.com/tmathura/antigravity-plugin-cc/issues/53"
headings: ["Problem","Expected behaviour","Solution requirements","Acceptance criteria","Plan comparison"]
---

# Issue #53: Give the spec review and the assessment review their own focus text

Raw copy from GitHub. Do not edit: `npm run history -- export` rewrites this file.

***

**Body** by `tmathura`, 2026-12-23T21:37:29Z, https://github.com/tmathura/antigravity-plugin-cc/issues/53

## Problem

- All reviews use one focus text (`.claude/skills/workflow-common/REVIEW-LOOP.md:40-41`), for a spec, a bug assessment and code.
- A spec is reviewed before it is committed. The Copilot and Codex plugins leave the text of a large untracked file out of the review: this plugin has the same limit of 24 KB (`plugins/antigravity/scripts/lib/git.mjs:24`, `:475-476`). In `.specify/specs/002-antigravity-plugin-port/`, `spec.md` is 84 KB, `research.md` 78 KB and `tasks.md` 73 KB. A reviewer can approve such a spec without having read it.

tmathura/copilot-plugin-cc#206 tracks this there.

## Expected behaviour

- The spec focus text tells the reviewer to open each file of the folder directly.
- Each kind of review has its own short list of checks.

## Solution requirements

- Planning: Claude plan mode. No file under `plugins/antigravity/` changes, so this is not a release.
- The file and line numbers are those of commit `ec51735`. Earlier tickets can move the text, so find it by its section.
- Read the sister repo's version first, where there is one, and translate it. Keep what this repo changed for `agy`.
- Spec review: a requirement with no task, or a task with no requirement; a contradiction between the files; an acceptance criterion that no test can prove; a change to a published contract that the spec does not name; scope that is there only because the code already works that way. Name the rule sources too: the constitution, `CLAUDE.md` and the docs.
- Assessment review: the cause is shown in the code; the fix is the smallest one that removes the cause; the listed tests would fail before the fix; the Constitution Check is honest.
- Code review keeps its text.
- Check in the installed Codex and Copilot plugins what each one does with a large untracked file, and write the result in the PR.
- Each text names the files by path. Change no plugin code.
- `BUG-TRIAGE.md` points to the assessment text.
- Run after #46 (same file).

## Acceptance criteria

- [x] `REVIEW-LOOP.md` has the spec text and the assessment text with these checks.
- [x] The spec text tells the reviewer to read each file directly.
- [x] `BUG-TRIAGE.md` points to the assessment text.
- [x] `npm test`, `npm run build`, `npm run check-version` and `claude plugin validate .` pass.


## Plan comparison

- All three (Codex, Copilot, Claude) agree: two texts in `REVIEW-LOOP.md` to copy, one for a spec and one for an assessment; each names the files by path and says to open them directly; the spec text names the rule sources; the code review keeps its text; `BUG-TRIAGE.md` points to the assessment text; the result of the check of the installed plugins goes in the PR.
- From Codex: the texts name the Markdown files in the subfolders too. The proof uses a real untracked file over 24 KB with a planted contradiction, and the reviewer must find it.
- From Copilot: `workflow-manual` points to the texts too.
- Dropped, from the source (claude-runway): the rule to run `git fetch` at the start of each round. The issue does not ask for it.
- Dropped, from Copilot: tests that look for sentences in the workflow files. They break when the text is reworded, and prove no behaviour.
- Plan review: 1 round, last result Codex needs-attention, Copilot needs-attention. Applied from Codex: a reviewer reads each file to its last line, because its own tool can cut a long file; the assessment text has a case for an upstream port that does not apply; both are tried for real. Rejected: Copilot: run after #46: wrong: #46 is merged. loop ended: no finding changed a requirement or a contract
