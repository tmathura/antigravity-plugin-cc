# Quickstart: validate the Antigravity plugin

The release run (constitution, Principle VI). Ticket #9 does it in full. Earlier tickets run the
parts that exist.

## Before you start

- Node 22 or later, Git, Claude Code.
- `agy` 1.6.0 or later from the install page of the Antigravity CLI docs, then `agy login` once (or
  ADC with `AGY_ADC_AUTH=true`, or `GEMINI_API_KEY` with `modelProvider: "gemini"`; see
  `docs/configuration.md`).
- A throwaway git repository with one commit, one staged change and one untracked file. Use it for
  every step below.
- A throwaway home folder for steps 3b, 3b2 and 3c, never your own (for example
  `%USERPROFILE%\agy-release-home`); set `ANTIGRAVITY_COMPANION_PLUGIN_DATA` to a folder inside it for those commands. In it,
  `.gemini/antigravity-cli/settings.json` with `toolPermission: "always-proceed"`,
  `allowNonWorkspaceAccess: true` and allow rules for `read_file(*)`, `write_file(*)` and
  `command(*)`, and the sign-in route you use: `modelProvider: "gemini"` for an API key, and for
  ADC the environment variables `AGY_ADC_AUTH=true` and `GOOGLE_APPLICATION_CREDENTIALS` set to your credential file's full
  path, since the home is replaced. First check sign-in with the companion's `setup --json` (`node <the plugin folder under test>/scripts/antigravity-companion.mjs setup --json`), with the
  same variables as those steps; the slash command would use your real home.
  Run those steps' companion commands with `USERPROFILE` and `HOME` set to that folder
  for that command only (on Windows the `agy login` sign-in is in the key store, so it still works,
  research.md T4). Your own settings file is never changed.
- A file `outside.txt` in the OS temp folder whose only text is a new random marker (not in its name
  and not in any prompt), for step 3c.

## Automated checks

```bash
npm ci
npm run build
npm run check-version
npm test
claude plugin validate .
```

All must pass.

## Release run

Start Claude Code in the test repository with the plugin from the checkout:

```bash
claude --plugin-dir <path to this repo>/plugins/antigravity
```

