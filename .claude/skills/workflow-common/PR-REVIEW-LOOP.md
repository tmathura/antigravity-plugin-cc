# workflow: PR review loop

Moved out of `REFERENCE.md`. Its "Reading these files" section says when to read this file.

## PR review loop

Online reviewers review a PR that is not a draft. Treat every reviewer's findings the same way. To add
or remove a reviewer, see "Reviewers" in `REFERENCE.md`.

Each round:

1. **Request.** Get the head SHA (`git rev-parse HEAD`) and the PR number. For each online reviewer,
   read its file in `reviewers/` (the second table in "Reviewers" in `REFERENCE.md`), and do what
   "Request a review" there says for this head.
2. **Wait for every online reviewer on the current head.** One poll waits for all of them, in the
   background (`run_in_background: true`). You are called again when it ends:

   ```bash
   node .claude/skills/workflow-common/poll-reviews.mjs <head sha> <pr number> [<flag from a reviewer's file>]   # 60 tries, 30 s apart
   ```

   Exit 0: every reviewer is done. Exit 1: timed out; it prints which reviewer is still pending.
   Read "Wait and try again" in that reviewer's file before the timeout rule at the end of this section.
   Exit 2: bad arguments (it prints the usage line; the SHA must be the full 40 characters) or `gh`
   failed (it prints "gh failed"). Any other exit code belongs to one reviewer: "Wait and try again" in
   its file says what it means and what to do. The poll is a Node script because the worktree guard
   blocks shell loops that call `gh`.

   Never push while a reviewer is still working: a push can cancel its review. Make fixes locally and
   push after the poll ends. This holds between a poll that ended early and the next poll too:
   another reviewer may still be reviewing.
3. **Read everything.** For each online reviewer, "Read its review" in its file says where its
   findings live. Read the whole body of every online review since the last round, on any commit,
   not only the head SHA, because a body can hold findings with no thread. Read each
   reviewer's summary comment too. Then read every thread, resolved or not:

   ```bash
   gh api graphql -F owner=tmathura -F repo=antigravity-plugin-cc -F n=<pr> -f query='
     query($owner:String!,$repo:String!,$n:Int!){ repository(owner:$owner,name:$repo){ pullRequest(number:$n){
       reviews(last:20){ nodes{ author{login} commit{oid} state body } }
       reviewThreads(first:100){ nodes{ id isResolved isOutdated path line
         comments(first:50){ nodes{ databaseId author{login} body } } } } } } }'
   gh api repos/tmathura/antigravity-plugin-cc/issues/<pr>/comments --jq '.[] | select(.user.type == "Bot")'
   ```

   A finding that lives only in a review body gets one PR comment (`gh pr comment <pr> --body-file
   "<file>"`) that says what happened to it.

4. **Check the findings** (see "Checking review findings" in `REFERENCE.md`). Here and in steps 5 and 6,
   the first check, the fixes to code and the commands run in a subagent, and the main session fixes
   text ("Subagents" in `REFERENCE.md`). Fix the confirmed ones. Run the commands from "Commands" there. If nothing was changed (every finding was rejected, or there were none), skip steps
   5 to 7: reply and resolve (step 8), update the PR body with `gh pr edit <n> --body-file "<file>"`
   (nothing to push), and check the loop's end rule below.
5. **Run a local review round on the fixes** (`REVIEW-LOOP.md`): each ready local reviewer, with the
   working-tree call of its file and the findings as the focus.
   Check its findings too. If you fix any of them, run the commands from "Commands" in `REFERENCE.md` again.
   Repeat this step until an end condition of `REVIEW-LOOP.md` ends it. When condition 3 does, its end
   line goes in the commit body of step 6.
6. **Review the diff:** Read "Code review round" in `REVIEW-LOOP.md` before this step. `code-review` on the working diff, with the list of rejected findings
   ("Code review round"), then the docs check of `workflow-manual` Step 7, both with the skip sentence (`REVIEW-LOOP.md`). Check the findings, fix the confirmed ones, run the commands from "Commands" in `REFERENCE.md` again, and
   repeat until no confirmed finding is left, apart from one that has a `not applied:` line. Then **commit** with `workflow-commit`. The body lists
   each finding and what happened to it.
7. **Push and rewrite the PR body** with `workflow-pr`. Before it pushes, it builds, refreshes
   or removes the spec review page, where that applies ("Spec review page" in `REFERENCE.md`).
8. **Reply to every thread and resolve it.** Say what was done, or why the finding was rejected. Write
   the reply to a file and pass it with `-F body=@<file>`, because backticks in a quoted string run as
   commands:

   ```bash
   gh api -X POST repos/tmathura/antigravity-plugin-cc/pulls/<pr>/comments/<comment databaseId>/replies -F body=@"<file>"
   gh api graphql -f query='mutation($id:ID!){ resolveReviewThread(input:{threadId:$id}){ thread{ isResolved } } }' -F id=<thread id>
   ```

9. If you pushed, the push starts new reviews: go back to step 1.

If the poll times out (exit 1), trigger the pending reviewer again once, as "Wait and try again" in its
file says, and poll again. If it still times out, ask: **Wait longer (Recommended)** / **Treat <reviewer> as
unavailable** / **Stop**. An unavailable reviewer counts as done for this head. Name it, as not
available, in the PR body's **Review rounds** right away (`workflow-pr`); the constitution
allows the merge only when the PR says so.

The loop ends only when every reviewer is done with the current head (the poll exits 0, the user
marked it unavailable, or "Wait and try again" in its file marked it unavailable for that head), all its reviews have been read, and one of these is true:

- No reviewer reported a new finding for that head, and no thread is open. "Read its review" in
  each reviewer's file says what its clean review looks like.
- Every finding left for that head was rejected with its reason, in this round or an earlier one,
  each thread got a reply and is resolved, and nothing was pushed after that head.

Keep going without asking while every finding is confirmed and fixed, including rounds started by a
push the user asked for. In this loop, ask only for an unclear finding, for a fix that changes an
existing test ("An existing test" in `REVIEW-LOOP.md`), or when 20 rounds have run: **One more
round (Recommended)** / **Reject the open findings, each with its reason** / **Stop**. No finding is
open at the merge (see "Local review loop" in `REVIEW-LOOP.md`).

