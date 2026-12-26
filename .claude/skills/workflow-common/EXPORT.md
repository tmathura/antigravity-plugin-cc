# workflow: history export

The last step of a ticket: a second, small PR with the history files that a command writes. "History" in
`docs/development.md` says what each file is. "Naming", "Commands", "Subagents" and "Worktrees" below are in
`REFERENCE.md`, and Step 9 is in `workflow-manual/pr-and-merge.md`.

## Rules

- **When.** After the ticket's PR is merged and cleaned up, after its release run, whatever the result of that
  run, and after the acceptance boxes (Step 9, points 4 to 8).
- The export PR holds only files that `npm run history -- export` wrote. Never edit a file in its worktree by
  hand.
- It has no plan, no blind plan and no local review. CI and the online reviewers still check it.
- The answer that allowed the merge of the ticket covers it ("Commit and push rules" in `REFERENCE.md`).
- **It asks the owner nothing.** Where a step or a skill that it uses would ask or stop, the export has failed.
- **An export that is lost or not clear loses nothing,** because the next one makes all the files again. So
  do not repair it: stop, report it, and leave it. The ticket is still done.

## The export record

`<scratchpad>/export-<n>.md` belongs to this session. It holds one fact on each line. Add lines at its end,
and never change one. The last `state:` line counts. Never write a found value or its place in it.

- `state: open`, and `state: closed` when the export has ended and its cleanup is done;
- `base: <full SHA>`, the commit that the branch started from;
- `commits: <full SHA>`, one line for each commit, written before its push;
- `pr: <number>`;
- the outcome: `merge commit: <full SHA>`, `no export needed` or `failed: <reason>`.

**What is this run's.** The remote branch or a PR: only when its head is in a `commits:` line. The worktree or
the local branch: only when its head is `base:` or in a `commits:` line. Leave everything else as it is, and
report it. Read the remote with these two commands, and leave out a PR from a fork:

```bash
git -C "$MAIN" ls-remote origin "refs/heads/export/<n>-history"
gh pr list --head "export/<n>-history" --state all --json number,state,baseRefName,headRefOid,isCrossRepository
```

## Steps

1. **Check and make the worktree.** Make no export when one of these is true, or when a read fails twice.
   Then create nothing, delete nothing, write no record, and report it:
   - `git -C "$MAIN" remote get-url origin` is not the remote in "Repo" in `REFERENCE.md`;
   - `$WT_ROOT/history-hold.md` exists ("The hold file" in `SENSITIVE-TEXT.md`);
   - the list of PRs (above) has a merged one: the export of this ticket is done;
   - the remote has the branch, `git -C "$MAIN" branch --list "export/<n>-history"` prints it, or the
     folder `$WT_ROOT/export-<n>-history` is there and not empty. Another run owns it. It blocks only the
     export of this ticket.

   Otherwise run `git -C "$MAIN" fetch origin`, and read `git -C "$MAIN" rev-parse origin/main`. Write a new
   record with `state: open` and `base:`, in place of an old one. Then:

   ```bash
   git -C "$MAIN" worktree add --no-track -b "export/<n>-history" "$WT_ROOT/export-<n>-history" <base>
   ```

   From here on, a step that fails is "A failed export" (below).
2. **Install and enter.** `npm ci --include=dev --prefix "<worktree path>"`, then enter it ("Worktrees"). It
   gets no `.env`.
3. **Export.** Add `--terms "$WT_ROOT/history-terms.txt"` and
   `--acknowledged "$WT_ROOT/history-acknowledged.json"`, each only when the file exists:

   ```bash
   npm run history -- export --finds "<scratchpad>/export-finds-<n>.json"
   ```

   - Exit 0: go on. When it prints new finds, do "Known finds" in `SENSITIVE-TEXT.md`.
   - Exit 4: a secret is public, and no history file was written. Do "A secret or a private detail" (below).
   - Any other code: the export failed.
