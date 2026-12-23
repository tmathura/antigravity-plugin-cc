# Bug Assessment: Text after a slash command goes through the shell

- **Slug**: 020-slash-command-text-shell
- **Created**: 2026-12-23
- **Source**: GitHub issue #20, pasted text
- **Verdict**: valid
- **Severity**: high

## Report (summarized)

The command files put `$ARGUMENTS` into a bash command. Bash then runs `$(...)` and backticks, and
changes `$NAME`, `\` and `"`, before the companion starts. The port spec says that no shell reads the
arguments.

## Symptom

`/antigravity:adversarial-review look at $(id)` runs `id`. A focus text with a quoted word, `$HOME` or
`C:\new\x` reaches `agy` changed. The text must arrive as the user typed it, and nothing in it may run.

## Reproduction

1. Stage a change in a git repo.
2. Run `/antigravity:adversarial-review --wait look at $(id) and "two words"`.
3. The focus text in the prompt holds the output of `id`, and the quotes are gone.

## Suspected Code Paths

- `plugins/antigravity/commands/review.md:46,56`, `adversarial-review.md:51,61`: `"$ARGUMENTS"` in a
  bash command.
- `plugins/antigravity/commands/setup.md:10`: `$ARGUMENTS` with no quotes.
- `plugins/antigravity/commands/status.md:8`, `result.md:8`, `cancel.md:8`: `"$ARGUMENTS"` in a `!` line,
  which runs before Claude sees the text.
- `plugins/antigravity/agents/antigravity-rescue.md` and `skills/antigravity-cli-runtime/SKILL.md`: the
  subagent puts the task text in a quoted bash argument.
- `plugins/antigravity/scripts/antigravity-companion.mjs:810`: the focus text is made from split words, so
  quotes and line breaks are lost there too.

## Root Cause Hypothesis

Claude Code replaces `$ARGUMENTS` with the text before bash reads the command, and it does not escape it.
No quoting in a command file can fix that. A second cause is in the companion: it splits the text into
words and joins them with one space. Confidence: high.

## Proposed Remediation

**Preferred**: the text goes through a file.

1. A new companion command, `args-file`, makes a private temp folder and prints the path of a file in it
   that does not exist yet. It prints the real path: Claude Code asks for permission for a Windows short
   path such as `NAME~1`.
2. Each of `setup`, `review`, `adversarial-review`, `status`, `result` and `cancel` gets that path from a
   `!` line that holds no text of the user. Claude writes the raw arguments to the file with the `Write`
   tool, then runs the companion with `--args-file "<path>"`. The command files allow only this file without a
   question: `Edit(//**/antigravity-text-*/text.txt)`. Checked with the real Claude Code: a write to another file
   still needs permission.
3. The companion accepts `--args-file <path>` as the last two arguments of these six commands. It reads
   the text and splits it as it splits a lone argument now. It then deletes the temp folder, but only a
   folder that `args-file` made.
4. The focus text of a review is cut from the raw text: the parts that are not options, with their own
   quotes, spaces and line breaks.
5. The rescue subagent gets the `Write` tool. It runs `args-file`, writes the task text, and runs `task`
   with the existing `--prompt-file`. The companion deletes that file as in step 3, before the task starts, and
   keeps a prompt file of the user. Options stay separate arguments. The subagent passes a model name only when
   it is made of letters, digits, `.`, `_`, `/` and `-`, and an effort only when it is `low`, `medium`, `high` or
   `xhigh`.
6. `review.md` and `adversarial-review.md` use the `--base` value in a git command that estimates the
   size. They do that only when the value is made of letters, digits, `.`, `_`, `/`, `-`, `~`, `^` and `@`.

**Alternatives**:

- A heredoc with a quoted end word. Checked with the real Claude Code: the text arrives unchanged. But a
  text with `${CLAUDE_SESSION_ID}` in it gets the real id, so any end word that a command file can hold
  can also be in the text, and the rest then runs. The issue also forbids it.
- Single quotes: a `'` in the text ends them.

**Files likely to change**:

- the seven files in `plugins/antigravity/commands/`, `agents/antigravity-rescue.md` and
  `skills/antigravity-cli-runtime/SKILL.md`
- `plugins/antigravity/scripts/antigravity-companion.mjs`, `scripts/lib/args.mjs`
- `tests/commands.test.mjs`, `tests/args.test.mjs`, `tests/runtime-review.test.mjs`,
  `tests/runtime-task.test.mjs`, `tests/runtime-jobs.test.mjs`
- `README.md`, `CHANGELOG.md`, and `spec.md` and `contracts/companion-cli.md` of the port spec

**Tests to add or update**:

- For every command file, and for the subagent: `$ARGUMENTS` is in no bash block, `!` line or `Bash(...)`
  call. The six commands use `--args-file`.
- An adversarial review with `$(id)`, backticks, `$HOME`, a quoted word, `C:\new\x` and a line break in
  the file: the prompt that the fake `agy` gets holds the text as typed, and the options still work.
- The temp folder is gone after the run, also for `--prompt-file` and when the task is refused. A file that
  `args-file` did not make stays.
- `status`, `result`, `cancel` and `setup` read their options and job id from the file.
- The tests in `tests/commands.test.mjs` that ask for `"$ARGUMENTS"` in the command change, because the
  issue asks for the opposite.

## Risks & Considerations

- `status`, `result` and `cancel` now need a turn of Claude before they run. Upstream runs them in a `!`
  line. No `!` line can take the text safely.
- Claude copies the text into the file. A real run must show that it arrives unchanged.
- A temp folder whose path holds `$` or a backtick breaks the command. Rejected in the plan review (Codex): an
  unlikely setup.
- Claude Code itself changes `!` before a backtick to `\!`. The plugin cannot see that.

## Open Questions

None.

## Constitution Check

| Principle | Result | Proof or reason |
| --- | --- | --- |
| I. Upstream parity | Met | Command names, options and output stay. The way the text travels is different for security, and the README says so. |
| II. Only reviewed code | Met | Written in this repo. copilot-plugin-cc has not fixed its issue 115. No dependency. |
| III. Documented `agy` interfaces only | Not relevant | No `agy` call changes. |
| IV. Safe by default | Met | This closes a way to run a command from pasted text. The profiles of `agy` do not change. |
| V. Cross-platform | Met | Node makes the folder and the path on each system. The real path avoids the Windows short name. |
| VI. Tested, including failure paths | Met | The tests above, and a real slash command run on Windows. |
