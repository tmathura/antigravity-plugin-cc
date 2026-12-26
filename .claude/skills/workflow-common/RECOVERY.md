# workflow: recovery

Read a section here only when its case comes up.

## A lost subagent report

A note `agent-<task>.txt` has no line `closed`, or a report does not come. Find the agent with
`ListAgents`, by its ID or by the task name.

- If it runs, wait for its report.
- If it ended, or you cannot list it, ask its ID for the report with `SendMessage`.
- If it cannot be reached, or it gives no report, stop and report it. Start neither the task nor
  another subagent, because a lost subagent can still write.

Check a report that you get in this way as "Check the report before you use it" in "Subagents" in
`REFERENCE.md` says. It then counts as run.

## A failed page build

"Spec review page" in `REFERENCE.md` gives `<folder>`, the noted HEAD and the checks of a report. A
failed build is a step skill that fails, but ask only **Retry (Recommended)** / **Abort**, because a
skipped refresh would push a stale page.

When the build says that the file changed while it ran, somebody wrote the page by hand meanwhile. Keep
that file: do not retry, stop and report it.

Before a retry:

1. Run the first check of the report again (HEAD, the branch, and the files that status lists).
2. Put the page back as the noted HEAD has it, and touch no other file. Run
   `git ls-tree --name-only <HEAD> -- <folder>/review.md`.
   - It prints the path: run
     `git restore --source=<HEAD> --staged --worktree -- <folder>/review.md`.
   - It prints nothing: run `git rm --cached -f --ignore-unmatch -q -- <folder>/review.md`, and
     delete the file if it exists.

   If any of these commands fails, stop and report it.
3. Start again at "Before the call" in step 1 of "Spec review page".

## Wait and recover

A foreground call of a local reviewer that hits the Bash time limit (600000 ms) can still run: the Bash
tool moves it to the background, and its job goes on. Do not start the review again. From then on it is
a background call, so "Background calls" in `REVIEW-LOOP.md` holds for it: the stop, and when it may run
once more. When it moves, start `exec sleep 1200` as its timer, in place of `exec sleep 1800`, so that
it has 30 minutes in all. Its answer is in the output of that background call when it ends.

When that output is lost in the same session, for example after a summary of the conversation, read the
job in the same checkout. (A new session starts a new round and recovers no call.) `<reviewer script>`
is the script path in the reviewer's file:

1. `node "<reviewer script>" status --json` lists the jobs. The job of the call has its `kind` and a
   `startedAt` in the seconds after the call began. An earlier round can have a job of the same kind.
   When no single job fits and a job of that kind is still active, handle the call as one that was
   stopped: it does not run again. When none is active, handle it as a call that ended with no report.
2. `node "<reviewer script>" status <job-id> --wait`, with the longest Bash timeout (600000 ms), waits
   240 seconds at most. Run it again while the job is still active, until 30 minutes after its
   `startedAt`. A job that is still active then is stopped with
   `node "<reviewer script>" cancel <job-id>`, and does not run again.
3. When the job is `completed`, `node "<reviewer script>" result <job-id>` prints the whole answer.
   Handle a job that failed, or that completed with no report, as "Background calls" says: it never
   counts as `approve`, and it runs once more only when it was not the retry. A `cancelled` job does
   not run again.

## A stopped step 4 of workflow-ticket

The issue exists already: never create it again. Fix the cause. Then run `workflow-ticket` with the
issue (`#<n>`) and the planning folder by its name without the number, in place of a draft. It does only
step 4. Each part of that step is safe to run again.

If the unnumbered folder is gone and `$MAIN/<parent>/NNN-<name>` exists for `#<n>`, check that the
numbered folder is untracked (`git -C "$MAIN" ls-files <numbered folder>` prints nothing; if not, stop
and report). Then skip the first point of step 4 (both checks and the `mv`), and do the
rest.
