# workflow: PR review loop

## PR review loop

Online reviewers ("Reviewers" in `REFERENCE.md`) review a PR that is not a draft. Treat every
reviewer's findings the same way. "Commands", "Subagents", "Checking review findings" and "Spec review
page" below are in `REFERENCE.md`.

Each round:

1. **Request.** Get the head SHA (`git rev-parse HEAD`) and the PR number. For each online reviewer,
   read its file in `reviewers/`, and do what "Request a review" there says for this head.
2. **Wait for every online reviewer on the current head.** First read "Wait and try again" in the file
   of each one: it can skip that reviewer for this head and give a flag for the poll. One poll waits for
   all the others, in the background (`run_in_background: true`):

   ```bash
   node .claude/skills/workflow-common/poll-reviews.mjs <head sha> <pr number> [<flags from a reviewer's file>]   # 60 tries, 30 s apart
   ```

   Exit 0: every reviewer that it waited for is done. Exit 1: timed out; it prints which reviewer is
   still pending. Read "Wait and try again" in that reviewer's file before the timeout rule at the end
   of this section.
   Exit 2: bad arguments (the SHA must be the full 40 characters), or `gh failed`: `gh` failed for 10
   minutes, or still failed when the time ran out. `gh failed` says nothing about a reviewer, so it is
   not a timeout. Poll once more. If that ends with `gh failed` too, stop and report the error. Any
   other exit code belongs to one reviewer: "Wait and try again" in its file says what to do.

   Never push while a reviewer is still working: a push can cancel its review. Make fixes locally and
   push after the poll ends. This holds between a poll that ended early and the next poll too.
3. **Read everything.** For each online reviewer, "Read its review" in its file says where its
   findings live. Read the whole body of every online review since the last round, on any commit,
   because a body can hold findings with no thread. Read each reviewer's summary comment too. Then read
   every thread, resolved or not:

   ```bash
   gh api graphql -F owner=tmathura -F repo=antigravity-plugin-cc -F n=<pr> -f query='
     query($owner:String!,$repo:String!,$n:Int!){ repository(owner:$owner,name:$repo){ pullRequest(number:$n){
       reviews(last:100){ totalCount pageInfo{ startCursor } nodes{ author{login} commit{oid} state body } }
       reviewThreads(last:100){ totalCount pageInfo{ startCursor } nodes{ id isResolved isOutdated path line
         comments(first:100){ totalCount pageInfo{ endCursor } nodes{ databaseId author{login} body } } } } } } }'
   gh api --paginate repos/tmathura/antigravity-plugin-cc/issues/<pr>/comments --jq '.[] | select(.user.type == "Bot")'
   ```

   Run each command in its own call, with `> "<scratchpad>/<name>.json"` at its end. `gh` prints the JSON as
   one long line, and a tool call cuts a long output. So read the whole file in parts of 25 lines, with
   `fold -s -w 1000 "<file>" | sed -n '1,25p'`, then `'26,50p'`, and so on. `fold` can break a cursor or an
   id over two lines: join it again before you use it.

   When the `totalCount` of a list is higher than the number of entries you read, read its other pages
   too: `before:` with the `startCursor`, or for the comments of a thread `after:` with the
   `endCursor`. Do this before step 4, so that all findings are handled in the same round.

   A finding that lives only in a review body gets one PR comment (`gh pr comment <pr> --body-file
   "<file>"`) that says what happened to it.

4. **Check the findings** ("Checking review findings"). Here and in steps 5 and 6, the first check, the
   fixes to code and the commands run in a subagent, and the main session fixes text ("Subagents"). Fix
   the confirmed ones, and run the commands from "Commands". With bug triage, each fix to code in these
   steps follows "A later fix" in `BUG-TRIAGE.md`, with its new run of the bug test. When fixes in one of
   these steps change the ticket's spec folder, do "The analyze passes" (`REFERENCE.md`) right after
   them, before the commands. If nothing was changed, skip steps 5 to 7, and make no commit, because
   each push starts every online review again:
   - First add the record of the round to **Review rounds** in the present PR body
     (`gh pr view <n> --json body --jq .body`), in the form of step 6, with
     `gh pr edit <n> --body-file "<file>"`. Do this before any reply, so that no round looks finished
     without its record. A `not applied:` line goes under **State**. Before this edit, and before each
     other direct edit of the PR body, do "The check of a text" in `SENSITIVE-TEXT.md` on the file.
   - Then reply and resolve (step 8), and check the loop's end rule below.

   A stop in the middle of a round also writes its record in the PR body first. Each finding that is
   still open gets a `not applied:` line under **State**.
