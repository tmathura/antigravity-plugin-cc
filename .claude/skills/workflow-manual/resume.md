# workflow: manual, resume

## Resume

First check the issue against "Tickets" and fix it, as for a ticket id with no branch ("Input" in
`SKILL.md`). Keep the text of its scope lines and its folder line; only move them if needed, so that
the folder line is the last line and the scope lines are above it. A fix does not rename the branch or
the planning folder.

1. Take the branch that "Input" or "Resume" in `SKILL.md` found, and look for its worktree with
   `git -C "$MAIN" worktree list --porcelain`.
2. Enter its worktree ("Worktrees" in REFERENCE.md). If it has no worktree, invoke
   `workflow-branch` to add one, also for a branch that is only on `origin`.
   Then, before any work, run `git fetch origin`. When `git ls-remote --heads origin "<branch>"` prints
   the branch, run `git rev-list --left-right --count HEAD...origin/<branch>`. It prints how many commits
   only the worktree has, and then how many only `origin` has. If one of these commands fails twice, stop
   and report it.
   - Only `origin` has some: `git merge --ff-only origin/<branch>`. If it fails, for example because of
     a local change, stop and ask.
   - Only the worktree has some: keep them.
   - Both have some: stop and ask.
3. Find where the run stopped from `git status`, `git log origin/main..HEAD` and
   the PR lookup of check 6 in `workflow-pr`, with the field `reviewDecision` added. Ask nothing here.
   Go on with an open PR. If the PR is merged by now, go back to "Input". A closed PR counts as no PR:
   name it in the line of point 5. Having no PR is fine.
   A spec with `tasks.md` and no `Analyze: clean` line in the issue first does "The analyze passes" in
   REFERENCE.md. Then read the state of this point again, because the passes can have changed files.
   A review loop whose record has an end line that counts is not opened again ("Resume" in
   `REVIEW-LOOP.md`).
4. If the worktree has no `.claude/skills/workflow-common/REFERENCE.md`, stop and ask.
5. Say in one line where you resume, for example "Resuming #12 at Step 7: 2 commits, no PR yet."
   Then go on from that step. If the work touches the plugin and has no planning notes, stop and ask.
