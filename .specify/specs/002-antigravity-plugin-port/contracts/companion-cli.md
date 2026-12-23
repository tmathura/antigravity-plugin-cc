# Contract: `antigravity-companion.mjs`

The commands in `plugins/antigravity/commands/*.md` call this script. Its subcommands, flags and
output shapes match upstream `codex-companion.mjs`, apart from the rows marked **changed**. Every
subcommand takes `--cwd <path>` (alias `-C`) and, where upstream does, `--json`.

| Subcommand | Flags | Output | Change from upstream |
| --- | --- | --- | --- |
| `setup` | `--enable-review-gate`, `--disable-review-gate`, `--json` | Setup report: `ready`, `node`, `agy` (was `codex`; adds `missing` and `version`), `auth` (its `authMethod` is the route: `google`, `adc` or `api-key`), `sessionRuntime`, `reviewGateEnabled`, `actionsTaken`, `nextSteps` | **changed**: `agy` key, version floor 1.6.0, sign-in routes, on the ADC route a `GOOGLE_APPLICATION_CREDENTIALS` or `CLOUDSDK_CONFIG` that is set and not fully qualified (an empty value counts as unset) is not ready (named in `nextSteps`), no `npm` field and no `npm` install offer |
| `review` | `--wait`, `--background`, `--base <ref>`, `--scope auto\|working-tree\|branch`, `--model`/`-m`, `--json` | Rendered review text, or the payload with `--json` | **changed**: review prompt with the context inline up to 128 KiB, and in patch files in the review folder above that, instead of the native reviewer |
| `adversarial-review` | Same as `review`, plus focus text | Rendered findings, or the payload | **changed**: schema sent in the prompt |
| `task` | `--background`, `--write`, `--resume-last`, `--resume`, `--fresh`, `--model`/`-m <model>`, `--effort <low\|medium\|high\|xhigh>`, `--prompt-file <path>`, `--context-dir <path>` (internal, gate only), `--json`, prompt text or stdin | Task output, or "started in the background as <id>" | **changed**: no `spark` alias; `--effort` takes `low`, `medium`, `high`, `xhigh` (other values give an error with that list); refused in a repo with `agy` customizations; with `ANTIGRAVITY_COMPANION_STOP_GATE_RUN_ID` set (the review gate) it runs the review profile, and only then takes `--context-dir`, which must resolve inside `<plugin data>/runs/<gate run id>/context` (the run id must be one segment of letters, digits, `-` and `_`; the hook removes that run folder when it ends) (the hook stages the files there); its regular files (no links, no subfolders) it copies into the review folder and names by absolute path in one block appended to the end of the prompt, or through one `work/patches.txt` when those paths push the line above 128 KiB; a gate run passes `--print-timeout 780s`; a prompt above 128 KiB is refused; a prompt of more than one word that is the only argument is not searched for options |
| `args-file` | none | The full path of a file that does not exist yet, in a new private temp folder (internal) | **added**: the slash commands and the rescue subagent put the user's text there, so no shell reads it |
| `task-worker` | `--job-id <id>` | None (internal) | none |
| `task-resume-candidate` | `--json` | `available`, `sessionId`, `candidate`; the candidate also reports its `write` value | **changed**: `write` field (as copilot) |
| `status` | `[job-id]`, `--all`, `--wait`, `--timeout-ms`, `--poll-interval-ms`, `--json` | Status table or one job report | **changed**: a `state.json` that cannot be read is an error (also for `result`, `cancel` and `task-resume-candidate`); the log path comes from the job id |
| `result` | `[job-id]`, `--json` | Stored output, with `Antigravity conversation ID` | **changed**: no resume command; the conversation lives in the plugin's `agy` home for that mode |
| `cancel` | `[job-id]`, `--json` | Cancel report; `turnInterruptAttempted` is always `false` | **changed**: no protocol interrupt (as copilot) |
| `transfer` | | | **dropped** |

`setup`, `review`, `adversarial-review`, `status`, `result` and `cancel` also take `--args-file <path>`, as the last two
arguments: the companion splits the text of that file as it splits a lone argument. It deletes this file, and a
`--prompt-file`, only when `args-file` gave the path. The focus text keeps its quotes, spaces and line breaks,
and a word in quotes is never an option name.

Every subcommand, and the `Stop` and `SessionEnd` hooks, first refuse through `state.mjs`, before it writes anything, when
the plugin data folder and the workspace overlap, a folder below the plugin data folder that the plugin writes to is a link or
resolves outside it (the folders that `agy` makes in its own home are not checked), or the plugin data folder is not fully qualified (on Windows `\x` and `/x` too). The hooks first
apply copilot's `useHookPluginData` (data-model.md), so for them only a bad `CLAUDE_PLUGIN_DATA`
can cause this refusal. The
`Stop` and `SessionEnd` hooks write nothing either, give the refusal as a note on stderr, and exit
0 without blocking (as copilot), so Claude Code started in a home folder outside a repository is
not stopped at every turn. `setup` is the other exception: it writes nothing, and shows the refusal in its report as not
ready, with the path, and exits 0. With `--enable-review-gate` or `--disable-review-gate`, the refusal is an error with exit 1,
because the change cannot be saved (2026-12-22). The `SessionStart` hook writes nothing in the plugin data
folder and checks nothing: after `useHookPluginData` it exports the session id and the folder
that results as `ANTIGRAVITY_COMPANION_PLUGIN_DATA` (`CLAUDE_PLUGIN_DATA` as it is, or the
fallback, as copilot), so a companion command from Claude's Bash tool uses the hooks' folder and
refuses a bad value.

Exit codes: `0` on success; `1` on an error, with the message on stderr; the job's exit status for a
failed review or task, as upstream.
