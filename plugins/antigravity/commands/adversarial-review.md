---
description: Run an Antigravity review that challenges the implementation approach and design choices
argument-hint: '[--wait|--background] [--base <ref>] [--scope auto|working-tree|branch] [focus ...]'
disable-model-invocation: true
allowed-tools: Read, Glob, Grep, Bash(node:*), Bash(git:*), Edit(//**/antigravity-text-*/text.txt), AskUserQuestion
---

Run an adversarial Antigravity review through the shared plugin runtime.
Position it as a challenge review that questions the chosen implementation, design choices, tradeoffs, and assumptions.
It is not just a stricter pass over implementation defects.

Raw slash-command arguments:
`$ARGUMENTS`

Arguments file:
!`node "${CLAUDE_PLUGIN_ROOT}/scripts/antigravity-companion.mjs" args-file`

Core constraint:
- This command is review-only.
- Do not fix issues, apply patches, or suggest that you are about to make changes.
- Your only job is to run the review and return Antigravity's output verbatim to the user.
- Keep the framing focused on whether the current approach is the right one, what assumptions it depends on, and where the design could fail under real-world conditions.

Execution mode rules:
- If the raw arguments include `--wait`, do not ask. Run in the foreground.
- If the raw arguments include `--background`, do not ask. Run in a Claude background task.
- Otherwise, estimate the review size before asking:
  - For working-tree review, start with `git --no-optional-locks -c core.fsmonitor=false -c diff.autoRefreshIndex=false status --short --untracked-files=all`.
  - For working-tree review, also inspect both `git --no-optional-locks -c core.fsmonitor=false -c diff.autoRefreshIndex=false diff --shortstat --no-textconv --cached` and `git --no-optional-locks -c core.fsmonitor=false -c diff.autoRefreshIndex=false diff --shortstat --no-textconv`.
  - For base-branch review, use `git --no-optional-locks -c core.fsmonitor=false -c diff.autoRefreshIndex=false diff --shortstat --no-textconv <base>...HEAD`. Do this only when `<base>` is made of letters, digits, `.`, `_`, `/`, `-`, `~`, `^` and `@`. For any other value, skip the estimate and recommend background.
  - Use these git options as written. They stop git from writing `.git/index`, and from starting a `core.fsmonitor` hook or a `textconv` program. Clean filters, such as Git LFS, still run, and so can a `textconv` program in a changed submodule.
  - Treat untracked files or directories as reviewable work for auto or working-tree review even when the `--shortstat` output is empty.
  - Only conclude there is nothing to review when the relevant scope is actually empty.
  - Recommend waiting only when the scoped review is clearly tiny, roughly 1-2 files total and no sign of a broader directory-sized change.
  - In every other case, including unclear size, recommend background.
  - When in doubt, run the review instead of declaring that there is nothing to review.
- Then use `AskUserQuestion` exactly once with two options, putting the recommended option first and suffixing its label with `(Recommended)`:
  - `Wait for results`
  - `Run in background`

Argument handling:
- Before you run the review, write the raw arguments to the arguments file with the `Write` tool, exactly as they are above, without the backticks around them. Write an empty file when there are none.
- Never put any part of the raw arguments in a shell command, because the shell would run a `$(...)` in them.
- Preserve the user's arguments exactly.
- Do not strip `--wait` or `--background` yourself.
- Do not weaken the adversarial framing or rewrite the user's focus text.
- The companion script parses `--wait` and `--background`, but Claude Code's `Bash(..., run_in_background: true)` is what actually detaches the run.
- `/antigravity:adversarial-review` uses the same review target selection as `/antigravity:review`.
- It supports working-tree review, branch review, and `--base <ref>`.
- It does not support `--scope staged` or `--scope unstaged`.
- Unlike `/antigravity:review`, it can still take extra focus text after the flags.

Foreground flow:
- Run:
```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/antigravity-companion.mjs" adversarial-review --args-file "<arguments file>"
```
- Return the command stdout verbatim, exactly as-is.
- Do not paraphrase, summarize, or add commentary before or after it.
- Do not fix any issues mentioned in the review output.

Background flow:
- Launch the review with `Bash` in the background:
```typescript
Bash({
  command: `node "${CLAUDE_PLUGIN_ROOT}/scripts/antigravity-companion.mjs" adversarial-review --args-file "<arguments file>"`,
  description: "Antigravity adversarial review",
  run_in_background: true
})
```
- Do not call `BashOutput` or wait for completion in this turn.
- After launching the command, tell the user: "Antigravity adversarial review started in the background. Check `/antigravity:status` for progress."