4. **Look at the result.** Read `git status --porcelain --untracked-files=all`.
   - It is empty, and the record has no `commits:` line: write `no export needed`, remove the worktree and the
     branch (point 4 of "A failed export"), and write `state: closed`. With such a line, go on at step 7.
   - It has a path outside `docs/history/` and `docs/decisions/README.md`: the export failed.
5. **Check.** Run the commands of "Commands". Then run `git add -- docs/history docs/decisions/README.md`, and
   read the new text (`git diff --cached`) for a secret or a private detail that no pattern finds. `sonnet`
   subagents can read a long one in parts, one after the other, and report only the kind and the place. A
   true find: "A secret or a private detail".
6. **Commit** with `workflow-commit`, the description `Export the history of #<n>` and the two paths of step 5.
   It writes the SHA to the record in the same shell call as the commit.
7. **Push** with `git push -u origin HEAD`. Git refuses it when the remote branch has other commits, so it
   cannot overwrite the branch of another run. A push that push protection refused is never tried again: "A
   secret or a private detail". Any other refused push: the export failed.
8. **Open the PR** with `workflow-pr`, and write `pr:`. On a later pass it rewrites the body. When it stops
   because the PR is merged already, go on at step 12.
9. **Run the PR review loop** (`PR-REVIEW-LOOP.md`), without its steps 5 and 6. No round makes a commit, so
   its record, its rejected findings and a reviewer that is not available go in the PR body.
   - A reviewer that skips this PR, for example for its size, or that times out again after one new request, is
     not available. Write that with the reason, and go on with no question, also when no reviewer is left: CI and
     step 10 still check the files.
   - A finding on copied text is rejected with the reason "the text is a copy of GitHub". But never reject one
     on a secret or a private detail in this way: check it. When it is true, reply nothing, and do "A secret or
     a private detail".
   - A confirmed finding on the command, or on a page that it builds: the export failed. Create a ticket for the
     fix with `workflow-ticket`. This rule approves the draft.
10. **Prove it,** just before the merge.
    1. `gh pr view <pr> --json title,baseRefName` must give exactly the title of "Naming" and the base `main`,
       because a later export knows an export PR by them. Set another title right with `gh pr edit`, and read it
       again. Another base: the export failed.
    2. Run the command of step 3 again, with `--export-base origin/main` added. Exit 0, and an empty
       `git status --porcelain`: go on. Exit 0, and changed files, because GitHub changed: put the line
       `Not checked yet:` back in the PR body when it is gone, and do steps 4 to 10 again. Exit 4: as in step 3.
       Any other code: the export failed.
    3. Only now replace the line `Not checked yet:` in the PR body, as "The export PR body" says. Do "The check
       of a text" in `SENSITIVE-TEXT.md` on the file, then `gh pr edit <pr> --body-file "<file>"`.
11. **Merge** with "To merge" in Step 9, points 1 to 3, with no question. Of the readiness checks there, these
    hold, with their waits and the one rerun of a failed job: the PR review loop has ended; the checks passed;
    the state and the head SHA; a clean working tree. Also, step 10 passed on this head, and the body has the
    shape below. The other points are about a ticket, and do not apply.
    - A secret or a private detail in the PR text: "A secret or a private detail".
    - The branch is behind `main` or conflicts with it: the export failed. After its cleanup, start one new
      export at step 1. When that one gets behind too, report it.
    - Not merged for another reason: the export failed.
12. **Clean up,** without what is done already. Write `merge commit:`, from
    `gh pr view <pr> --json mergeCommit --jq .mergeCommit.oid`. `ExitWorktree` (`keep`), then "Cleanup"
    in `workflow-branch` with the folder and the branch of the export, and
    `git -C "$MAIN" pull --ff-only origin main`. Check the CI run on `main` for this merge commit, as "Step 14 of
    the release run" in `RELEASE-RECORD.md` does. Then write `state: closed`, also when that run is red.

