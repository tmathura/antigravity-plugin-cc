# reviewer: Codex

A local reviewer ("Reviewers" in `REFERENCE.md`). The shared rules are in `REVIEW-LOOP.md`.

## Readiness check and its fix

Find the newest installed folder once per run:

```bash
ls -d ~/.claude/plugins/cache/openai-codex/codex/*/ | sort -V | tail -1
```

If the command prints nothing, Codex is not installed. The user installs it with:
`/plugin marketplace add openai/codex-plugin-cc`, then `/plugin install codex@openai-codex`.

Then call the script with the literal folder path that was printed, because the worktree guard refuses
`node "$VAR"` with a computed path. Below, `$CODEX` stands for
`<printed folder>scripts/codex-companion.mjs`:

```bash
node "$CODEX" setup --json   # must say "ready": true; if not, tell the user to run /codex:setup
```

## Calls

| Review | Call |
| --- | --- |
| Blind plan | `node "$CODEX" task --prompt-file "<scratchpad>/blind-plan-<n>.md"` |
| Plan review, a plan-mode plan or a bug triage assessment | `node "$CODEX" task --prompt-file "<the prompt file>"` |
| Spec review, and other uncommitted work | `node "$CODEX" adversarial-review --wait --scope working-tree '<focus text>'` |
| Branch review, committed code | `node "$CODEX" adversarial-review --wait --scope branch --base origin/main '<focus text>'` |

`task` without `--write` is read-only, and it starts a fresh thread, so it cannot see this session.

## Background call

`exec node "$CODEX" <the arguments above>`, as "Background calls" in `REVIEW-LOOP.md` says. Start a
foreground call with `exec` too, because it can become a background call.

Codex keeps one server for each folder it ran in. The server goes on after the call. On Windows it
locks the folder. To end the server of one worktree, run this from the main checkout. `<printed folder>`
is the one from the readiness check:

```bash
(cd "<worktree path>" && test -f .git && node --input-type=module -e '
import { pathToFileURL } from "node:url";
const codex = await import(pathToFileURL(process.argv[1]));
const server = codex.loadBrokerSession(process.cwd());
if (server) {
  setTimeout(() => { throw new Error("The Codex server still runs."); }, 10000).unref();
  await codex.sendBrokerShutdown(server.endpoint);
  while (await codex.waitForBrokerEndpoint(server.endpoint, 100)) await new Promise((r) => setTimeout(r, 200));
  codex.clearBrokerSession(process.cwd());
}
console.log(server ? "The Codex server ended." : "No record of a Codex server.");
' "<printed folder>scripts/lib/broker-lifecycle.mjs")
```

- It asks only the server in this worktree's own record to end, and then removes the record. When the
  server still runs after 10 seconds, the command fails.
- `test -f .git` stops it in an empty folder that stayed behind. There it would find the server of the
  main checkout.
- Do not stop the server by its process number. In an old record, that can be another program.
- If the readiness check printed no folder, skip the command.
- If the command fails, go on with the cleanup, and name the failure in the report.

## Wait and recover

A foreground call that hits the Bash time limit (600000 ms) goes on in the background. When that
happens, or when the output of a call is lost in the same session, do not start the review again. Do
"Wait and recover" in `RECOVERY.md`, with `$CODEX` as its `<reviewer script>`.

## Verdict words

`approve` and `needs-attention`. A `task` call gives only the words that its prompt asks for.

## Skip records

- Not installed or not ready: the PR names it as not available, by its record name `Codex`, in the
  `Review round` line of **Review rounds**.
- No blind plan: the plan comparison says that the plan is missing, and why.

## Outside this file

- `.specify/memory/constitution.md`: the merge rule in "Development workflow", and the review tools in
  Principle II. A change there needs a new version of the constitution.
- `tests/collect-rejected.test.mjs`: the name in sample records. They stay when the reviewer is removed.
- No script and no CI job names Codex as a reviewer. Most other hits for the name are about upstream,
  codex-plugin-cc, and stay.
