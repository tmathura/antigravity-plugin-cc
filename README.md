# Antigravity plugin for Claude Code

Use the Google Antigravity CLI (`agy`) from Claude Code to review code or to hand off coding tasks.

This plugin is a port of OpenAI's [codex-plugin-cc](https://github.com/openai/codex-plugin-cc). It
keeps the same commands and layout, and calls `agy` instead of Codex. It is not made by or connected
to Google or OpenAI.

## Status

In progress. The repo is a Claude Code marketplace with an empty `antigravity` plugin (version
`0.1.0`), which has no commands yet. The commands below describe what the first release will do. The
port is tracked in the GitHub issues of this repo.

## What you get

- `/antigravity:review` reviews your changes. It does not change files.
- `/antigravity:adversarial-review` reviews your changes with a focus that you give, and looks hard
  for problems.
- `/antigravity:rescue` hands a task to `agy`. It can run in the background (`--background`) and use
  a model that you pick (`--model`). A task is read-only unless it runs with `--write`. As in the
  Codex plugin, the rescue subagent adds `--write`, except when you ask for read-only work or only
  want a review, a diagnosis or research without edits.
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
  with `agy login`. A Gemini API key also works: set `GEMINI_API_KEY` and `modelProvider: gemini`, as
  in [Google's setup guide](https://antigravity.google/docs/install/#using-a-gemini-api-key). Google
  Cloud credentials work with `AGY_ADC_AUTH=true`. So far only the `agy login` route on Windows has
  been tested with a real `agy`; macOS, Linux, the API key and the Google Cloud routes are not yet.

## Install

From the first release:

```bash
claude plugin marketplace add tmathura/antigravity-plugin-cc
claude plugin install antigravity@tmathura-antigravity
```

## Differences from the Codex plugin

- Reviews, the review gate and tasks without `--write` are read-only. `agy` has no read-only mode, so
  the plugin sets the mode and the permission rules on every call (security). It does not trust the
  CLI defaults or your `agy` settings. It refuses to run in a repo whose `.agents`, `.agent`,
  `_agents` or `_agent` folder or `.gemini/config.json` `agy` would load, because those can run code
  or change settings. If it cannot make a run read-only, it refuses to run.
- `--write` gives `agy` the fewest permissions that do the job (security).
- The plugin stops `agy` as soon as it sees an unsafe mode or tool. It does not trust the exit code
  alone, because `agy` exits with 0 when it refuses a tool (correctness).
- `--dangerously-skip-permissions`, `--mode auto`, `always-proceed` and flags with the same effect
  never run outside a throwaway test repo without your approval. An approval never removes the rules
  for a read-only run (security).
- On Windows, the plugin starts every child process, such as `agy` and `git`, without a shell. A
  shell could run text from the repo as a command (security).
- The plugin needs Node.js 22, not 18.18. Node 22 expands the `node --test` glob on Windows, and
  Node 18 no longer gets security fixes (platform support and security).
- There is no type generation step (`prebuild`) and no `.generated` folder. `agy` has no types to
  generate (`agy` cannot do the same thing).
- CI runs on Ubuntu, macOS and Windows, not only Ubuntu, because the plugin must work on all three
  (platform support). It does not install `agy`: the tests use a fake `agy`, so they need no network
  and no login (correctness). It runs on each push to `main` too, so each merge commit gets its own
  run, and it runs `npm run check-version`, so a version that differs between the manifests fails
  before a merge (correctness). Its checkout keeps no git token (`persist-credentials: false`,
  security).
- The tests start every child process without a shell, also on Windows (security).

Decided in ticket #2: the plugin runs `agy` in print mode with stream JSON, one process per run.
There is no `/antigravity:transfer`, because `agy` has no documented way to import a Claude Code
transcript. The design and its evidence are in
[`.specify/specs/002-antigravity-plugin-port/`](.specify/specs/002-antigravity-plugin-port/).

Known limits, the same as in the Copilot plugin, are listed in the spec under "Accepted limits".
One of them is about `agy` itself: the repo's `AGENTS.md` and `GEMINI.md` load without checks, as
the Copilot plugin's instruction files do. An `@` mention in them can make `agy` read a file that a
link inside the repo points to outside it.

Start Claude Code in a project folder. In your home folder, outside a repository, the plugin
refuses every command, because its own data folder would be inside the folder `agy` works in.

## Development

See [docs/development.md](docs/development.md) for the workflow and
[docs/conventions.md](docs/conventions.md) for the rules. The project rules are in the
[constitution](.specify/memory/constitution.md).

## License

Apache-2.0. The plugin is based on codex-plugin-cc by OpenAI, also Apache-2.0. See
[LICENSE](LICENSE) and [NOTICE](NOTICE).