From its merge on, an export PR is a merged change like any other. For a pull that fails or a red CI run, do
what the skill that runs the ticket does after any merge.

## After a summary

A record with `state: open` is this session's own export. Finish it before anything else. A closed record
gives the outcome: do not start that export again. Do the first point that fits:

1. `$WT_ROOT/history-hold.md` exists, or the record has `failed:`: never push, and never start again. Tell the
   owner again about a secret or a private detail, because the summary can have dropped that. Then finish "A
   failed export", also when the PR is closed already.
2. Read what is this run's ("The export record"). Its PR is merged: step 12.
3. Its PR is open, or it has only a remote branch. Go on in its worktree (without one: point 5):
   - the worktree is not clean, because a refresh was cut off: step 3, which writes all files again;
   - its head is newer than the head of the remote branch: step 7;
   - otherwise step 9, or step 8 when there is no PR.
4. The remote has no such branch, and no PR is this run's: nothing was pushed. Do point 4 of "A failed
   export", then start again at step 1.
5. Anything else, or a read that fails twice: stop the export, change nothing, and report it.

## A failed export

Any failure before the merge.

1. Write `failed: <reason>` first. `ExitWorktree` (`keep`) when the session is in the worktree.
2. Read what is this run's. Its PR is merged after all: go on at step 12. Its PR is open: close it with the
   reason, after "The check of a text" in `SENSITIVE-TEXT.md`: `gh pr close <pr> --comment '<reason>'`.
3. Its remote branch is still there: `git -C "$MAIN" push origin --delete "export/<n>-history"`.
4. Remove its worktree with `git -C "$MAIN" worktree remove "$WT_ROOT/export-<n>-history"`. When it is not clean,
   add `--force`, but only when every changed path is in the two paths of step 5. Then delete its local branch
   with `git -C "$MAIN" branch -D "export/<n>-history"`.
5. Write `state: closed`. Report the reason and what was removed.

A piece that cannot be read or removed after two tries stays. Go on with the other pieces, report it, and leave
the record open.

## A secret or a private detail

**A secret** is exit 4, a true find in the text (steps 5, 9 and 11), or a push that push protection refused. Do
"The stop for a secret" in `SENSITIVE-TEXT.md`, with these differences, because the ticket is merged and its
issue is closed:

1. First add the date and the kind to `$WT_ROOT/history-hold.md`, never the value or the place.
2. Tell the owner the kind and the place. For exit 4 they are in the `--finds` file. Set no label.
3. Do "A failed export". The comment that closes an open PR says only `The export is stopped. The owner is told
   why.` Write nothing else on GitHub.

**A private detail** that the command did not replace: add the word to `$WT_ROOT/history-terms.txt`, so that the
next export replaces it. Tell the owner the kind and the place, and that the lasting fix is an edit of the text
on GitHub. Then do point 3.

## The export PR body

`workflow-pr` writes this shape, with no other section:

```markdown
## Problem
The history of #<n>, and of each item that changed since the last export, is only on GitHub.

## Change
The files that `npm run history -- export` wrote: <counts: raw copies, entries, release run entries>, and the
pages that it builds. No file was changed by hand.

## Testing
<The commands that ran, with their results.> Sensitive text: <the number of new finds by kind, "reported to the
owner", or "no new finds">.
Not checked yet: `npm run history -- export --export-base origin/main` runs just before the merge.

## Review rounds
The Codex and Copilot review loop did not run, because this export PR holds only files that a command wrote
(constitution, "Development workflow"). It has no plan for the same reason.
<The part on the PR review, as "PR body" in REFERENCE.md gives it.>

Refs #<n>

<the trailer from "Naming">
```

It has `Refs`, not `Closes`, because the issue is closed already. Step 10 replaces the line `Not checked yet:` by
"`npm run history -- export --export-base origin/main` ended with exit 0 and changed nothing."
