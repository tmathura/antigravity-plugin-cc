# Antigravity plugin for Claude Code

Use the Google Antigravity CLI (`agy`) from Claude Code to review code or to hand off coding tasks.

This plugin is a port of OpenAI's [codex-plugin-cc](https://github.com/openai/codex-plugin-cc). It
keeps the same commands and layout, and calls `agy` instead of Codex. It is not made by or connected
to Google or OpenAI.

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
- The optional review gate runs an `agy` review before Claude stops. When `agy` finds a problem, Claude goes on
  working. It is off until you run `/antigravity:setup --enable-review-gate`.

## Requirements

- Claude Code.
- Node.js 22 or later.
- Git, for reviews and tasks, also for a task in a folder that is no repo: the plugin asks git where the git
  folder is, to protect it. Setup works without it.
- The [Google Antigravity CLI](https://antigravity.google/docs/cli/reference/) (`agy`), signed in
  with `agy login`. A Gemini API key also works: set `GEMINI_API_KEY` and `modelProvider: gemini`, as
  in [Google's setup guide](https://antigravity.google/docs/install/#using-a-gemini-api-key). Google
  Cloud credentials work with `AGY_ADC_AUTH=true`. So far only the `agy login` route on Windows has
  been tested with a real `agy`; macOS, Linux, a valid API key and the Google Cloud route are not yet.
  The details are in [docs/configuration.md](docs/configuration.md). How to look after background jobs is in
  [docs/operations.md](docs/operations.md).

## Install

Add the marketplace and install the plugin:

```bash
claude plugin marketplace add tmathura/antigravity-plugin-cc
claude plugin install antigravity@tmathura-antigravity
```

Inside Claude Code you can use `/plugin marketplace add tmathura/antigravity-plugin-cc` and
`/plugin install antigravity@tmathura-antigravity` instead. Then start a new session: the plugin's session
hook tells the commands where the plugin keeps its jobs, and it runs only when a session starts.

Then check your setup:

```bash
/antigravity:setup
```

If `agy` is not signed in, run `!agy login`.

A simple first run, in a repo with a change that you have not committed yet:

```bash
/antigravity:review --background
/antigravity:status
/antigravity:result
```

`/antigravity:status` returns at once. Run `/antigravity:result` when the status shows that the job has ended.

## Usage

### `/antigravity:review`

Reviews your uncommitted changes, or your branch against a base branch such as `main`. It does not
change files.

| Flag | What it does |
| --- | --- |
| `--base <ref>` | Review the branch against `<ref>`. |
| `--scope auto\|working-tree\|branch` | Choose the target. `auto` (the default) reviews the working tree when it has changes, and the branch otherwise. |
| `--wait` | Run in the foreground. |
| `--background` | Run as a Claude background task. Without `--wait` or `--background`, Claude estimates the size and asks. |
| `--model <model>` | A model name that your `agy` accepts. Without it, `agy` uses its default. |

It takes no focus text. Use `/antigravity:adversarial-review` for that.

```bash
/antigravity:review
/antigravity:review --base main
```

### `/antigravity:adversarial-review`

Questions the chosen approach: its assumptions, trade-offs and failure modes. It takes the same flags
as `/antigravity:review`, and focus text after the flags. The answer has a verdict, findings with file and
lines, and next steps. It does not change files.

```bash
/antigravity:adversarial-review --base main check the retry design
/antigravity:adversarial-review --background look for race conditions
```

### `/antigravity:rescue`

Hands a task to `agy` through the `antigravity:antigravity-rescue` subagent. The subagent lets `agy` change files,
unless you ask only for a review, a diagnosis or research. `agy` cannot run commands in a task.

| Flag | What it does |
| --- | --- |
| `--background` | Run the subagent in the background. |
| `--wait` | Run the subagent in the foreground (the default). |
| `--resume` | Continue the latest task of this Claude session. It keeps its access: a task that could change files still can. |
| `--fresh` | Start a new task. Without `--resume` or `--fresh`, the command offers to continue the latest task. |
| `--model <model>` | A model name that your `agy` accepts. Without it, `agy` uses its default. |
| `--effort <level>` | Reasoning effort: `low`, `medium`, `high` or `xhigh`. |

```bash
/antigravity:rescue investigate why the tests started failing
/antigravity:rescue --background fix the failing test with the smallest safe patch
/antigravity:rescue --resume apply the top fix from the last run
```

You can also ask Claude in your own words, for example "Ask Antigravity to find the cause of this error".

### `/antigravity:status`

Shows the running and recent jobs of this Claude session. With a job id, it shows that job.

| Flag | What it does |
| --- | --- |
| `--all` | List every job of the session, not only the newest ones. |
| `--wait` | With a job id: wait for the job to end. |
| `--timeout-ms <ms>` | The longest wait, 4 minutes by default. |

### `/antigravity:result`

Shows the stored output of a job that has ended: `/antigravity:result`, or `/antigravity:result <job id>`.

### `/antigravity:cancel`

Stops an active background job: `/antigravity:cancel`, or `/antigravity:cancel <job id>`.

### `/antigravity:setup`

Checks that `agy` is installed, is a supported version and is signed in.

| Flag | What it does |
| --- | --- |
| `--enable-review-gate` | Turn the review gate on for this workspace. |
| `--disable-review-gate` | Turn it off. |

When the review gate is on, a `Stop` hook runs a read-only `agy` review before Claude stops. If the review finds
a problem, Claude goes on and fixes it first.

> [!WARNING]
> The review gate can start a long loop between Claude and `agy`, and can use up your `agy` quota quickly.
> Turn it on only when you watch the session.

[docs/operations.md](docs/operations.md) says how to look after jobs, and
[docs/architecture.md](docs/architecture.md) describes the code.

## Differences from the Codex plugin

- Reviews, the review gate and tasks without `--write` are read-only. `agy` has no read-only mode, so
  the plugin sets the mode and the permission rules on every call (security). It does not trust the
  CLI defaults or your `agy` settings. It refuses to run in a repo whose `.agents`, `.agent`,
  `_agents` or `_agent` folder or `.gemini/config.json` `agy` would load, because those can run code
  or change settings. If it cannot make a run read-only, it refuses to run.
- `--write` gives `agy` the fewest permissions that do the job (security).
- Setup checks the sign-in route that is in use: a Google account, Google Cloud credentials or a Gemini
  API key. `agy` has no single command that checks all three (`agy` cannot do the same thing).
- The setup report with `--json` has `agy` in place of `codex`, with the found `version` and `missing`, and
  `auth.requiresGoogleAuth` in place of `auth.requiresOpenaiAuth`. `auth.authMethod` is `google`, `adc` or `api-key`.
  They describe another CLI (correctness).
- The plugin refuses an `agy` that is older than 1.6.0, the oldest version that it was checked with (correctness).
- Setup does not offer to install the CLI, and its report has no `npm` field, because `agy` has no npm package. It names the install page
  (`agy` cannot do the same thing).
- There is no `spark` model name, because it stands for a Codex model. `--effort` takes `low`, `medium`, `high` and
  `xhigh`, but not `none` or `minimal`, because `agy` does not have them (`agy` cannot do the same thing).
- Each run uses one of three profiles (review, read, write). Each profile has its own `agy` home folder
  in the plugin data folder, so your own `agy` settings and saved approvals do not count (security).
- The temp folder of a run is its working folder, because `agy` lets its file tools read and write the
  temp folder (security).
- Each run turns off the self-updater of `agy` with the variable from Google's docs, because it writes to the install folder, so the version that was
  checked is the version that runs (correctness, security).
- Each run starts its own `agy` process. There is no broker that shares one server between runs, because Google's
  docs for `agy` describe no way to do that (`agy` cannot do the same thing).
- `agy` must start within 60 seconds, and the version and sign-in checks have time limits too. A hung
  `agy` would otherwise hold the command forever (correctness). A review or a task has no time limit after its start.
- On macOS and Linux, a relative entry in your `PATH` counts from the folder where the command starts, so
  the version check and the run use the same `agy`. Setup looks up `node` from there too, not from the folder
  that `--cwd` names (correctness).
- `agy` starts without `GIT_DIR`, `GIT_COMMON_DIR` and `GIT_WORK_TREE`, because a relative path in them can mean
  another folder there. A write run protects the git folders that they name and the ones on the disk (security).
- When `agy` ends but a program that it started still holds its output, the run fails after 5 seconds and does not
  wait. A message about a refused tool could be missing (correctness).
- The plugin stops `agy` as soon as it sees an unsafe mode or tool. It does not trust the exit code
  alone, because `agy` exits with 0 when it refuses a tool (correctness).
- `--dangerously-skip-permissions`, `--mode auto`, `always-proceed` and flags with the same effect
  never run outside a throwaway test repo without your approval. An approval never removes the rules
  for a read-only run (security).
- The plugin starts every child process, such as `agy` and `git`, without a shell, also on Windows. A
  shell could run text from the repo as a command (security).
- On Windows, a program such as `git.exe` in your repo does not run in place of the real one, unless
  your own PATH names that folder, such as with `.` (security).
- When `taskkill` fails, the plugin waits a short time for the processes of the job to end, and names
  each one that still runs. It counts a child that already ended as stopped, and knows an ended process
  in any system language. A `taskkill` that does not end gets at most 12 seconds (correctness).
- A progress line that cannot be written to the job log does not fail the run. A run that prints
  its progress shows the first such error. A log that cannot be read hides only the progress of its own
  job in the status (correctness).
- Job state is in the plugin data folder of Claude Code, or in `~/.antigravity-companion` when there is
  none, not in the shared temp folder. On macOS and Linux, only your user can read the folders and
  files with prompts and answers (security).
- The plugin refuses to run, and writes nothing, when its data folder overlaps the workspace, when a
  folder or a job log in it is a link, or when its path is not a full path. A read-only run would
  otherwise write into your project (security). `/antigravity:setup` still shows its report then, but turning
  the review gate on or off fails with exit code 1, because the change was not saved (correctness).
- The plugin refuses a job id with path parts, because a damaged id could otherwise name a file outside
  the plugin's folder (security).
- Each change to the job state takes a lock file and replaces the state file in one step, so two
  commands at the same time lose no job. On Windows, the plugin tries again for a short time when another
  program holds one of these files (correctness).
- A project that you open through a link or a short Windows name has the same job list as its real path
  (correctness).
- The plugin also works in a project folder with a very long name (correctness).
- A `--write` task can read and change files, but it cannot run commands. It cannot change `AGENTS.md`,
  `GEMINI.md`, `.agents` and its other names, or `.gemini/config.json` in the working folder, because those can
  give later runs new instructions or programs (security).
- The plugin adds a line with the working folder to the end of a task prompt, because the file tools of `agy` need
  absolute paths (`agy` cannot do the same thing).
- A task prompt that is the only argument is sent as it is. Upstream also looks for options in its text, so a
  `--write` in a question would give a read-only task write access. Options go before the prompt, as their own
  arguments (security).
- No shell reads the text that you type after a slash command. Claude writes it to a temp file, and the plugin reads
  that file and then tries to delete it. Upstream puts the text in a shell command, which runs a `$(...)` in it
  (security). Only a `--base`, `--model` or `--effort` value can be in a shell command, and only when it has no
  character that a shell acts on. Because Claude writes the file, `/antigravity:status`, `/antigravity:result` and
  `/antigravity:cancel` need a short turn of Claude first.
- The focus text of an adversarial review keeps its quotes, spaces and line breaks (correctness).
- `--resume` finds the last task in the plugin's own job list, and continues only a task of the same mode:
  a read-only task or a `--write` task. Each mode has its own `agy` home, with its own conversations (security).
- Cancel stops the processes of the job. It sends no interrupt first, because print mode has none (`agy` cannot do
  the same thing).
- A background task that cannot start, because `agy` is missing or too old, a credential path is not a full
  path, or the prompt is above 128 KiB, is refused at once and makes no job (correctness).
- When the list of jobs or a job file cannot be read, `/antigravity:status`, `/antigravity:result` and
  `/antigravity:cancel` say so. They do not show an empty list (correctness).
- A cancelled job never starts again, and a job of a Claude session that has ended never starts. A job
  whose `agy` could not be stopped stays in the list, so you can cancel it again. When only a program that `agy`
  started is left, cancel cannot reach it, and the error tells you that it can still run (correctness).
- A run that ended does not stay "running" when its job file cannot be written. The job log names the
  error. The job says that its result was not saved, and names the log when the final output is there
  (correctness).
- The review context gives `agy` no git commands to run, because a read-only run has no shell. A change
  up to 128 KiB is in the prompt. A larger one is in one patch file for each changed or new file, and
  `agy` reads those (`agy` cannot do the same thing). New text files go in up to 16 MiB in all, and
  the review context names each file that is left out (correctness).
- `/antigravity:review` sends its own review prompt, because `agy` has no built-in reviewer. Both reviews run in
  a new folder in the plugin data folder, and `agy` can read only that folder, not the repo (`agy` cannot do the
  same thing, security).
- The 128 KiB limit counts the whole message, because `agy` drops the end of a longer one without a notice. When
  the list of patch files is itself too long, it goes into one file, `patches.txt`. When your focus text alone is
  too long, the review is refused (correctness).
- The adversarial review has its JSON schema in the prompt, and the plugin checks the answer against it. JSON in a
  code fence with text around it counts too. An answer that does not match, or a run that failed after it sent
  its JSON, fails the job and gives no verdict (`agy` cannot do the same thing, correctness).
- A failed `/antigravity:review` says that it failed, and shows an answer that came before the failure only as a raw
  message (correctness).
- The review gate gets the changes in its prompt, or as files when they do not fit, because `agy` cannot read the repo
  or run git in a review (`agy` cannot do the same thing). A long last message of Claude goes in a file too. Upstream
  puts that message on a command line, which fails on Windows above about 32 KB (platform support).
- The review gate stops its review 14 minutes after the hook starts, not 15, so that there is time to stop `agy` and to
  give the reason before the hook's own limit of 15 minutes (correctness).
- When `agy` cannot run in the plugin data folder, because that folder is inside a repo with a customization folder, the
  review gate blocks the stop and names `/antigravity:setup` (security).
- When the plugin data folder is refused, or the list of jobs cannot be read, the review gate does not run and gives a note.
  The plugin cannot know then whether you turned the gate on (correctness).
- When a Claude session ends, the hook stops its jobs in a process of its own, because Claude Code gives the hook only
  1.5 seconds. That process has more time for the stops, because one stop can take some seconds on a Windows computer
  with many processes ([docs/operations.md](docs/operations.md#when-a-claude-session-ends)). A job whose `agy` could
  not be stopped stays in the list, so you can cancel it (correctness).
- Cancel and the end of a Claude session stop a saved process id only while it still belongs to the job. When a
  companion is killed outright, its job keeps the id, and the system can give that id to another program. So the
  plugin saves with each id how to recognise the process: on Windows a named pipe that ends with it, elsewhere its
  start time. Where that is not enough, it compares the start time with the time of the save, on Windows through
  PowerShell. When the id belongs to another program, that program is not stopped, and cancel says so. When the
  plugin cannot check it, nothing is stopped, cancel says why, and the job keeps the id. On Windows, the stop of
  `agy` starts when the companion's stop has ended, or after 1 second at most. The owner of the state lock is
  checked in the same way, without PowerShell. Codex stops whatever process has the id (correctness).
- The review gate sees only changes that are not committed. Upstream can also look at the commits, because Codex can run
  git in a review (`agy` cannot do the same thing).
- The session hook gives the plugin data folder to the commands in a variable of its own,
  `ANTIGRAVITY_COMPANION_PLUGIN_DATA`. Upstream sets `CLAUDE_PLUGIN_DATA`, which other plugins read too (correctness).
- The session hook keeps each of its variables once in the env file of Claude Code, with the newest value. Upstream adds
  them again at each start, resume, `/clear` and summary, until Bash on Windows refuses each command as too long (correctness).
- A review with nothing to review says so and does not start `agy` (correctness).
- The review payload with `--json` has `antigravity` in place of `codex`. Its `target` has no `baseRef`, because the
  exact branch name can hold your `GEMINI_API_KEY`; the label names the branch (security).
- The git calls for a review start no hook, fsmonitor, signature check or text converter of the repo and
  do not change the git index. The review does not read links, or files that are really outside the repo. One
  exception on Windows: when you replace a folder that git tracks with a junction, the review shows the
  changes of its tracked files, as `git diff` does. Clean
  filters, such as Git LFS, still run, and so does a text converter that your own git config sets for a
  changed submodule. When you turned on its cache (`cachetextconv`), git stores its output in the
  submodule, as your own `git diff` does. The plugin cannot replace your `GEMINI_API_KEY` in that stored
  text (security).
- These git calls also ignore git settings of yours that send git's output or trace to a file. The
  review would get no text, or the file would hold text that is not cleaned (correctness, security).
- A review that you start in a subfolder also sees new files in the rest of the repo. A nested repo
  that git does not track is no change by itself. A review with `--base` or `--scope branch` does not
  look at files that are not committed. When a tag has the same name as the default branch, a
  review without `--base` uses the branch. With `--base`, git's own rule applies and takes the tag;
  `--base heads/<name>` names the branch (correctness).
- File names with accents are shown as they are, the status column of each changed file is kept, and
  the default branch is found also when it exists only on the remote. Forced git colours are off, so they
  do not get into the review context (correctness).
- When `GEMINI_API_KEY` is set, the plugin writes `[GEMINI_API_KEY]` in place of its value in review
  contexts, patch files, job records and logs. git then shows a changed binary file only by name,
  because the key could be hidden in its encoded text (security).
- Progress and results show no reasoning summaries, no subagents and no "verifying" step, and a conversation has no name.
  The output of `agy` has none of them, and the plugin allows no subagents and no commands (`agy` cannot do the same
  thing, security). The plugin sends no name of its own to `agy` either, because print mode has no field for it.
- `agy` keeps the conversation of every run, also of a review, in the plugin's own `agy` home folders. Removing a job does
  not remove its conversation. Codex keeps none for a review (`agy` cannot do the same thing).
- Results and `/antigravity:status` show the Antigravity conversation ID and no resume command. The
  conversations are in the plugin's own `agy` home folders, so a command that you run by hand would
  not find them (`agy` cannot do the same thing).
- A command keeps the backslashes of a Windows path, an apostrophe in a word and an empty value in quotes
  (correctness, platform support). A backslash only escapes a quote after it, so use quotes
  for a value with spaces.
- An option value keeps every equals sign in it. A job ID is looked up in all jobs before its status is
  checked, so the message is about the job that you named. A backslash in a job title does not break
  the status table. When git fails, the plugin finds the workspace by its `.git` folder, so a job keeps its place (correctness).
- The plugin needs Node.js 22, not 18.18. Node 22 expands the `node --test` glob on Windows, and
  Node 18 no longer gets security fixes (platform support and security).
- There is no type generation step (`prebuild`) and no `.generated` folder. `agy` has no types to
  generate (`agy` cannot do the same thing).
- CI runs on Ubuntu and Windows, not only Ubuntu, because the plugin must work on Linux, macOS and
  Windows (platform support). The macOS job is paused, because GitHub often gave it no machine. CI
  does not install `agy`: the tests use a fake `agy`, so they need no network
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
