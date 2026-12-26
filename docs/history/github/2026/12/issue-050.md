---
kind: "issue"
number: 50
title: "Add the failing test first and a way to the spec flow to bug triage"
state: "closed"
state_reason: "completed"
labels: ["enhancement"]
author: "tmathura"
created_at: "2026-12-23T21:37:20Z"
closed_at: "2026-12-26T04:44:20Z"
url: "https://github.com/tmathura/antigravity-plugin-cc/issues/50"
headings: ["Problem","Expected behaviour","Solution requirements","Acceptance criteria","Plan comparison"]
---

# Issue #50: Add the failing test first and a way to the spec flow to bug triage

Raw copy from GitHub. Do not edit: `npm run history -- export` rewrites this file.

***

**Body** by `tmathura`, 2026-12-23T21:37:20Z, https://github.com/tmathura/antigravity-plugin-cc/issues/50

## Problem

- Nothing asks a bug fix to start with a test that fails (`.claude/skills/workflow-common/BUG-TRIAGE.md`, constitution Principle VI, `docs/conventions.md:49-59`). So nothing shows that the new test would have caught the bug.
- A fix that needs a change to a published contract, or a choice between approaches, has no way out of bug triage. The decision stays in `assessment.md`.
- After a later fix, the test runs last (`BUG-TRIAGE.md:43-46`). A session that stops before it leaves an old `test.md`, marked verified, next to a fix that it did not test.

tmathura/copilot-plugin-cc#208 tracks these points there.

## Expected behaviour

- A fix of a logic bug starts with a test that reproduces the bug and is seen to fail.
- A fix that needs a design decision moves to the spec flow.
- An existing `test.md` always describes the current fix.

## Solution requirements

- Planning: Claude plan mode. No file under `plugins/antigravity/` changes, so this is not a release.
- The file and line numbers are those of commit `ec51735`. Earlier tickets can move the text, so find it by its section.
- Read the sister repo's version first, where there is one, and translate it. Keep what this repo changed for `agy`.
- `fix.md` records that the test failed before the fix.
- The same holds for new behaviour in any mode: see the test fail without the code. If the code came first, take the new behaviour out by hand, see the test fail, and put it back. Never use `git stash`. Write this as one sentence in `docs/conventions.md`.
- The Constitution Check in `assessment.md` ends with `Mode: bug triage` or `Mode: spec flow`. With `Mode: spec flow`, plan the ticket again in the spec flow. The issue keeps its `bug` label. Under `workflow-auto` this is a hold, unless the owner decided it already.
- A later fix deletes `test.md` first, then changes the code, adds the dated entry to `fix.md`, and runs the test again.
- An upstream port keeps its own rules (`BUG-TRIAGE.md:33-42`).
- Run after #37 (same file).

## Acceptance criteria

- [x] `BUG-TRIAGE.md` asks for a test that fails before the fix, and `fix.md` records it.
- [x] The `Mode:` line and the move to the spec flow are written.
- [x] A later fix deletes `test.md` before it changes the code.
- [x] `docs/conventions.md` has the sentence on new behaviour.
- [x] `npm test`, `npm run build`, `npm run check-version` and `claude plugin validate .` pass.


## Plan comparison

- All three (Codex, Copilot, Claude) agree: the prompt of each fix of a logic bug asks for a test that is seen to fail for the cause first, and `fix.md` records it; the Constitution Check ends with a `Mode:` line; `Mode: spec flow` plans the ticket again and keeps the `bug` label, and `workflow-auto` holds it; a later fix deletes `test.md` before the code changes; a `fix.md` with no `test.md` means that the test is due; the overwrite of `test.md` goes out of the rules, out of `workflow-auto` and out of the after-compaction hook; one sentence in `docs/conventions.md`.
- From Codex: `workflow-manual/plan.md` changes too, for a bug that is planned before it has an issue. Step 5 and Step 7 of `workflow-manual` point to the later fix, not only Step 4.
- Different: Copilot changes only the new hook text and keeps the skills `speckit-bug-*` as they are. So do all three, because Spec Kit manages these skills.
- Dropped, from Codex and Copilot: tests that look for sentences in the workflow files. They break when the text is reworded, and prove no behaviour. The test of the hook text exists already and changes with it.
- Dropped, from Copilot: a change of `BUG-TRIAGE.md` only (simpler). Then the hook, the resume and `workflow-auto` still speak of an overwrite.
- Plan review: 1 round, last result Codex needs-attention, Copilot needs-attention. Applied: Codex: the test run after a merge of `main` deletes the old `test.md` too; a missing `test.md` means a due test only when the fix has the status `applied`; an open PR becomes a draft when the ticket moves to the spec flow. Copilot: a resume writes a missing dated entry in `fix.md` before the test. loop ended: no finding changed a requirement or a contract
