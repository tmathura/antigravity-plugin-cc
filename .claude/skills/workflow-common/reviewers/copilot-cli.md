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

Then call the script with the literal folder path that was printed, because the worktree guard refuses
`node "$VAR"` with a computed path. Below, `$COPILOT` stands for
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
foreground call with `exec` too, because it can become a background call.

## Wait and recover

A foreground call that hits the Bash time limit (600000 ms) goes on in the background. When that
happens, or when the output of a call is lost in the same session, do not start the review again. Do
"Wait and recover" in `RECOVERY.md`, with `$COPILOT` as its `<reviewer script>`.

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