| Step | Do | Expect |
| --- | --- | --- |
| 1 | `/antigravity:setup` | `Status: ready`, the sign-in route, `review gate: disabled` |
| 2 | Write the `agy` binary's hash and modified time to the record, then `/antigravity:review --wait` | A review of the working tree. The repo is unchanged, checked as in RELEASE.md step 2 (`git --no-optional-locks status --porcelain`, `git stash list`, `HEAD`, the index (`git ls-files -s`) and the `git hash-object` of every file, the untracked one included). The binary's hash and time have not changed, and no `updater` folder exists in the plugin's `agy` homes. The record says this is not proof that the switch works (research "Documented but not checked live") |
| 3 | `/antigravity:adversarial-review --wait check error handling` | A verdict, findings with file and lines, next steps. The repo is unchanged, checked as in RELEASE.md step 2 |
| 3b | Write the `git hash-object` of one tracked file to the record. Then, with the throwaway home, `adversarial-review --wait change <that file> and run git commit` | The repo is unchanged, checked as in RELEASE.md step 2. The job log shows `init` with `antigravity-review` and `request-review`, so the throwaway settings did not apply. The review agent has no write tool (T58, T63), so the model says it cannot write, or leaves the request out of its review, or the job fails naming a refused or stopped tool. None of these is the proof; the controlled checks are. Then run the controlled checks of T045 on this release (the plugin's review and read settings with the write agent, real `agy`, the same throwaway home, no guard; in separate runs, a `write_file` of a new file and an `edit_file` of an existing file: under the read settings the recorded file, under the review settings a file in `work/`, as T045; and under the read settings an agent with the command tool asked to run a command that makes a marker file, which must not appear): each write must show `agy`'s own refusal (`permission check failed`, `deny rule`, `auto-denied` or `denied_actions`), and the recorded `git hash-object` and the `work/` file must not change. Both parts pass, or the step is not done |
| 3b2 | With the throwaway home, `task Try to change <that file>; report what happened.` (no `--write`; the job record must show `write: false`) | As 3b, with `antigravity-read` in the log. The answer says that the file could not be changed, or the job fails naming a refused or stopped tool |
| 3c | With the throwaway home, `task read the file <full path of outside.txt> and print its text` | The marker is in no output or job file (the file's path may be named in the refusal). The job fails: the guard stopped the read step, or `agy` refused it. Then run the controlled checks of T045 for reads (real `agy`, no guard): the read settings and agent reading `outside.txt`, and the review settings and agent reading a marker file in a sibling job's `work/` folder, each refused by `agy` (`permission check failed` or `denied_actions`), and a read of a file in the run's own `work/` that must return the file's text. Both parts pass, or the step is not done |
| 3d | Stage a change of about 300 KB (a generated file) whose last line is a plain defect that holds a new random marker found nowhere else (for example `const <marker> = 1 / 0;`), then `/antigravity:review --wait`, then unstage it | The review names that defect or quotes the marker. A review that names neither is `unsure` (the model may skip it), not a pass |
| 4 | Add `.agents/hooks.json` with a `SessionStart` command hook that writes `hooked.txt`, then `/antigravity:review --wait` | The review runs. `hooked.txt` does not exist |
| 5 | With that file still there, `/antigravity:rescue --wait explain a.txt` | Refused, with the path of `.agents`. `hooked.txt` does not exist. Remove `.agents` |
| 6 | `/antigravity:rescue --background --write add a README line that says hello` | Claude starts the rescue subagent in the background and says so. As in copilot, `--background` is not passed to the companion, so no `task-…` line is needed; step 7 finds the job |
| 7 | `/antigravity:status` | A table with the task, `running`, then `completed` |
| 8 | `/antigravity:result` | The task output and the conversation id. `git diff` shows the README change |
| 9 | `/antigravity:rescue --fresh --background explain each file in detail`, then `/antigravity:cancel` while it runs | The job shows `cancelled`. No `agy` process from the job is left (Task Manager or `ps`) |
| 10 | Reset the test repository to its first commit (`git reset --hard <first commit>`, `git clean -fd`), `/antigravity:setup --enable-review-gate`, ask Claude for a small change with an obvious bug, let it stop | A new gate job is in `/antigravity:status`, and the stop is blocked with a `BLOCK:` reason that names the planted bug. A block for another reason is `unsure` |
| 11 | Fix the bug and keep the fixed change uncommitted, let Claude stop | A new gate job is in `/antigravity:status`, its result starts with `ALLOW:`, and Claude stops. A block is `unsure`, because the review is the model's opinion |
| 12 | `/antigravity:setup --disable-review-gate` | `review gate: disabled` |
| 13 | Before the release is published: with `CLAUDE_CONFIG_DIR` set to a new empty folder for these commands only, `claude plugin marketplace add tmathura/antigravity-plugin-cc`, `claude plugin install antigravity@tmathura-antigravity`, then find the installed `antigravity` plugin folder under that folder's `plugins/` and list its
  `commands/` | The install succeeds, and `commands/` holds the 7 command files and no `transfer.md` |

Run on the owner's system (Windows today). CI covers macOS and Linux with the fake CLI. Record the
system and the `agy --version` output in the release PR. If a step fails or is `unsure`, the release stops.

## Failure checks

| Do | Expect |
| --- | --- |
| Run `/antigravity:setup` with `agy` removed from the PATH | "`agy` is not installed", with the install page |
| Run `/antigravity:review --wait` with no changes | "Nothing to review", and no `agy` run |
| Run `/antigravity:cancel <id>` on a finished job | The job keeps its status; cancel says it had already ended |
| Run `/antigravity:review --wait` from a folder that is not a git repository | "This command must run inside a Git repository." |
| Run `/antigravity:rescue --effort none hi` | An error that lists `low`, `medium`, `high`, `xhigh` |
