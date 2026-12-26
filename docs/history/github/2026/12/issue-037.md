---
kind: "issue"
number: 37
title: "Check the staged text of bug notes before each commit"
state: "closed"
state_reason: "completed"
labels: ["bug"]
author: "tmathura"
created_at: "2026-12-23T21:36:43Z"
closed_at: "2026-12-25T10:59:21Z"
url: "https://github.com/tmathura/antigravity-plugin-cc/issues/37"
headings: ["Problem","Expected behaviour","Solution requirements","Acceptance criteria","Plan comparison"]
---

# Issue #37: Check the staged text of bug notes before each commit

Raw copy from GitHub. Do not edit: `npm run history -- export` rewrites this file.

***

**Body** by `tmathura`, 2026-12-23T21:36:43Z, https://github.com/tmathura/antigravity-plugin-cc/issues/37

## Problem

- `BUG-TRIAGE.md:20-22` says to check the bug folder for tokens, passwords and signed URLs before each commit. The check reads the files on disk, but a commit holds the staged copy.
- Failing case: a bug note with a token is staged. Step 3 of `workflow-commit` (`.claude/skills/workflow-commit/SKILL.md:26-28`) removes the token from the file on disk. Step 4 runs only when nothing is staged, so the file is not staged again, and the commit holds the token.
- When something is staged already, step 4 does not stage the files of a passed list (`:29-37`), and the report does not say so.
- **Pick files** (`:35`) can leave a change of the ticket out of the commit, so no review round sees it.

The first defect is open in tmathura/copilot-plugin-cc#173.

## Expected behaviour

- Text that the check finds never reaches a commit, also when the file was staged before the check.
- A commit never leaves out a file of the passed list, or another change of the ticket, without a report.

## Solution requirements

- Planning: Claude plan mode. No file under `plugins/antigravity/` changes, so this is not a release.
- The file and line numbers are those of commit `ec51735`. Earlier tickets can move the text, so find it by its section.
- Read the sister repo's version first, where there is one, and translate it. Keep what this repo changed for `agy`.
- Check what the commit will hold: `git diff --staged -- .specify/bugs/`.
- After a removal: stage the file again when it has no other unstaged change. When it has one that was left out on purpose, stop and report. Never stage such a change.
- Keep the rule in `BUG-TRIAGE.md`. `workflow-commit` only points to it.
- With a passed file list, always stage the listed files. Then check that no change of the ticket is left out.
- Remove **Pick files**.
- Run after #35 (same files).

## Acceptance criteria

- [x] The rule checks the staged text, and the removed text is not in the commit.
- [x] No step stages a change that was left out on purpose.
- [x] A passed file list is staged also when something was staged before.
- [x] The PR body walks through each path: a file list, `git add -u`, files staged before the call, a staged deletion, and `--allow-empty`.
- [x] `npm test`, `npm run build`, `npm run check-version` and `claude plugin validate .` pass.


## Plan comparison

Codex, Copilot and Claude each wrote a plan from the issue text alone.

- **All agree:** stage first, then check `git diff --staged -- .specify/bugs/`. Stage a cleaned file again only when it has no other unstaged change, else stop. Always stage a passed file list. Remove **Pick files**. Keep the rule in `BUG-TRIAGE.md` with a pointer in `workflow-commit`. Not a release.
- **Taken from Codex:** a listed file with a part that was left out on purpose stops the commit before anything is staged. Check again after each new staging.
- **Taken from Copilot:** text on a removed line of the diff is not in the commit, so it is no find.
- **Only in Claude's plan:** `git add -- <list>` stages nothing when the list names a file whose deletion is staged already (tried: exit 128). The rule that removes a review page passes such a list, so those files are left out of the `git add`.
- **Not taken:** Copilot's test that looks for these sentences in the skill files. It would test the wording, not the behaviour. The paths are walked through with real git commands in the PR body instead.

Plan review: 3 rounds. Codex: needs-attention (its last finding is rejected), Copilot: approve. The rounds added: stop when a command would stage a change that was left out on purpose, stop when `git add` fails, and `--text` in the check, because `.gitattributes` hides the text of `review.html` in a plain diff. Rejected:

- Codex: `git diff --name-only` can fail and print nothing: rare case, a git error is shown and seen.
- Codex: the merge commit of `pr-and-merge.md` does not use `workflow-commit`: the rule in `BUG-TRIAGE.md` already holds for each commit of the bug folder, and a merge conflict in a bug note is a rare case.
- Codex, Copilot: the plan runs `npm run test:short`, not `npm test`: `REFERENCE.md` "Commands" sets this. It runs the same tests, and CI runs `npm test`.
- Codex: the cleanup can leave nothing staged, and step 8 then reports the old commit: rare case, and `git commit` fails with a visible error.
- Codex: the staged diff shows a secret in the session output: `main` prints the same diff in step 2, and the issue does not ask to change that.

loop ended: no finding changed a requirement or a contract
