---
kind: "issue"
number: 34
title: "Run implementation, tests and finding checks in subagents that name their model"
state: "closed"
state_reason: "completed"
labels: ["enhancement"]
author: "tmathura"
created_at: "2026-12-23T21:36:35Z"
closed_at: "2026-12-25T02:22:52Z"
url: "https://github.com/tmathura/antigravity-plugin-cc/issues/34"
headings: ["Problem","Expected behaviour","Solution requirements","Acceptance criteria","Plan comparison"]
---

# Issue #34: Run implementation, tests and finding checks in subagents that name their model

Raw copy from GitHub. Do not edit: `npm run history -- export` rewrites this file.

***

**Body** by `tmathura`, 2026-12-23T21:36:35Z, https://github.com/tmathura/antigravity-plugin-cc/issues/34

## Problem

- The main session does all heavy work on its own model: the implementation (`.claude/skills/workflow-manual/SKILL.md:144-163`), the test runs (`:165-179`) and the check of each finding (`REFERENCE.md:200-222`). All output stays in its context for the rest of the run.
- Only the page step names a model for its subagent (`REFERENCE.md:241-243`).

tmathura/copilot-plugin-cc#198 did this there.

## Expected behaviour

- The main session keeps the verdicts, the gates, the scope decisions, the commits and the round record.
- The other heavy work runs in a subagent. Each Agent call names its model: `opus` or `sonnet`, never `haiku`.

## Solution requirements

- Planning: Claude plan mode. No file under `plugins/antigravity/` changes, so this is not a release.
- The file and line numbers are those of commit `ec51735`. Earlier tickets can move the text, so find it by its section.
- Read the sister repo's version first, where there is one, and translate it. Keep what this repo changed for `agy`.
- Add a "Subagents" section to `REFERENCE.md` with this table:

  | Work | Model |
  | --- | --- |
  | Implementation with its tests: `/speckit-implement` tasks, `/speckit-bug-fix`, the edits of a plan-mode plan, a round's fix to code | `opus` |
  | `/speckit-analyze` | `opus` |
  | The commands (install, build, test, version check, validate) in one call, and `/speckit-bug-test` | `sonnet` |
  | The first check of a round's findings, in one call | `sonnet` |
  | The spec review page | `sonnet` |

- These stay in the main session: a round's fix to spec, doc or rule text; `code-review` and the docs check; the calls of the local reviewers; a finding that one grep or one file read can check. The main session decides each verdict.
- A subagent never asks the owner, never decides a gate, never commits or pushes, and never starts a subagent. When it needs one of these, or when a test fails, it stops, changes nothing more, and returns the question or the failure with the state of the tree. A test written first, to see it fail, does not stop it.
- One subagent at a time. The main session changes nothing in the checkout while it runs.
- The main session checks the report before it uses it: the exit codes, the last output lines, the changed files and the branch head.
- Say in a few lines how a session finds a running subagent after a summary. Do not copy the long recovery text of the sister repo.
- Rule 3 of the after-compaction hook must say when a check that a subagent ran counts as run. Update `tests/shared-settings.test.mjs`.
- `workflow-auto` answers a returned question as its table says.
- Add one sentence to `CLAUDE.md`.
- Each reviewer still runs on each change.
- Run after #33 (same files).

## Acceptance criteria

- [x] Each Agent call in the workflow skills names `opus` or `sonnet`.
- [x] Steps 4, 5 and 7 of `workflow-manual` and the PR review loop point to the section.
- [x] A subagent that meets a question or a failing test returns it and changes nothing more.
- [x] The hook text, its test, `REFERENCE.md` and `CLAUDE.md` give the same rule.
- [x] `npm test`, `npm run build`, `npm run check-version` and `claude plugin validate .` pass.


## Plan comparison

- Planned blind: Codex and Copilot. Both agree with Claude on Claude plan mode, one "Subagents" section in `REFERENCE.md`, short pointers in the steps, the models that this issue names, a row in `workflow-auto`, the hook sentence with its test, and no release. The base is copilot-plugin-cc commit 803a898.
- Differ: Codex would also record `/speckit-analyze` in each review round, as the sister repo does. Not taken: this issue does not ask for it. Copilot would make every returned test failure Not done. Not taken: `workflow-manual` Step 5 allows 3 tries when the code is wrong.
- Taken from Codex: a note in the scratchpad with the agent ID, the task and the state of the checkout, and no timers.
- Plan review (Codex and Copilot): 1 round, 8 findings, all applied: the note also has hashes of the changes; the note stays open while an answer is pending; an allowed skip, and `npm test` when the short run hides the cause; a failed test of an implementation follows Step 5; steps 5 and 6 of the PR review loop follow the section too; a rule for the report of `/speckit-analyze`; a check counts only when the main session checked the report; the prompt names the files that the task can change.

loop ended: no finding changed a requirement or a contract
