---
kind: "issue"
number: 36
title: "Make workflow-pr push only reviewed commits and edit only an open PR"
state: "closed"
state_reason: "completed"
labels: ["bug"]
author: "tmathura"
created_at: "2026-12-23T21:36:41Z"
closed_at: "2026-12-25T12:00:26Z"
url: "https://github.com/tmathura/antigravity-plugin-cc/issues/36"
headings: ["Problem","Expected behaviour","Solution requirements","Acceptance criteria","Plan comparison"]
---

# Issue #36: Make workflow-pr push only reviewed commits and edit only an open PR

Raw copy from GitHub. Do not edit: `npm run history -- export` rewrites this file.

***

**Body** by `tmathura`, 2026-12-23T21:36:41Z, https://github.com/tmathura/antigravity-plugin-cc/issues/36

## Problem

- Check 4 of `workflow-pr` says: "`git status --porcelain` is empty. If not, run `workflow-commit` first" (`.claude/skills/workflow-pr/SKILL.md:19`). It then pushes a commit that no reviewer and no test run saw. The check also fails on an untracked file that has nothing to do with the ticket.
- `gh pr view` also returns a closed or merged PR of the branch (`:34`). The skill then rewrites the body of that PR (`:47`) and opens no new one.

The same defects are open in tmathura/copilot-plugin-cc#189 and tmathura/copilot-plugin-cc#190, and in tmathura/claude-runway#60 and tmathura/claude-runway#73.

## Expected behaviour

- `workflow-pr` never makes a commit. A change of the ticket that is not committed stops the push, and the report names it.
- An untracked file that is not the ticket's is listed, and the push goes on.
- Only an open PR is edited. When the branch has only a closed PR, the skill reports it and asks: open a new one, or stop. Under `workflow-auto` this is Not done.

## Solution requirements

- Planning: Claude plan mode. No file under `plugins/antigravity/` changes, so this is not a release.
- The file and line numbers are those of commit `ec51735`. Earlier tickets can move the text, so find it by its section.
- Read the sister repo's version first, where there is one, and translate it. Keep what this repo changed for `agy`.
- Find the PR with `gh pr list --head <branch> --state open`.
- `workflow-manual` Step 8 and step 6 of the PR review loop: the caller commits such a change and runs a review round before it calls `workflow-pr`.
- The commit of the spec review page is still pushed with no review round.
- Look for the same gap in each other `gh pr view` call without a number.
- Run after #35 (same files).

## Acceptance criteria

- [x] `workflow-pr` has no path that commits.
- [x] A ticket change that is not committed stops the push. An unrelated untracked file does not.
- [x] A closed or merged PR is never edited.
- [x] `npm test`, `npm run build`, `npm run check-version` and `claude plugin validate .` pass.


Scope change, 2026-12-25: `workflow-pr` builds the spec review page and commits it on its own since #30 (PR #67). That commit is the one exception to the first acceptance criterion.


## Plan comparison

Codex, Copilot and Claude each wrote a plan from the issue text alone.

- **All agree:** `workflow-pr` stops on a change of the ticket and names it, lists an unrelated untracked file and goes on, and keeps only the page commit. The callers (Step 8 and the PR review loop) commit and review such a change first. The PR is found with `gh pr list --head <branch>`, and only an open one is edited. `resume.md` has the only other `gh pr view` without a number, and gets the same lookup. The page step must accept an unrelated untracked file too.
- **Taken from Codex:** look for the PR before the push, so that a stop changes nothing on GitHub.
- **Taken from claude-runway (#60, #73):** `--untracked-files=all`, a file that nobody can place counts as the ticket's, a PR from a fork is left out, and a failed lookup is never "no PR".
- **Different from claude-runway:** it opens a new PR when only a closed one exists. The issue here asks for a question, and Not done under `workflow-auto`.
- **Not taken:** Codex's change to the `--allow-empty` check of `workflow-commit` (that is a commit, not a push, and the issue does not ask for it). Copilot's tests of the wording in the skill files (they test the words, not the behaviour).

Plan review: 3 rounds. Codex and Copilot: needs-attention (their last findings are rejected; Copilot approved in round 2). The rounds added: the lookup with `--state open` first, a second lookup just before the create or edit, no question about the unrelated files in the page commit, and a sentence in Step 8 for them. They removed a change to Step 9: "The working tree is clean" stays, because the cleanup refuses a worktree with extra files. Rejected:

- Codex: a clean tree can hold a commit that nobody reviewed, made by hand: `main` does the same, and the issue is about the commit that the skill makes.
- Codex: the general stop-and-ask rule and the `--allow-empty` check of `workflow-commit` also stop on an unrelated file: these are not about a push, and the issue does not ask to change them.
- Codex: the no-fix path of the PR review loop edits the body with no new lookup: rare case.
- Codex: `git status` can fail: rare case, an error is shown and seen.
- Codex: the proof does not show how the workflow answers a failed lookup or a ticket change: that answer is text that Claude follows. Commands can prove only the output that the text relies on.
- Codex, Copilot: the lookup needs `--base main`, and a rule for two open PRs of one branch: the issue gives the command without it, #40 checks the base before a merge, and two open PRs of one ticket branch are a rare case.
- Codex: more than 3 files change: `workflow-auto` goes on in this case.
- Copilot: the plan runs `npm run test:short`, not `npm test`: `REFERENCE.md` "Commands" sets this. It runs the same tests, and CI runs `npm test`.

loop ended: no finding changed a requirement or a contract

***

**Comment** by `tmathura`, 2026-12-24T02:47:30Z, https://github.com/tmathura/antigravity-plugin-cc/issues/36#issuecomment-8018080990

Note from #30 (PR #67, merged 2026-12-24): `workflow-pr` now builds, refreshes or removes the spec review page before it pushes, and commits that page on its own. Check 4 also asks what to do with an uncommitted page in the ticket's own planning folder.

So the first acceptance criterion here, "`workflow-pr` has no path that commits", needs an exception for the commit of the page. This ticket already says that the page commit is pushed with no review round.
