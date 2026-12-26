---
kind: "issue"
number: 20
title: "Keep the text after a slash command away from the shell"
state: "closed"
state_reason: "completed"
labels: ["bug"]
author: "tmathura"
created_at: "2026-12-23T00:34:49Z"
closed_at: "2026-12-23T02:27:28Z"
url: "https://github.com/tmathura/antigravity-plugin-cc/issues/20"
headings: ["Problem","Expected behaviour","Solution requirements","Acceptance criteria","Plan comparison"]
---

# Issue #20: Keep the text after a slash command away from the shell

Raw copy from GitHub. Do not edit: `npm run history -- export` rewrites this file.

***

**Body** by `tmathura`, 2026-12-23T00:34:49Z, https://github.com/tmathura/antigravity-plugin-cc/issues/20

## Problem

The slash commands put the text that the user types into a bash command, inside double quotes: `review "$ARGUMENTS"` (`plugins/antigravity/commands/review.md`, lines 46 and 56) and `adversarial-review "$ARGUMENTS"` (`plugins/antigravity/commands/adversarial-review.md`, lines 51 and 61). `plugins/antigravity/commands/setup.md` line 10 has no quotes at all.

Double quotes do not stop `$(...)`, backticks, `$NAME`, `\` or `"`. So `/antigravity:adversarial-review look at $(id)` runs `id` before the companion starts, and a focus text with a quoted word or `$NAME` reaches `agy` changed.

The risk is mostly a mistake by the user, or a pasted text from a source they do not trust. The same code is in codex-plugin-cc, and in copilot-plugin-cc (its issue 115, open). The port spec says that no shell reads the arguments (`.specify/specs/002-antigravity-plugin-port/spec.md`, "Edge Cases"), so the plugin does not do what its spec says.

Found in the reviews of #6 (PR #19).

## Expected behaviour

The text after a slash command reaches the companion as the user typed it. Nothing in it runs as a shell command.

## Solution requirements

- Choose one way to pass the text that bash does not read, and use it in every command file: `setup`, `review`, `adversarial-review`, and the commands that #7 adds. For example, Claude writes the text to a file with the file tool, and the companion reads that file.
- Look first at how copilot-plugin-cc fixes its issue 115, if it has done so by then.
- The flags in the text must work as before.
- Record the difference from upstream in the README section "Differences from the Codex plugin" (security).
- Do this before the first release (#9).

## Acceptance criteria

- [x] `/antigravity:adversarial-review` with `$(id)`, backticks, `$HOME`, a quoted word and `C:\new\x` in the focus text sends them to `agy` as typed, and nothing in them runs.
- [x] No command file puts `$ARGUMENTS` into a bash command.
- [x] A test checks this for every command file.
- [x] A real run of one slash command with such a text is recorded in the PR.
- [x] `npm test`, `npm run build`, `npm run check-version` and `claude plugin validate .` pass.


## Plan comparison

- **Agree:** Claude, Codex and Copilot chose the same way: Claude writes the text to a temp file with the `Write` tool, and the companion reads it through a new option and deletes it. All three also change the rescue subagent.
- **Taken from Codex:** the focus text must keep its quotes and spaces in the companion too, and the `--base` value must stay out of the git commands that estimate the size.
- **Not taken from Copilot:** parsing the rescue options in the companion from the same file. `task` already has `--prompt-file`, so the text goes there and the options stay separate arguments.
- **Dropped by Claude:** a quoted heredoc. A text with `${CLAUDE_SESSION_ID}` can close it.

Bug notes: .specify/bugs/020-slash-command-text-shell/
