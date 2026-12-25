# reviewer: Copilot CLI

A local reviewer ("Reviewers" in `REFERENCE.md`). The shared rules are in `REVIEW-LOOP.md`.

## Readiness check and its fix

Find the newest installed folder once per run:

```bash
ls -d ~/.claude/plugins/cache/tmathura-copilot/copilot/*/ | sort -V | tail -1
```

If the command prints nothing, Copilot CLI is not installed. The user installs it with:
`claude plugin marketplace add tmathura/copilot-plugin-cc`, then
`claude plugin install copilot@tmathura-copilot`.

Then call the script with the literal folder path that was printed. Inside a ticket worktree, the
worktree guard refuses `node "$VAR"` with a computed path. Below, `$COPILOT` stands for
`<printed folder>scripts/copilot-companion.mjs`:

```bash
node "$COPILOT" setup --json   # must say "ready": true; if not, tell the user to run /copilot:setup
```

## Calls

| Review | Call |
| --- | --- |
| Blind plan | `node "$COPILOT" task --prompt-file "<scratchpad>/blind-plan-<n>.md"` |
| Plan review, a plan-mode plan or a bug triage assessment | `node "$COPILOT" task --prompt-file "<the prompt file>"` |
| Spec review, and other uncommitted work | `node "$COPILOT" adversarial-review --wait --scope working-tree '<focus text>'` |
| Branch review, committed code | `node "$COPILOT" adversarial-review --wait --scope branch --base origin/main '<focus text>'` |

`task` without `--write` is read-only, and it starts a fresh thread, so it cannot see this session.

## Background call

`exec node "$COPILOT" <the arguments above>`, as "Background calls" in `REVIEW-LOOP.md` says. Start a
foreground call with `exec` too, because it can become a background call (below).

## Wait and recover

A foreground call that hits the Bash time limit (600000 ms) can still run: the Bash tool moves it to
the background, and its job goes on. Do not start the review again. From then on it is a background
call, so "Background calls" in `REVIEW-LOOP.md` holds for it: the stop, and when it may run once
more. When it moves, start `exec sleep 1200` as its timer, in place of `exec sleep 1800`, so that it has
30 minutes in all. Its answer is in the output of that background call when it ends.

When that output is lost in the same session, for example after a summary of the conversation, read the
job in the same checkout. (`status` shows only the jobs of its own session. A new session starts a new
round and recovers no call.)

1. `node "$COPILOT" status --json` lists the jobs. The job of the call has its `kind` and a `startedAt` in
   the seconds after the call began. An earlier round can have a job of the same kind.
   When no single job fits and a job of that kind is still active, handle the call as one that was
   stopped: it does not run again. When none is active, handle it as a call that ended with no report.
2. `node "$COPILOT" status <job-id> --wait`, with the longest Bash timeout (600000 ms), waits 240 seconds at
   most. Run it again while the job is still active, until 30 minutes after its `startedAt`. A job that
   is still active then is stopped with `node "$COPILOT" cancel <job-id>`, and does not run again.
3. When the job is `completed`, `node "$COPILOT" result <job-id>` prints the whole answer. Handle a job that
   failed, or that completed with no report, as "Background calls" says: it never counts as `approve`,
   and it runs once more only when it was not the retry. A `cancelled` job does not run again.

## Verdict words

`approve` and `needs-attention`. A `task` call gives only the words that its prompt asks for.

## Skip records

- Not installed or not ready: the PR names it as not available, by its record name `Copilot`, in the
  `Review round` line of **Review rounds**.
- No blind plan: the plan comparison says that the plan is missing, and why.

## Outside this file

- `.specify/memory/constitution.md`: the merge rule in "Development workflow", and the review tools in
  Principle II. A change there needs a new version of the constitution.
- `tests/collect-rejected.test.mjs`: the name in sample records. They stay when the reviewer is removed.
- No script and no CI job names Copilot CLI as a reviewer. Most other hits for the name are about the
  sister repo, copilot-plugin-cc, and stay.
