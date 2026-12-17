# Antigravity plugin for Claude Code

Use the Google Antigravity CLI (`agy`) from Claude Code to review code or to hand off coding tasks.

This plugin is a port of OpenAI's [codex-plugin-cc](https://github.com/openai/codex-plugin-cc). It
keeps the same commands and layout, and calls `agy` instead of Codex. It is not made by or connected
to Google or OpenAI.

## Status

Planned. The plugin code does not exist yet. The commands below describe what the first release will
do. The port is tracked in the GitHub issues of this repo.

## What you get

- `/antigravity:review` reviews your changes. It does not change files.
- `/antigravity:adversarial-review` reviews your changes with a focus that you give, and looks hard
  for problems.
- `/antigravity:rescue` hands a task to `agy`. It can run in the background (`--background`) and use
  a model that you pick (`--model`). As in the Codex plugin, `agy` may change files unless you ask
  for read-only work.
- `/antigravity:status`, `/antigravity:result` and `/antigravity:cancel` show, collect and stop
  background jobs.
- `/antigravity:setup` checks that `agy` is installed and signed in. It also turns the review gate on
  or off.
- The `antigravity-rescue` subagent lets Claude hand work to `agy` by itself.
- The optional review gate runs an `agy` review before Claude stops.

## Requirements

- Claude Code.
- Node.js 22 or later.
- The [Google Antigravity CLI](https://antigravity.google/docs/cli/reference/) (`agy`), signed in
  with `agy login`, or set up with `GEMINI_API_KEY` or Google Cloud credentials (`AGY_ADC_AUTH=true`).

## Install

From the first release:

```bash
claude plugin marketplace add tmathura/antigravity-plugin-cc
claude plugin install antigravity@tmathura-antigravity
```

## Differences from the Codex plugin

- Reviews are read-only. `agy` has no read-only mode, so the plugin sets the mode and the permission
  rules on every call. It does not trust the CLI defaults or your `agy` settings, and it refuses to
  run when it cannot make the run read-only.
- The plugin stops `agy` as soon as it sees an unsafe mode or tool. It does not trust the exit code
  alone, because `agy` exits with 0 when it refuses a tool.
- The plugin never uses `--dangerously-skip-permissions`, `--mode auto` or `always-proceed` without
  your approval.
- On Windows, the plugin starts `agy` without a shell. A shell could run text from the repo as a
  command, so this is a security change.
- The plugin needs Node.js 22, not 18.18, the same as its sister repo
  [copilot-plugin-cc](https://github.com/tmathura/copilot-plugin-cc).

Not decided yet: how the plugin talks to `agy`, and whether `/antigravity:transfer` can exist. The
options are `agy -p ... --output-format stream-json` and ACP (`agy acp`). Ticket #2 decides.

## Development

See [docs/development.md](docs/development.md) for the workflow and
[docs/conventions.md](docs/conventions.md) for the rules. The project rules are in the
[constitution](.specify/memory/constitution.md).

## License

Apache-2.0. The plugin is based on codex-plugin-cc by OpenAI, also Apache-2.0. The `LICENSE` and
`NOTICE` files come with the port.
