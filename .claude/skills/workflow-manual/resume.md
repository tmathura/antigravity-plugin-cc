# workflow: manual, resume

Moved out of `SKILL.md` in this folder, which holds "Input" and Steps 0 to 7. "Reading these files"
in `REFERENCE.md` says when to read this file.

## Resume

First check the issue against "Tickets" and fix it, as for a ticket id with no branch (see "Input" in `SKILL.md`).
Keep the text of its scope lines and its folder line; only move them if needed, so that the folder
line is the last line and the scope lines are above it. A fix does not rename the branch or the
planning folder.

1. Find the branch: `git -C "$MAIN" branch --list "feature/<n>-*" "bugfix/<n>-*"` and
   `git -C "$MAIN" worktree list --porcelain`.
2. Enter its worktree (see "Worktrees" in REFERENCE.md). If it has no worktree, invoke
   `workflow-branch` to add one.
3. Find where the run stopped from `git status`, `git log origin/main..HEAD` and
   `gh pr view --json number,state,url,reviewDecision,isDraft`. Having no PR is fine.
   A review loop whose record has an end line that counts is not opened again ("Resume" under "No
   requirement or contract change" in `REVIEW-LOOP.md`).
4. If the worktree has no `.claude/skills/workflow-common/REFERENCE.md` (its branch was made
   before the workflow skills were in the repo under these names), bring them in before anything
   else:
   - `git status --porcelain` must be empty. If not, stop and ask.
   - Run `git fetch origin`, then `git merge origin/main`. If the merge stops on a conflict, run
     `git merge --abort`, then stop and report.
   - Check that the file now exists. If not, stop and report.
5. Say in one line where you resume, for example "Resuming #12 at Step 7: 2 commits, no PR yet."
   Then go on from that step. If the work touches the plugin and has no planning notes, stop and ask
   (REFERENCE.md "Planning mode").
