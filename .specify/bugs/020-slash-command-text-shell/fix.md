# Bug Fix: Text after a slash command goes through the shell

- **Slug**: 020-slash-command-text-shell
- **Fixed**: 2026-12-23
- **Assessment**: ./assessment.md
- **Status**: applied

## Summary

The text after a slash command now goes through a temp file that Claude writes and the companion reads and
deletes. No command file puts it in a shell command, and the focus text of a review stays as typed.

## Changes

| File | Change | Notes |
|------|--------|-------|
| `plugins/antigravity/commands/*.md` | modified | Six commands use `args-file` and `--args-file`. All seven allow only the handoff file to be written without a question |
| `plugins/antigravity/agents/antigravity-rescue.md`, `skills/antigravity-cli-runtime/SKILL.md` | modified | The task text goes through `--prompt-file`; only a safe model name or effort goes in the command |
| `plugins/antigravity/scripts/antigravity-companion.mjs` | modified | `args-file`, `--args-file`, focus text cut from the raw text |
| `plugins/antigravity/scripts/lib/args.mjs` | modified | `splitRawArguments` gives each token its place; `cutRawText` |
| `plugins/antigravity/scripts/lib/fs.mjs` | modified | `createTextFilePath`, `takeTextFile` |
| `README.md`, `CHANGELOG.md`, port spec (`spec.md`, `contracts/companion-cli.md`, `call-site-map.md`) | modified | The difference from upstream |

## Tests Added or Updated

- `tests/commands.test.mjs`: no command puts the user's text in a shell command, and nothing but the handoff file
  is allowed. The checks that asked for `"$ARGUMENTS"` in a command now ask for the file.
- `tests/runtime-review.test.mjs`: the text reaches `agy` as typed, without its options; the file is removed; a
  file of the user stays.
- `tests/runtime-task.test.mjs`: a prompt file of the plugin is removed, also when the task is refused; `setup` and
  the job commands read their options and job id from the file.
- `tests/args.test.mjs`: text cut out of a raw command keeps its quotes and line breaks.

## Local Verification

- `npm run build`, `npm run check-version`, `claude plugin validate .`: pass.
- `npm test`: Windows 784 pass, 0 fail, 61 skipped. Linux (Docker, Node 22) 819 pass, 0 fail, 20 skipped.
- Real Claude Code on Windows, default permission mode: see `test.md`.

## Deviations from Assessment

- `call-site-map.md` of the port spec also changed, to keep it in step with the code.
- The tests of the job commands are in `tests/runtime-task.test.mjs`, not in `tests/runtime-jobs.test.mjs`, because its
  helpers already run a finished background task.
- 2026-12-23, review round 1 (Codex): a word in quotes, such as `"--base"` in a focus text, is text and never an option
  name. A quoted value of an option still works.
- 2026-12-23, review round 2 (Codex, Copilot): a line break after an option in the middle of a focus text stays.
- 2026-12-23, PR review round 1 (Copilot, CodeRabbit): a line break before such an option stays too. The rescue agent does
  not run `task` with an effort value that is not valid. The README names the option values that a shell command can hold.

## Follow-ups

- The same defect is open in codex-plugin-cc and copilot-plugin-cc (its issue 115).
