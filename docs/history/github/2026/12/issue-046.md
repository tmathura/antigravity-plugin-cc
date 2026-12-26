---
kind: "issue"
number: 46
title: "Record the reviewer and the outcome of every review finding"
state: "closed"
state_reason: "completed"
labels: ["enhancement"]
author: "tmathura"
created_at: "2026-12-23T21:37:09Z"
closed_at: "2026-12-26T00:02:47Z"
url: "https://github.com/tmathura/antigravity-plugin-cc/issues/46"
headings: ["Problem","Expected behaviour","Solution requirements","Acceptance criteria","Plan comparison"]
---

# Issue #46: Record the reviewer and the outcome of every review finding

Raw copy from GitHub. Do not edit: `npm run history -- export` rewrites this file.

***

**Body** by `tmathura`, 2026-12-23T21:37:09Z, https://github.com/tmathura/antigravity-plugin-cc/issues/46

## Problem

- A round commit records only rejected findings with their reviewer (`.claude/skills/workflow-common/REVIEW-LOOP.md:123-127`). A fixed finding names no reviewer, and the reason of a rejection is free text.
- A round that fixes nothing and has no new entry makes no commit, so its verdicts are lost.
- One entry in another form makes `collect-rejected.mjs` exit 1 (`collect-rejected.mjs:47-61`). Commits are never amended, so each later round fails on the same line until the merge (`REVIEW-LOOP.md:142-144`).

tmathura/copilot-plugin-cc#179 and tmathura/copilot-plugin-cc#180 track these points there.

## Expected behaviour

- The record of each round gives the verdict of each reviewer, each finding, and how it ended, in one fixed form.
- An entry in another form is named, and the round goes on.

## Solution requirements

- Planning: Claude plan mode. No file under `plugins/antigravity/` changes, so this is not a release.
- The file and line numbers are those of commit `ec51735`. Earlier tickets can move the text, so find it by its section.
- Read the sister repo's version first, where there is one, and translate it. Keep what this repo changed for `agy`.
- First line of a round's body: `Code review round <k> (<date>, head <short sha>): <reviewer> <verdict>, <n> findings; ...`. A reviewer that did not run gets its skip record.
- One line for each finding, at the start of a line, with a blank line after it: `fixed: <reviewer>: <finding>`, `rejected: <reviewer>: <finding>: <class>: <reason>`, `repeat: <reviewer>: <finding>: same reason as round <k>`, or `not applied: <reviewer>: <finding>: <reason>`.
- The classes are `wrong`, `out of scope`, `by design`, `rare case`, `wording only` and `other`.
- The names come from the tables that #33 made, plus `code-review`, `docs check` and `speckit-analyze`.
- Each round commits its record, also in the PR review loop. Use `--allow-empty` when nothing changed. **Stop the loop** writes the record first.
- After a `not applied:` line, or when the head moved, the next round reviews the whole branch.
- A verdict that cannot be read is `verdict unknown`, never `approve`.
- `collect-rejected.mjs` reads the old and the new form. It prints each entry, names a malformed line on stderr, and gives exit 3, which is not a failure. A failed `git` call still gives exit 2.
- The PR body keeps the last review of each online reviewer. For bug triage it also links the bug folder and lists the deviations of `fix.md`. For the spec flow it says what changed against the plan.
- Use the end line and the `not applied:` line of #28. Do not define them again.
- Leave out the count command of tmathura/copilot-plugin-cc#182. It measures the reviewers, which is feedback on the product there, not here.
- Run after #45 (same files).

## Acceptance criteria

- [x] A round commit has the first line and one line for each finding, fixed ones too.
- [x] Each rejected line has a class of the list.
- [x] A round that fixes nothing, and a round of the PR review loop, commit their record.
- [x] Tests: the script reads both forms; a malformed entry gives exit 3 with the full list; a `git` failure gives exit 2.
- [x] `npm test`, `npm run build`, `npm run check-version` and `claude plugin validate .` pass.

Scope, 2026-12-26: a PR review round that changes nothing keeps its record in the PR body and makes no commit, as in claude-runway. A push would start CI and every online review again, and a commit that is not pushed makes the PR not ready to merge.

## Plan comparison

- All three (Codex, Copilot, Claude) agree: one fixed form for each round, a commit for each code review round also when nothing changed, `verdict unknown`, the whole branch after an open finding, the sister repo's collector with exit 3, and its tests.
- From Codex: `workflow-commit` must be able to write a record while unfinished fixes stay in the working tree.
- From Codex and Copilot: `workflow-pr` builds **Review rounds** from the commits of both loops and from the present PR body, so a rewrite drops nothing.
- Different: Codex commits and pushes the record of the last PR review round too, and checks the new head. Not taken: each push starts CI and every online review again, and it can bring new findings on a head that was ready. As in claude-runway, a PR review round that changes nothing keeps its record in the PR body, which is the body that `main` gets with #47.
- Codex would split the work into three tickets because of the 3-file limit. Not taken: `workflow-auto` has no such limit, and the parts are one form.
- Plan review: 1 round, last result Codex needs-attention, Copilot needs-attention. Applied from Codex: write the PR body before the replies, do not wrap the lines of a record, name the docs check in the first line of a PR round, name the translated files in the PR. Rejected: Codex and Copilot: a PR review round that changes nothing must commit: the owner lets this run decide, and the scope line below says why. Codex: a failed commit leaves files staged and blocks the record: a rare case, and the failed step already stops. Codex: a space before the colon hides an entry: a rare case, no record of this repo has it. loop ended: no finding changed a requirement or a contract