5. **Run a local review round on the fixes** (`REVIEW-LOOP.md`): each ready local reviewer, with the
   working-tree call of its file and the findings as the focus. Check its findings too. If you fix any
   of them, run the commands again. Repeat this step until an end condition of `REVIEW-LOOP.md` ends it.
   Its end line goes in the commit body of step 6.
6. **Review the diff.** Read "Code review round" in `REVIEW-LOOP.md` before this step. Run `code-review`
   on the working diff, with the list of rejected findings, then the docs check of `workflow-manual`
   Step 7, both with the skip sentence. Check the findings, fix the confirmed ones, run the commands
   again, and repeat until no confirmed finding is left, apart from one that has a `not applied:` line.
   Then **commit** with `workflow-commit` and the description `Address PR review round <k>`. `<k>` is one
   more than the highest round in these commits and in the PR body. The body has the form of "The
   record" in `REVIEW-LOOP.md`, without `reviewed head:`. Its first line starts with
   `PR review round <k> (...)` and names the online reviewers, and then the reviewers of steps 5 and 6
   when they ran. An online reviewer gives no fixed verdict words: write `clean` or `<n> findings`.
   When the round changed the spec folder, the body also has the findings of the analyze passes and the
   `Analyze:` line, as "Code review round" says.
   The commit holds every change of the ticket. A change made after the reviews of steps 5 and 6 have
   ended goes through both again before the push.
7. **Push and rewrite the PR body** with `workflow-pr`. It does "Spec review page" before it pushes.
8. **Reply to every thread and resolve it.** Say what was done, or why the finding was rejected. Write
   the reply to a file and pass it with `-F body=@<file>`:

   ```bash
   gh api -X POST repos/tmathura/antigravity-plugin-cc/pulls/<pr>/comments/<comment databaseId>/replies -F body=@"<file>"
   gh api graphql -f query='mutation($id:ID!){ resolveReviewThread(input:{threadId:$id}){ thread{ isResolved } } }' -F id=<thread id>
   ```

9. If you pushed, the push starts new reviews: go back to step 1.

**Trigger again.** Before each command that triggers a reviewer again, check that
`gh pr view <n> --json headRefOid --jq .headRefOid` still prints the head SHA of this round. If it
prints another commit, somebody else pushed: do not trigger, stop and report it. A trigger command that
fails is run once more. If it fails again, stop and report the error; it does not count as a trigger.

If the poll times out (exit 1), first read "Wait and try again" in the file of each pending reviewer: it
can skip the reviewer, or say that this was no timeout. Trigger each one that is still pending again
once, as that section says, and poll again. If that poll times out too, read the section again first.
Only for a reviewer that really timed out, ask: **Wait longer (Recommended)** / **Treat <reviewer> as
unavailable** / **Stop**. An unavailable reviewer counts as done for this head. Name it, as not
available, in the PR body's **Review rounds** right away, with `gh pr edit` as in step 4, because
fixes can still wait for their commit; the constitution allows the merge only when the PR says so.

Each time a reviewer becomes not available, read "Wait and try again" again in the file of each reviewer
that was skipped for this head: the skip can depend on the other reviewer. A reviewer that the user
marked unavailable stays so.

The loop ends only when each reviewer is done with the current head (a poll that waited for it exits 0,
or exits 1 and does not name it as pending) or is marked not available for that head (by the user, or by
"Wait and try again" in its file), all its reviews have been read, and one of these is true:

- No reviewer reported a new finding for that head, and no thread is open. "Read its review" in
  each reviewer's file says what its clean review looks like.
- Every finding left for that head was rejected with its reason, in this round or an earlier one,
  each thread got a reply and is resolved, and nothing was pushed after that head.

Keep going without asking while every finding is confirmed and fixed, including rounds started by a
push the user asked for. In this loop, ask only for an unclear finding, for a finding that changes the
scope ("Checking review findings"), for a fix that changes an existing test ("An existing test" in
`REVIEW-LOOP.md`), or when 20 rounds have run: **One more round (Recommended)** / **Reject the open
findings, each with its reason** / **Stop**. No finding is open at the merge.
