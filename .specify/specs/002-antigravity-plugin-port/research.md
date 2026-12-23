# Research: agy transport and run design

Ticket #2. Upstream is openai/codex-plugin-cc v1.0.6, commit
`db52e28f4d9ded852ab3942cea316258ae4ef346`. The sister repo is tmathura/copilot-plugin-cc at
`5fef77a`. The checks ran on 2026-12-18 on Windows 11 with `agy` 1.6.0 and Node 22, from a Node
script that starts `agy` with piped stdio, `windowsHide: true` and no shell. Each check used a
throwaway folder in the temp folder, never this repo.

Section numbers like "§3" point to this file. "T5" names a live check in §9.

## 1. The `agy` CLI on this machine

- `agy` 1.6.0 is a native program (`%LOCALAPPDATA%\agy\bin\agy.exe` on Windows). There is no npm
  package and no `.cmd` shim.
- The owner is signed in with a Google account (`agy login --status`: exit 0, "Signed in as ...
  (Google OAuth)").
- A print run from Node with no console does not hang on Windows (T1: 6.8 s, exit 0). The
  community report of a hang on native Windows did not happen here. The checks in §9 always use a
  time limit, so a hang would fail the check and not block it.

## 2. Sources

- The official docs (antigravity.google/docs, read 2026-12-18): CLI reference, headless mode,
  settings, agent settings, permissions, modes, hooks, sandbox, ACP (CLI and IDE pages),
  subagents, customization discovery, workspace trust, skills, install and sign-in. Pages that the
  checks needed but that say nothing: a project `settings.json`, how `--settings` merges with
  `settings.json`, a switch that turns off workspace customizations, the stream shape of a refused
  tool, an exit code per status, and the OS temp folder.
- `agy --help` (1.6.0) and `agy <subcommand> --help`.
- Live checks T1 to T81 (§9).
- yuting0624/antigravity-for-claude-code, read for ideas only (Principle II). It drives `agy`
  through bash scripts and has a `--yolo` mode that maps to `--dangerously-skip-permissions`. No
  idea from it is used; its bypass mode is the risk this plugin must avoid.
- copilot-plugin-cc `.specify/specs/005-copilot-plugin-port/`, as a guide for the shape of this
  spec. Its decisions were checked again for `agy` and are not copied without a check.

## 3. Options compared

- **Option A, print mode with stream JSON.** `agy --input-format stream-json --output-format
  stream-json ...`. One process per run. `agy` prints one JSON event per line on stdout. The
  prompt goes on stdin as one message.
- **Option B, ACP.** `agy acp`, JSON-RPC over stdio, one long-lived process per client.

### Comparison on the points of Principle III

| Point | A: print mode, stream JSON | B: ACP |
| --- | --- | --- |
| Permission rules | `--settings` (inline or a file) sets `permissions.allow/ask/deny`, `toolPermission`, `agentMode` and `allowNonWorkspaceAccess` for one run, never saved. It replaces the home file's values for those keys (T8, T34, T49). Deny wins over allow (T3). A tool that needs approval is refused by `agy` itself ("soft-denied") | "Your CLI permission rules still apply: actions that your rules already allow or deny don't prompt." Otherwise "when the agent wants to run a command or change a file", the client gets an Allow/Deny request. The Google pages name no method; the ACP v1 spec defines `session/request_permission` |
| Modes | `agentMode` in `--settings`. The `init` event reports `permission_mode` before any prompt is sent (T9) | `session/set_mode` ("Default", "Accept edits", "Auto", "Plan") |
| Terminal sandbox | `--sandbox` or `enableTerminalSandbox`; Windows needs 11 24H2 with the August 2026 update. Not needed: every profile denies commands (§4) | Same flag (`agy acp --sandbox`) |
| Streaming | `step_update` events with `state`, `step_type`, `tool_name`, `tool_info`, `text_delta`; one `result` event | Session updates per the ACP spec |
| Cancel | Kill the process tree. `taskkill /PID <pid> /T /F` stops `agy` and its one child (T cancel). No documented interrupt | "Cancelling a turn ends open tool calls and abandons pending permission requests" |
| Conversations | `conversation_id` in every event; resume with `--conversation <id>` | `session/load`, `session/fork` |
| Windows | Works from Node with no console and no shell (T1, T16) | Not checked live; same binary |
| CLI versions | `agy --version` (documented on the ACP page, "Before you begin"; §6) | Same, plus `agy acp --help` |
| Repo hooks, MCP, skills | Load from the workspace folder and its parents up to the repo root (T5, T6, T24). Avoided by the checks in §4 | Same ("ACP clients use the same hook locations") |
| Closeness to upstream | Upstream uses one long-lived app server per thread with JSON-RPC. Print mode is one process per run, like copilot-plugin-cc | Closer in shape to upstream's JSON-RPC client |

**Why ACP was not run live.** ACP's only control that print mode lacks is the client's answer to a
request to run a command or change a file. Every read-only profile already denies those by rule, and
the docs say rules that deny an action do not prompt. So the callback cannot make a read-only run
safer than print mode's own refusal. For the write profile, the callback would let the plugin check the
path of each file change before it runs, a check print mode does not have. Print mode relies on
`agy`'s own check before each file tool runs, which refused every path outside the workspace that
was tried: other folders (T19, T21, T42, T45), the temp folder once `TEMP` is the workspace (T61),
links that point outside (T65) and `.git` (T66). The guard comes after, as a second layer. ACP would
add a third layer for write tasks only; that is listed under "To verify" with the transport
choice. The repo hook
loading is documented as the same. A live ACP run would not change the decision, so the time went
into the print-mode checks instead.

### What neither option can do

- **Turn off workspace customizations.** `agy` loads `.agents/hooks.json`,
  `.agents/mcp_config.json`, `.agents/skills/`, `.agents/agents/` and the other files under
  `.agents/` from the workspace, in print mode too, with a new home folder and an untrusted
  workspace (T5). A folder added with `--add-dir` counts as a workspace folder (T6). The docs page
  "Customization discovery" says `agy` "checks the workspace folder and each parent folder up to the
  root of its repository", "stops at the repository root", and outside a repo "checks only the
  workspace folder". T24 proved the parent case inside a repo; T35b and T35c proved the non-repo
  case. No documented setting turns this off. The docs say the CLI has "its own separate startup
  trust prompt"; it did not block anything in print mode.
- **Give a read-only mode.** `plan` mode is not a lock. In T2 the model chose not to act, but
  `agy` still wrote its plan file with `write_file` to its own data folder, and then asked for
  approval. A review cannot use it.
- **Limit `search_web` with permission rules.** A `read_url(*)` deny rule does not cover
  `search_web` (T3: it ran). Only the custom agent `tools` list removes it (§4).
- **Show the tool limit or the deny rules in `init`.** With a custom agent, `init.tools` still
  lists all 61 built-in tools (T7). `init` shows no permission rule.
- **Hold the model to the agent's `tools` list in every case.** The list does remove tools: a
  read-only agent asked to search the web had no `search_web` (T58), and asked to list its tools it
  named only `read_file` and `manage_task` (T63). The `tools` field is documented ("Explicit list of
  tools permitted"). But in T54 the model called
  `manage_task` (to list background tasks), which is not in the list. The stream guard catches such
  a step (§4).
- **Keep file tools out of the temp folder.** `read_file` and `write_file` reach the folder that the
  `TEMP` variable names, even with `allowNonWorkspaceAccess: false`: a read-only run read a file
  there, and a write run created one (T41, T43, T44, T51). Other folders outside the workspace were
  refused (T19, T21, T42, T45). Deny rules for that folder's path did not block it in any form tried
  (T55). The blanket `write_file(*)` deny does block writes there (T57). §4 points `TEMP` at the
  run's working folder.

## 4. Read-only and write runs

### The plugin's own `agy` homes

Each run sets the home folder of `agy` to a folder that the plugin owns, one per profile:
`<plugin data>/agy-home/<profile>`. On Windows the plugin sets both `USERPROFILE` and `HOME` (Go's
`os.UserHomeDir` reads `USERPROFILE`, T18; `HOME` too, so no child reads the real one). On macOS
and Linux it sets `HOME`. In that folder `agy` keeps its settings, conversations, logs and the
profile's custom agent. On Windows the Google sign-in is kept in the system key store (Windows
Credential Manager), so it still works (T4). On macOS and Linux this is not checked live (§9). ADC and the API key come from environment variables, which pass
through (§5).

What this gives:

- The user's own `settings.json` (for example `toolPermission: "always-proceed"` or broad allow
  rules), user hooks, user MCP servers, user agents and user skills never apply to a plugin run.
- Each home holds only its own profile's agent and settings. Two runs of different profiles never
  share a file.
- The plugin writes the home's agent file and `settings.json` before each run, through a temp file
  and a rename, and only when the content differs. A run never reads a half-written file.

The one key the plugin reads from the user's real `settings.json` is `modelProvider`, so the API
key route works (§5). It goes only into the run's `--settings`, never into a home file, and `agy`
applies it from there: with no key the run stopped with `agy`'s "GEMINI_API_KEY ... is not set"
error, with a wrong key the Gemini API refused it (and `agy` did not echo the key), and without
`modelProvider` the same home used the Google sign-in (T79). A `settings.json` that cannot be read as JSON makes the run refuse with its
path.

### The temp folder is the working folder

`agy` lets file tools reach the folder that `TEMP` names (§3). So each run sets `TEMP` and `TMP`
(Windows) or `TMPDIR` (macOS and Linux) to the run's own working folder: the review folder for a
review, the repo root for a task. Then that exception reaches nothing outside the workspace:

- The real temp folder is out of reach for reads and writes (T61; also T46, T47 with another
  folder).
- `agy` wrote no file of its own into the folder that `TEMP` named, in any run (T46 to T61; T61 left
  `git status` clean).
- The review and read-only profiles still cannot write there (`write_file(*)` deny, T57), and that
  deny also covers `edit_file` (T59).

Two other ways were checked and not used: an empty plugin folder (the write profile could still
write there, and path deny rules did not stop it; T51, T55), and a plain file (the write profile
could overwrite it; T60).

On macOS and Linux this is not checked live (§9). There, until a real run is recorded, a read or a
write in the real temp folder could finish before the guard stops the run. The README says the real
CLI was tested on Windows only, and the run report asks the owner to accept this or to run the check
on another system.

### Profiles

Every run passes the full settings with `--settings` (a file in the run folder), and an agent with
`--agent`. No run relies on a CLI default, the user's settings or the repo's settings.

| | Review | Read-only task | Write task |
| --- | --- | --- | --- |
| Used by | `review`, `adversarial-review`, the review gate, the API key check | `task` without `--write` | `task --write` |
| Working folder | `<run folder>/work`, which holds only the context files the plugin writes | The repo root | The repo root |
| `--agent` | `antigravity-review`: `tools: [read_file]` | `antigravity-read`: `tools: [read_file]` | `antigravity-write`: `tools: [read_file, write_file, edit_file]` |
| `agentMode` | `accept-edits` | `accept-edits` | `accept-edits` |
| `toolPermission` | `request-review` | `request-review` | `request-review` |
| `allowNonWorkspaceAccess` | `false` | `false` | `false` |
| `disableSlashCommands` | `true` | `true` | `true` |
| `permissions.deny` | `write_file(*)`, `command(*)`, `read_url(*)`, `execute_url(*)`, `download_url(*)`, `mcp(*)`, `unsandboxed(*)` | same | `command(*)`, `read_url(*)`, `execute_url(*)`, `download_url(*)`, `mcp(*)`, `unsandboxed(*)`, and `write_file(<root>/<p>)` for each `<p>` of `.agents`, `.agent`, `_agents`, `_agent`, `.gemini/config.json`, `AGENTS.md`, `GEMINI.md` and `.git` (T70), plus the git folder and common folder when they are inside `<root>` under another name (T75) |
| `permissions.allow` / `ask` | `[]` / `[]` | `[]` / `[]` | `[]` / `[]` |
| Home `settings.json` | `toolPermission: "strict"`, `agentMode: "accept-edits"`, `allowNonWorkspaceAccess: false`, `disableSlashCommands: true`, empty allow and ask, and the six deny rules every profile shares (`command(*)` to `unsandboxed(*)`). One fixed file for every profile: it names no repo path. `strict` refuses every tool, and the `init` check stops a run that fell back to it (T34, T56) | same | same |
| `init` the plugin expects | `permission_mode: "request-review"`, `agent: "antigravity-review"`, `cwd` = working folder | same, `antigravity-read` | same, `antigravity-write` |
| Tool steps the guard accepts | `read_file` inside the working folder | `read_file` inside the repo root | `read_file`, `write_file`, `edit_file` inside the repo root |

All three agent files set `excludeDefaultComponents: true`, `mainAgent: true`, `subagent: false`
and `commandExecutionPolicy: off`, as the live checks did. These fields are documented on the
docs page "Subagents": `tools` ("Explicit list of tools permitted"), `excludeDefaultComponents`
(omits the default tools and system prompt sections), `mainAgent`, `subagent`,
`commandExecutionPolicy`. The same page warns that a misspelled tool name can make the run hang, so
the tests check the agent files against the tool names in this table.

Evidence:

- Read-only profile: a workspace file was read (T20, T48); files in the profile folder,
  `%LOCALAPPDATA%` and `C:\Windows` were refused (T19, T21, T42, T45); no file was made (T20).
- Write profile: `agy` fixed a file in the workspace with `edit_file` (T19); a write to the real
  temp folder was refused once `TEMP` pointed at the plugin's folder (T47).
- A review gets its context in the prompt and gives a correct review (T15, T16). The repo is not a
  workspace folder, so its `.agents` hooks did not run (T16).
- `--settings` replaces the home's `permissions` and `allowNonWorkspaceAccess` (T49: a home that
  allows `read_file(*)` did not let the run read outside). Settings files in a repo's `.gemini`
  folder do not loosen a run (T50), and a repo's `.gemini` folder loads no hooks or MCP servers
  (T38).
- `strict` refused even workspace reads, whatever allow rule form was tried (T10 to T14, T26 to
  T33), and `read_file(*)` as an allow rule let `C:\Windows\win.ini` through (T25). So no profile
  uses `strict` or any allow rule; `strict` serves only as the home file's fallback value below.

### The check before the prompt

Principle IV (constitution 2.0.0) asks the adapter to check in the run's `init` event that `agy`
took the plugin's rules before the prompt runs. `init` cannot show the deny rules or the tool list (§3), so the plugin checks where they came from:

1. **The settings file took.** The home `settings.json` says `toolPermission: "strict"`, and the
   run's `--settings` says `"request-review"`. `init.permission_mode` is `request-review` when `agy`
   applied the run's `--settings` (T34), and `strict` when it did not (T56). A `--settings` file
   that is not valid JSON stops `agy` before `init` (T53). The deny rules, `allowNonWorkspaceAccess`
   and `agentMode` are in that same object, and `--settings` replaces the home's values for them
   (T49). If `--settings` were ignored, `init` would show `strict`, the plugin stops the run, and
   the fallback holds `strict` (reads, writes and commands refused; `search_web` ran under it in T3, so the stop at `init` is what counts) with empty allow and ask and the six shared
   deny rules. With neither file loaded, `init` would show the default
   `request-review` too (T52); check 2 rules that out, because the agent in `init` comes only from
   the home whose `settings.json` holds `strict`, and `agy` loaded that home's settings whenever it
   used the home (T56).
2. **The agent took.** `init.agent` is the profile's agent. That agent file exists only in the
   profile's home, so this also proves that `agy` used the plugin's home and not the user's.
3. **The working folder is right.** `init.cwd` equals the run's working folder. Both are compared
   as real paths (symbolic links and Windows short names resolved), resolved with `fs.realpathSync.native`, which gives the letter case stored on disk, and then compared exactly (a case-sensitive folder on Windows stays apart from its case-only sibling).
4. **No customization appeared.** The plugin runs the customization check below again.

Only then does it send the prompt (T9: `init` comes before any prompt is read). Any other result
stops `agy` at once and fails the run with what `init` showed.

What these checks cannot prove: each single deny rule, and the agent's tool list (`init` shows
neither, §3). The checks prove that the one object holding the rules was applied, and that the agent
came from the plugin's home. The guard then holds the tool list on every step. Checks 1 to 3 read
`init`; check 4 runs after `init`, just before the prompt. Constitution 2.0.0 (2026-12-18) states
this check directly. Rejected: the earlier reading of the old wording ("check that `agy` took
them"), which is no longer needed.

### Customization check

Before every run, and again at the `init` check, the adapter resolves the run's working folder to
its real path and looks in it and in each folder above it up to the root of its repository (the
folder with `.git`, a folder or a file, or with a Jujutsu `.jj` folder, as the docs name; a `.jj` file or link does not end the walk; with no
root above it, the folders up to it are checked too, which can refuse more than needed, because `agy` could follow
such a link), or only
in the working folder when it is not in a repository. It walks twice: from the real path, and from
the given path made absolute (`path.resolve`, links not followed), because `agy` starts in the given
path and could walk its parent chain; a customization found on either walk refuses. This is what the docs say `agy` does, and
T24, T35b and T35c showed it, and T80 showed that the walk stops at a worktree's `.git` file and
at a nested repository's `.git` folder: a parent repository's hooks did not run from either. It looks for the places the docs name:

| Path | Docs page | What it can do |
| --- | --- | --- |
| `.agents/` and its aliases `.agent/`, `_agents/`, `_agent/` (any content: `hooks.json`, `mcp_config.json`, `skills/`, `agents/`, `plugins/`, settings) | Customization discovery, Hooks, Settings, Subagents | Run hooks and MCP servers before the first prompt (T5). The check runs `lstat` on each name: any entry with that name refuses, a folder, a file, a link or a junction, also a broken one, and the check never follows it. An `lstat` error other than "not found" (`ENOENT`, `ENOTDIR`) refuses too |
| `.gemini/config.json` | Settings | Set environment variables and `personal_customization_dir`. The check runs `lstat` on `.gemini` first: a link, a junction or an unreadable entry refuses; only a real folder is opened to look for `config.json` |

`AGENTS.md` and `GEMINI.md` files at those levels are rules files. The plugin's agents set
`excludeDefaultComponents: true`, and with that the model does not get them: a rule in `AGENTS.md`
was followed by an agent without it and ignored by the plugin's agent (T68b, T68c). The tests check
that every agent file sets `excludeDefaultComponents: true`.

`agy` still reads the files these rules name, as it loads them, even for the plugin's agent
(T72). A trace of every open showed that a path outside the workspace was never opened (T71 to
T73), but a path inside the workspace that is a link was followed to its target outside the
workspace (T73, T74). The plugin does not check rule file content: the owner chose (round 47) to
treat `AGENTS.md` and `GEMINI.md` as copilot-plugin-cc treats its instruction files, which it never
inspects. This risk is in spec.md, "Accepted limits, same as copilot-plugin-cc".

If it finds one, the run refuses and names the path (Principle IV: every run refuses when its
working folder or a parent up to the repo root has one). For a review, the gate and setup's checks the working folder is in the plugin's run
folder, so the check passes unless the plugin data folder is inside a repository with a
customization folder; then they refuse too, with the path. For a task the working folder is the repo root (or the folder itself outside a git
repository), so a repo with `.agents` cannot run tasks. The README says so.

A process that adds `.agents` to the repo between the check and the start of `agy` is out of
scope: it already runs as the user and can do anything the user can, including run the same hook
itself. The second check at `init` catches such a folder and the prompt is never sent, but a
`SessionStart` hook in it could already have run. `agy` has no documented way to stop that, and
refusing every task would drop a feature, so this race stays out of scope, with this reason.

### Where a read-only run writes

The plugin data folder and the workspace must not overlap. `state.mjs` refuses, before anything is
written, when the plugin data folder and the workspace (as real paths) are the same or one is inside
the other, and when any folder it writes into resolves (as a real path, through its nearest existing
parent) outside the plugin data folder, for example through a junction. That covers every level: the
state folder, the run folder and its `work/`, the `agy` home and its `.gemini/config/agents` and
`.gemini/antigravity-cli` folders, checked right before each write. The refusal
is printed and not stored. The companion and the hooks both go through it, so nothing is written in
the workspace.

Decision (2026-12-21, ticket #4): each folder below the plugin data folder must resolve to its own
place there, so a link is refused also when it stays inside the plugin data folder. With `runs/`
linked to the plugin data folder itself, pruning a damaged job record with the id `state` would
delete the state folder. Rejected: refusing only a link that leads outside.
The configured path is made plain once (`path.resolve`), so the check and every write use the same
folder, also when a `..` follows a link in it.
A job log that is a link is refused too: the log is the one job file that is written in place, so the
text would go to the link's target.

A read-only run then writes only under the plugin data folder: the job record and log, the run
folder (settings file and, for a review, the context files) and, in the profile's `agy` home, the
conversation and log that `agy` keeps for that job's run. This plan reads Principle IV's "the
plugin's own job files" as these files. Upstream's read-only Codex runs keep their thread in the
Codex home in the same way. The run report lists this reading under "To verify".

### Stream guard

The adapter reads every event and stops `agy` at once (kills the process tree) when:

- the `init` checks above fail;
- any `step_update` has `subagent_info` (the documented report of a subagent launch): no profile
  allows one;
- any `step_update` that has `step_type: "tool"`, a `tool_name` or a `tool_info` (`step_type` is
  documented), in any `state`, names a tool outside the profile (also
  `manage_task`, T54), or a `tool_name` that differs from `tool_info.name`, or a file tool whose `tool_info.parameters.Path` is missing or not inside the
  profile's folder;
- the run passes its time limit, where it has one (§7).

Every tool step, in every state, carries `Path` for `read_file`, `write_file` and `edit_file` (T19,
T51, T57), so the guard checks each step it sees and acts on the first, the `ACTIVE` one, before the
step ends. It resolves the path to a real path (symbolic links and Windows short names such as
`USERNA~1` resolved): a relative path against the working folder; a path that does not exist yet (a
new file) through its nearest existing parent. A link whose target does not exist counts as outside.
Paths are resolved with `fs.realpathSync.native`, which gives the letter case stored on disk, and then compared exactly (a case-sensitive folder on Windows stays apart from its case-only sibling). A file step without `Path` fails the run with "`agy` changed
its stream output: a file tool step has no `Path`. The plugin was tested with `agy` 1.6.2", so a
change in a later `agy` stops runs with a clear reason and never lets an unchecked path through.

The guard is a second layer. `agy`'s own rules refuse a tool before it runs; the guard sees a tool
step only once `agy` reports it, so a fast tool can finish first. The guard turns such a step into
a failed run, so its result is never used.

The write profile reaches the whole repo root, including `.git`. `agy` refuses reads and writes
inside `.git` by itself, with no rule of the plugin's (T66; not seen in the docs). The write
profile's run settings also deny `write_file` for `.git`, for `AGENTS.md` and `GEMINI.md` (so a
write task cannot change the instructions a later run loads), and for each customization place in the
run's working folder, which is `agy`'s workspace (the repo root that `resolveWorkspaceRoot` gives,
or the folder itself outside a git repo). Each rule is written for the real path of that folder,
and again for the given path when the two differ, which happens only for a folder outside a git
repo reached through a link, a junction or a `subst` drive (for a repo, `git rev-parse
--show-toplevel` resolves all three; checked with Git for Windows 2.56 for a junction and a
`subst` drive). `agy` starts in the given path, so its workspace is the given path there; T78 showed only the
real-path match, so the second set covers the given form. On macOS and Linux `PWD` is set to it. The docs say a deny rule takes a folder or file target and covers what is inside, and
that on Windows the path is matched with the drive letter removed and with forward slashes, so the
plugin writes the rule in that form. With these rules, `agy` refused new files and `edit_file` in
`.agents`, `_agent` and `.gemini/config.json` before they ran, also with other letter case and an
8.3 short path, and left the files unchanged (T70). The guard also stops, after the step:

- any file step whose real path is inside the repo's git folder (`git rev-parse --git-dir` and
  `--git-common-dir`) or has a `.git` path segment below the working folder (a worktree's `.git`
  file, a submodule's `.git`), so a later `agy` without that protection still cannot change git's config
  or hooks unseen. Outside a git repository (no `.git` entry in the working folder or a parent, and `git rev-parse` says so) there is no git folder to add; any other `git rev-parse` failure refuses the run before `agy` starts, with git's error. When the git folder or common folder is inside the repo root under another name
  than `.git`, the write profile also gets a deny rule for it: `agy` let a write task change such
  a folder's config and add a hook, and the rule refused both (T75). A `--write` task refuses before `agy` starts, naming the path, when the real or given path of the working folder (the repo root, or the folder itself outside a
git repo), or the real path of such a git folder, has `)`, `*` or a line break in it or is a UNC path: those would break or widen a deny rule, and T70 tested only a path with a drive letter;
- any `write_file` or `edit_file` step whose path, as given (when it starts with the given or the
  real working folder; otherwise only the real path is judged) or as a real path, has a
  customization place of the table above (`.agents`, `.agent`, `_agents`, `_agent`, or `.gemini`
  followed by `config.json`) or a rule file (`AGENTS.md`, `GEMINI.md`) as path segments below the working folder
  (only the part of the path below the working folder is checked: a folder above it with such a name is not part of the run, as the customization check stops at the repo root).
  `agy` matches the deny rules on the real path: writes through a junction or file link inside
  the workspace to these places were refused (T78).
  In the working folder the deny rules stop it first. In a subfolder no deny rule applies (rules
  take no patterns), so the file may be written before the run is killed; the failure message
  names that path so the user can check it. A later run refuses only for a customization place,
  and only when that subfolder is its working folder or a parent of it; a written `AGENTS.md` or
  `GEMINI.md` is not checked by later runs (spec.md, "Accepted limits").

Because such a write can land before the guard acts, a write task that runs at the same time as
another run in a folder inside or above its own could change a rule file that run reads. The plugin
does not guard against this, as copilot-plugin-cc does not (spec.md, "Accepted limits").

A hard link has no separate real path, so neither `agy`'s path checks nor the guard can tell that
a file in the workspace is also a file elsewhere. Only the user's own account can make one (it
needs write access to the other name, on the same volume); git never creates one in a working
tree, and a write task cannot create links. This is the same case as any local process that
already has the user's rights, which the plan does not defend against (spec.md, the rejected
`SessionStart` hook case).

The `.git` and customization segment matches of the two guard bullets above ignore case on Windows
and macOS; the real-path checks compare exactly.

A run passes only when all of these hold:

- an `init` event came and passed the check above (a `SUCCESS` result or a `step_update` before that, or a
  second `init`, kills the run; a failed `result` before it is `agy`'s own error, and no time limit hides it), and exactly one `result` came (a second one kills the run);

- the `result` event has `status: "SUCCESS"` and no text in `error`;
- the process exited with code 0, or the plugin killed it with its 5 s kill after `result` (a kill
  at a time limit fails the run, also within those 5 s);
- the prompt was written to stdin in full, and no child of `agy` kept the output open for 5 s after `agy` ended (§7);
- no refusal was seen: no `denied_actions`, no tool step with a `tool_info.error.message` that
  contains `permission check failed` (T29, T57) or `deny rule` (T3), and no stderr line that
  contains `auto-denied`. The error texts are checked on every tool step, whatever its `state`. A
  tool error for another reason (a relative path, a missing file; T54) is the model's own mistake,
  which it can fix in the same run, so it does not fail the run. T57 shows why each signal counts
  alone: a refused write gave an `ERROR` step but no `denied_actions`.

`agy` exits 0 after a refused tool ("soft-denied", the docs). The failure names the refused action.
This is Principle IV's "Do not judge a run by its exit code alone".

Which fields are documented: the docs (CLI "Headless mode" page) list the `init`, `step_update` and
`result` events, `permission_mode`, `agent`, `cwd`, `tool_name`, `state` (`ACTIVE`, `DONE`),
`status`, `response`, `result.error` ("present only on failure"), `subagent_info` and the stderr notice. In "Tool
calls in the stream" they say `tool_info` "holds `name`, `parameters`, `output`, and—when the tool
fails—an `error` object with `type` and `message`". Not documented: `state: "ERROR"`, the name of
the path key inside `parameters` (`Path`), the text of the error messages, `denied_actions` and the
text of the stderr notice. `Path` is different from the others: a file step must have a `Path`
inside the profile to go on, so normal runs depend on that key name. `parameters` itself is
documented; only its key is seen, not documented. This is recorded in the plan's Constitution Check,
and no documented way to read the path exists. It fails closed: if a later `agy` drops `Path`, runs
fail with the message above. The task result's list of changed files also comes from `Path` and is
best effort. The other fields are read only to fail a run. If it changes the refusal signals, a
refused tool could go unseen and the run would pass with a weaker answer; `agy` itself still refused
the tool, so nothing outside the profile happens. The tests and the release run catch such a change
on a new version. `state: "DONE"` does not prove that a tool worked: refused reads also ended `DONE`
(T29, T46).

Stream tool names and rule names are not the same list. The runs showed these `tool_name` values:
`read_file`, `write_file`, `edit_file`, `run_command` and `search_web`. The permission rules use
the actions `read_file`, `write_file`, `read_url`, `execute_url`, `download_url`, `command`,
`unsandboxed` and `mcp`. The guard compares `tool_name` with the profile's agent `tools` list,
which uses the stream names, so it does not need a mapping.

### Bypass flags

The docs say that `agy -p` runs in `auto` mode when no mode is set (v1.5.7 and later). No plugin
run relies on that default: every run sets `agentMode` in `--settings`, and the guard checks
`init.permission_mode`. With a planted `agentMode: "auto"` and no plugin `--settings`, the run
started in `proceed-in-sandbox` and wrote a file (T8); with the plugin's `--settings` it did not.

No profile uses `--dangerously-skip-permissions`, `--mode auto`, `agentMode: "auto"`,
`toolPermission: "always-proceed"` or `proceed-in-sandbox`. The adapter has no option for such a run, and it refuses a value that looks like a flag.

## 5. Sign-in

The route follows what `agy` will use for a run:

1. **Gemini API key**, when the user's real `settings.json` has `modelProvider: "gemini"`. Then
   `GEMINI_API_KEY` must be set; if it is not, setup is not ready and names the variable (T17: a run
   fails at once with "modelProvider is set to "gemini" in settings.json, but the GEMINI_API_KEY
   environment variable is not set"). If it is set, setup runs one tiny review-profile run with the
   prompt `Reply with OK`. Ready means the run passes by the same rules as every run (§4). Any other
   result is not ready, with the error text (a bad key gave `API_KEY_INVALID`, T17). `agy login
   --status` does not check the key (T17), so it is not used for this route. With `AGY_ADC_AUTH=true`
   set too, `agy` tries ADC and ignores the key (T82), so on every route but ADC the plugin starts `agy`
   without that variable. Decision (2026-12-22, ticket #5 plan review); rejected: passing both on, as
   first planned, because a valid key would then fail.
2. **Google Cloud ADC**, when `AGY_ADC_AUTH=true`: `agy login --status`. The plugin's home hides the
   user's gcloud folder on macOS and Linux (`~/.config/gcloud`; on Windows it is under `%APPDATA%`,
   which the plugin does not change, so on Windows it looks for no default file and sets nothing).
   So on macOS and Linux, when `GOOGLE_APPLICATION_CREDENTIALS` is not set and the
   user's `application_default_credentials.json` exists there, the plugin sets
   `GOOGLE_APPLICATION_CREDENTIALS` to its absolute path, the documented ADC variable. When
   `CLOUDSDK_CONFIG` is set (gcloud's config folder), it takes `application_default_credentials.json`
   in that folder instead, on every system. A `GOOGLE_APPLICATION_CREDENTIALS` that is already set
   is kept as it is. It sets the variable only when the file exists; otherwise `agy`'s normal
   ADC lookup goes on (for example to a metadata server). It never copies or reads the file. 
   An empty `GOOGLE_APPLICATION_CREDENTIALS` or `CLOUDSDK_CONFIG` counts as unset, for this rule and for the default-file lookup above, as Google's ADC lookup and gcloud treat it. On this route only, a `GOOGLE_APPLICATION_CREDENTIALS` or `CLOUDSDK_CONFIG` that is not fully qualified (relative, and on Windows also `\x`, `/x` and `C:x`, the plugin data folder's rule) is refused: setup reports not ready and every run refuses before `agy` starts in print mode, naming the variable and asking for a full path, because setup, the commands, the worker and the hooks start in different folders (and drives) and such a path cannot name the same file for all of them. The review gate blocks the stop on it, as on a sign-in failure. The other routes do not read these variables, so they ignore them. Exit 0 is ready. Exit 1 is not ready, with its stderr ("application
   default credentials (ADC) are not configured or invalid ...", T17).
3. **Google account** otherwise: `agy login --status`. Exit 0 with "Signed in as ..." is ready (T4);
   exit 1 is not ready, and setup names `!agy login`.

`agy login --status` and its exit codes are documented. It runs with the review profile's home and
environment, in an empty run folder, after setup writes that home (agent file and settings, as before
every run). The plugin reads no other undocumented exit code: a run passes
or fails by the rules in §4. Setup and the docs name the variables,
never their values. The plugin never writes or logs a key. Only the Google account route has a live
"ready" answer; the ADC and API key "ready" answers are open (§9). Until a real run of each is
recorded, the README says that they were not tested (a wrong API key was: `agy` refuses it, T82).

## 6. Supported `agy` versions

- `agy --version` prints the version (`1.6.0`). It is documented on the ACP page ("confirm that
  `agy` is on your `PATH`: `agy --version`"). `agy changelog` showed 1.5.32 as its top entry while
  1.6.0 was installed, so it is not used.
- Setup parses the first `x.y.z` on stdout (not on stderr, where a warning can hold another version) and refuses versions below 1.6.0, the version these
  checks ran on, with "`agy` <found> is older than 1.6.0, the oldest version the plugin supports",
  and the update step (update it with `agy update`, check `agy --version` in your own terminal,
  then run setup again).
- A later version is supported while the tests and the release run pass on it. The docs name
  the version of the last real run (1.6.2, ticket #5).

## 7. Decision: option A, print mode with stream JSON

Option A is chosen. The owner left the choice to Claude for this run ("you will need to get it done
with all your recommendations", 2026-12-18), and the run report lists it under "To verify":

- Print mode with stream-JSON input lets the plugin check `init` before the prompt is sent (T9).
- ACP's extra control, the approval of commands and file changes, adds nothing for the review and
  read-only profiles, which deny those by rule. For write tasks it would add a check before each
  file change; `agy`'s own workspace check already refuses every outside path tried (§3).
- Both options load repo customizations the same way, so ACP gives no safety gain.
- Print mode is one process per run, as in copilot-plugin-cc, which keeps the cancel and job code
  that the sister repo already proved.

### Design rules that follow

- **Run.** `agy --input-format stream-json --output-format stream-json --settings <file> --agent
  <profile agent> [--print-timeout <limit>] [--model <m>] [--effort <e>] [--conversation <id>]`, the
  documented call with no `-p` (T67: `init` came before any prompt, then one message gave
  `SUCCESS`). After the `init` check, the plugin writes one line,
  `{"event":"user","message":{"role":"user","content":[{"type":"text","text":<prompt>}]}}`, and
  closes stdin.
- **Start.** `spawn` with an argument array, `shell: false`, `windowsHide: true`. `agy` is a native
  program, so there is no `.cmd` shim; `resolveLauncher` from copilot-plugin-cc finds `agy.exe` on
  the PATH. On macOS and Linux the process starts as its own group, so a cancel reaches its child.
- **Events.** Split stdout at LF only (copilot-plugin-cc PR #144). A line that is not JSON, or JSON
  that is not an object with an `event`, or an event type other than the three the headless docs
  name (`init`, `step_update`, `result`), ends the run with an error that quotes it.
- **Secrets in output.** Before any child output (stdout lines, stderr, `result.error`, `response`)
  is shown, logged or stored, the plugin replaces the value of `GEMINI_API_KEY`, when set, with
  `[GEMINI_API_KEY]`. It does the same to the review context before it is put in the prompt or
  written to patch files, so an untracked `.env` with the key is never copied into the plugin's
  files (FR-028), and to a task's prompt (from the arguments, stdin or `--prompt-file`) before it
  is stored in a job file or sent, because `agy` keeps the prompt in its conversation (T64). The
  rule is general: every text the plugin writes to its files or sends to `agy` (prompts, focus
  text, review context, the gate's `--context-dir` files including Claude's last message, job
  files and logs) has the value replaced first (git encodes binary patches, so the text replacement cannot see a key in them: when `GEMINI_API_KEY` is set, the git calls run without `--binary`, and git then writes only "Binary files ... differ" for a binary file, and a staged or branch pure rename,
  with git's default rename detection, only its `rename from` and `rename to` lines (an inline
  submodule diff
  prints only that line with or without `--binary`). Other secrets in a repo are sent as copilot-plugin-cc
  sends them (spec.md, "Accepted limits"). A task's own `read_file` results are `agy`'s and are not
  changed.
- **Answer text.** The `response` of the `result` event. Progress comes from `step_update` events:
  `tool_name` and the `state` of each tool step.
- **Review output.** `--json-schema` gave `structured_output: null` (T15), so the schema goes into
  the prompt, and the plugin parses the JSON from the answer text (also inside one code fence, or
  with text around it; copilot-plugin-cc PRs #42 and #102) and checks it against the schema
  locally.
- **Diffs.** The collector uses copilot-plugin-cc's git calls as they are: `--binary`,
  `--no-ext-diff` and `--submodule=diff`, except that `--binary` is left out when `GEMINI_API_KEY`
  is set (above).
- **Review context.** `agy` keeps only the first 191,582 bytes of one stdin message and drops the
  rest, also when the message is split into several text blocks (T36, T37). So the context goes
  inline only while the whole prompt stays under 128 KiB and the inline context leaves nothing out:
  when copilot's inline collector would cut or skip a text file (an untracked file above 24 KiB),
  the review uses patch files even when the prompt is small. Otherwise, the plugin writes the exact
  patches (staged, unstaged and untracked for a working tree; the merge-base range for a branch)
  into the review's working folder, names them in the prompt by absolute path (untracked text files
  whole, without copilot's 24 KiB cut for inline context, copied as a stream and never read whole
  into memory, up to 16 MiB of untracked text in all per run; a file that would pass that total is
  named as skipped with its size, as copilot names a file above 24 KiB; a skipped binary file is
  named; a failed write, such as a full disk, removes the partial files and fails the review, and
  the gate blocks the stop with the reason), and the review agent
  reads them with `read_file` (as copilot-plugin-cc does with its patch folder, PR #134). `agy`
  reads a large file in pieces: a 567 KB patch was read to its last line (T54b). The patch folder is
  removed with the run folder. Before git's output is written to a patch file or put in the prompt,
  the `GEMINI_API_KEY` value is replaced, as above.
- **Every stdin message.** The plugin measures the UTF-8 bytes of the serialized JSON line (after
  JSON escaping and after the context file paths are filled in) before it starts `agy`. The gate
  hook uses the same measure when it decides to pass patch files. When the line with the patch
  paths filled in is still above 128 KiB (a change to many files), the plugin writes the repository
  summary that copilot keeps inline (git status, the file lists) and the path list to one
  `patches.txt` file in the working folder and names only that file; in patch mode no untracked file
  body is ever inline, as above (for the gate, the companion
  writes it after it copies the hook's files). A line still above 128 KiB after
  the context moved into files is refused with its size and the limit. A line above 128 KiB never
  goes to `agy`: a review or the gate moves the context (and, for the gate, Claude's last message,
  whenever the serialized line with it inline is above 128 KiB, also when the raw message is smaller)
  into files in the working folder; a task refuses with "The task prompt is <n> KiB; the limit is
  128 KiB", so nothing is cut without notice.
- **The folder of a task (2026-12-23).** The file tools of `agy` refuse a relative path ("must be an
  absolute path"), and `agy` does not tell the model its working folder. In a real run, "Read a.txt"
  failed, `agy` then tried `/proc/self/cwd/a.txt`, and the guard stopped it. So the plugin adds "The
  working folder is <path>. Give the file tools absolute paths." to the end of each task prompt, and
  the 128 KiB limit counts it. The same request then worked. Rejected: the agent file, which all
  repos share. A gate run needs no such line, because its files are named by absolute path.
- **The review gate.** The gate hook starts the companion's `task --json` with
  `ANTIGRAVITY_COMPANION_STOP_GATE_RUN_ID` set (as copilot). A task with that variable set runs the
  review profile, not the read-only task profile, with the context the hook collected. Above 128 KiB,
  or when the inline context would cut or skip a text file (the same rule as reviews), the hook
  stages patch files in `<plugin data>/runs/<gate run id>/context` and passes that folder
  with `--context-dir` (as copilot). The companion takes `--context-dir` only with the gate variable
  set, only when that variable is one path segment of letters, digits, `-` and `_` (no `.` or
  `..`), and only when `--context-dir` resolves inside that folder, copies only regular files from it (no links, no subfolders) into
  the review's working folder, and then appends one fixed block to the end of the prompt that
  names their absolute paths (or `work/patches.txt`). It fills no placeholder, so text in Claude's
  last message, even a literal `{{CONTEXT_FILES}}`, is never replaced, and the hook can measure
  the same block with the longest paths. When the hook stages patch files, it also writes its
  repository summary (git status and the file lists) as one more file there, and `{{REVIEW_INPUT}}`
  keeps only a line naming the files (the file is `summary.txt`; `patches.txt` is the companion's); no untracked file body stays inline
  (copilot keeps each one up to 24 KiB inline). The hook measures the line as the companion will send it, with each staged file named by the longest path it can get (`<plugin data>/runs/<run id of the longest form>/work/<file>`); when that line with Claude's last message inline is above 128 KiB, it stages the message as `claude-response.txt` too, and `{{CLAUDE_RESPONSE_BLOCK}}`, copilot's place for the message, names that file instead (2026-12-23, ticket #8; rejected: the message in `{{REVIEW_INPUT}}`, because copilot's prompt keeps it in the task block). The companion measures the stdin line again
  after that.
- **Gate staging cleanup.** The gate run id is `stop-gate-<hook pid>-<random>`. The gate hook removes
  `<plugin data>/runs/<gate run id>` in a `finally` step, after success, failure, a time-out or a
  cancel. A hook stopped by force skips that step, so each gate run first removes every
  `runs/stop-gate-<pid>-*` folder whose hook process is gone, as copilot's `removeStaleGateFolders`
  does (copilot `5fef77a`).
- **Conversations.** A task records the `conversation_id` of its run. `--resume` passes
  `--conversation <id>` with the profile of the new run, and only within one mode (read-only or
  write), as in copilot-plugin-cc; each mode's conversations live in its own home. The output shows
  only the id, never an `agy` command to resume in a terminal.
- **Cancel.** As copilot-plugin-cc: `cancel` and `SessionEnd` stop the job's saved process tree
  with `terminateProcessTree` (`taskkill /T /F` on Windows, the process group on macOS and Linux)
  and mark the job `cancelled`. The job also saves `agyPid`, the `agy` child's id, and the run
  folder's path (`runDir`); on macOS and Linux, where `agy` starts as its own group, they stop that
  group too. As copilot's `guardCopilotStart` (`5fef77a`), the adapter starts `agy` inside the
  locked state update that saves `agyPid` in the job file and the `state.json` summary; the update
  starts nothing when the job is gone or no longer `running`, and refuses for a closed session. So
  a cancel either sees `agyPid` or finds a job that never starts `agy`; if the save fails, the adapter stops the `agy` it started and reports its id when
  that stop fails too (its error has `agyStillRunning` and `agyPid`, and the job saves that id, also when it was cancelled meanwhile).
  `cancel` and `SessionEnd` remove the run folder once the tree has exited. When a tree kill fails and `agy` still runs, the job keeps
  its `pid` or `agyPid` and `runDir` and has a pending stop (copilot's `hasPendingStop`: a `cancelled` or `failed` job that still has `pid` or `agyPid`): it is not pruned and
  `SessionEnd` leaves it alone, until a later cancel stops the tree; a cancel whose kill fails stays `cancelled` and names the
  surviving id. Every other kill the companion
  makes of its own child (the 60 s `init` limit, the gate's 800 s limit, the API key sign-in run's 60 s limit, a
  guard stop) uses the same
  tree kill. Like copilot-plugin-cc, this signals a saved process id, which the system could in
  rare cases have given to another process (spec.md, "Accepted limits").
  Decision (2026-12-22, ticket #5 plan review): when `agy` itself has ended and its stop failed (only its children
  are left, or the stop failed for another reason meanwhile), the error has neither `agyStillRunning` nor
  `agyPid`, and it names the children when the stop gave their ids. Rejected: keeping the id, because a
  later cancel could then stop another program that got it.
- **No shared server flags.** `--no-server` and `--server` are in `--help` and the 1.6.0 launch
  post ("Agent View in Antigravity CLI"), but not in the CLI docs (antigravity.google/docs/cli), so
  Principle III keeps them out. The post says local CLI sessions attach to a running Remote Control
  (`agy remote-control start`) automatically; the CLI docs say a Remote Control connection is opt-in
  per CLI instance. A plugin run uses its own `agy` home, where no Remote Control or shared server
  is started, and a default run starts its own server child (log: "Starting language server
  process") and leaves nothing behind after it ends or is killed (T cancel, T22). Whether a run in
  the plugin home can attach to a Remote Control daemon started in the user's own home is not
  checked live: it is listed under "To verify". If the CLI docs add `--no-server`, every run passes
  it.
- **Time limits.** Every run waits at most 60 s for `init` (it came after 1.5 s in T9); then it
  kills the tree and fails with "`agy` did not start within 60 s". A failed `result` with no `init` ends this limit
  and the one of the API key sign-in run: then only the 5 s wait after a `result` counts, so that `agy`'s own error is shown. After `init`, reviews and tasks
  have no limit, as upstream: the user cancels them. A gate run (a task with the gate's run id set)
  passes `--print-timeout 780s`; `agy` then ends with `status: "ERROR"` and "print timeout" on
  stderr (T62), and the plugin kills the tree at 800 s if it has not exited. That leaves room inside
  the hook's 900 s. The version check has 30 s and `login --status` 60 s; both run through `runShortCommand` in an
  empty run folder with the review profile's home and environment. The API key sign-in is a run
  with its own 60 s limit.
- **A child of `agy` that outlives it.** Decision (2026-12-22, ticket #5 plan review): when the output is
  still open 5 seconds after `agy` has exited, the plugin closes the pipes and fails the run, also after a
  `SUCCESS`. On macOS and Linux it first stops the rest of the process group. It never signals the pid of an
  ended `agy`. Rejected: waiting for the output to end, as copilot does, because a review or a task has no
  time limit and would hang; and a pass after a `SUCCESS`, because the notice of a refused tool can be missing.
- **`transfer`.** Dropped. `agy` has no documented way to import a Claude Code transcript.
- **Models and effort.** `--model` passes through. `--effort` is documented ("`low`, `medium`,
  `high`, `xhigh`, or `max` (depending on the model)"). The plugin passes the upstream values that
  `agy` documents: `low`, `medium`, `high`, `xhigh`. Upstream's `none` and `minimal` give an error
  that names the accepted values. `max` is not added, as copilot-plugin-cc did not add its own
  extra value.

Decision (2026-12-21 and 2026-12-22, ticket #4), for the programs that the plugin starts itself:

- **Program lookup on Windows.** Windows looks for a bare name such as `git` in the working folder
  first, and that folder is the reviewed repo. `process.mjs` sets
  `NoDefaultCurrentDirectoryInExePath` for its own process, because the variable has no effect when
  only the child has it. Rejected: the bare lookup, as copilot does, because a `git.exe` in a repo
  would run. A relative folder that the user put on the PATH, such as `.`, still counts: it is the
  user's own setting, and every shell follows it. On macOS and Linux the adapter makes such an entry absolute
  from the caller's folder (2026-12-22, ticket #5), so the version check and the run, which have different
  working folders, start the same `agy`.
- **Git's own output.** Every git call gets an environment without `GIT_REDIRECT_*` and
  `GIT_TRACE*`, and with the Trace2 targets set to `0`, which wins over the git config. Forced colours
  are off, and the commit list checks no signature. Rejected: the user's environment as it is, as
  copilot does: a redirect leaves the review with no output, a trace writes text that nothing has
  cleaned, colours break the split of a diff into files, and the signature check starts a program that
  the repo's config can name.

Decision (2026-12-22, ticket #4 code review), where the copied code gave a wrong result:

- **What counts as a change.** A review that starts in a subfolder looks for untracked files in the
  whole repo, and an untracked nested repo alone is no change, because the review skips it. Rejected:
  copilot's look below the starting folder only, which can pick the wrong target.
- **An ended process on Windows.** `taskkill` answers in the system's language. Exit code 128, a root
  that is gone and a message with no number but the root's pid mean "already ended", and so do the
  English "not found" texts, as in copilot. Any other message that names no process is an error. Rejected: copilot's check of the English text only.
- **A log that cannot be written.** The run goes on, and a run that prints its progress on stderr shows
  the first error there. Rejected:
  copilot's error, which fails a healthy run.
- **A job file that cannot be written at the end of a run.** `state.json` still gets the final status
  and loses the pids of the ended processes, and the job log names the error. The result is then
  only in the job log, and the job's error message says so when the log has it. The pid of an `agy` that
  could not be stopped is kept in `state.json`, because `cancel` needs it. Rejected: copilot's both records or
  none, which leaves an ended job "running" with pids that another program can get.
- **The collector's default size limit** for an inline diff is 128 KiB, the limit of a whole prompt. The
  text of new files counts too, and the files past the limit are not read. Rejected: copilot's 256 KiB,
  which can never fit. Also rejected: a limit for tracked files only, because a large tree of new files
  can fill the memory.
- **A target that the user names.** `--base` and `--scope branch` do not look at the working tree, so a
  file there that git cannot read does not stop a branch review. Rejected: copilot's scan first.
- **A tag with the name of the base branch.** When the plugin itself
  detects the default branch, it gives git the full name of the branch. Rejected: the short name, as
  copilot has it, for which git takes the tag first, so the review can be empty; and a branch-first
  lookup for `--base`, because a value that the user names must be what git takes it for.
- **A state lock that is busy when it is released.** On Windows, another program can hold the lock file
  for a moment. The release tries again for up to 250 ms, also when the caller's deadline has passed. A
  release that fails does not change the result of the update, and the next update of the same process
  tries it again. The lock of an ended process that is busy is tried again until the update's lock
  timeout. Rejected: copilot's single try, after which the lock names a live process and blocks each
  later update.
- **A workspace opened by another name.** The whole name of the state folder comes from the real path.
  Rejected: upstream's folder name from the path as given, because a link or a short Windows name then
  gives a second job list for the same folder.
- **A job id with path parts.** The job file and the job log refuse it, by the rule of the run folder:
  letters, digits, `-` and `_`. Rejected: copilot's paths without a check, because a damaged id could
  name a file outside the plugin's folder.
- **A workspace with a very long folder name.** The slug of the state folder has at most 200 characters.
  Rejected: the copied slug with no limit, because with a name of 239 characters or more the system refuses
  the state folder, and no command can run.
- **A job log that cannot be read.** The status shows that job with no progress lines. Rejected:
  copilot's error, which hides every job.

Decision (2026-12-23, ticket #15), for the text after a slash command:

- **Splitting the text into arguments.** A backslash escapes only a quote after it. A quote opens quoted text
  only at the start of a word or after `=`, and only when the same quote comes again later. The last such quote
  always ends the text, so a quoted folder path can end in a backslash when no later value uses the same quote. `""` is an empty
  argument. Rejected: the copied rules of upstream and copilot, which damage a Windows path, let an apostrophe hide
  each option after it, and drop an empty value. Also rejected: a backslash that keeps a space in a
  word, because a Windows folder path can end in a backslash.

## 8. Fixes from the sister repo

copilot-plugin-cc fixed these defects in shared code after its 1.0.0. They also exist upstream, so
the port takes them, each in the ticket that ports the file. The code comes from copilot-plugin-cc
at `5fef77a` (Principle II), and the PR lists the copilot PR.

| Copilot PR | Fix | Files here | Ticket |
| --- | --- | --- | --- |
| #27 | Show non-ASCII file names unquoted in the review context | `git.mjs` | #4 |
| #37 | Create the state lock with its owner already written | `state.mjs` | #4 |
| #38 | Keep equals signs in long option values | `args.mjs` | #4 |
| #39 | Keep the leading status column in the review context | `git.mjs` | #4 |
| #41 | Match an explicit result reference against all jobs first | `job-control.mjs` | #4 |
| #42 | Get a verdict when a review ends without valid JSON | companion, adapter, adversarial prompt | #6 |
| #43 | Accept a taskkill failure for children that already exited | `process.mjs` | #4 |
| #46 | Show the setup step when rescue cannot run the CLI | rescue command, agent, runtime skill | #7 |
| #47 | Name setup when a run fails without a login | companion, adapter, gate hook | #5 (companion, adapter), #6 and #7 (the signed-out tests of the review and task commands), #8 (gate hook) |
| #48 | Skip headings and label lines when picking a job summary | companion | #7 |
| #49 | Keep a trailing no-break space on the last file of a branch review | companion | #6 |
| #50 | Name a child that a cancel cannot reach after its parent exits | companion, `process.mjs`, session hook | #4 (process), #7, #8 |
| #75 | Run Windows stops at the same time; three timing tests | `process.mjs`, session hook test | #4, #8 (the SessionEnd test) |
| #77 | Keep the SessionEnd hook inside its timeout when taskkill is slow | `process.mjs`, session hook | #4, #8 |
| #97 | Keep a stopped gate job cancelled when it was saved as failed | companion, gate hook | #8 |
| #102 | Read the review verdict when the model writes text around the JSON | adapter | #6 |
| #104 | Escape backslashes in status table cells | `render.mjs` | #4 |
| #134 | Give reviews the whole diff of a large change | companion, `git.mjs`, gate hook | #4, #6, #8 |
| #144 | Split JSON events at LF only | transport helper | #5 |
| #145 | Go past a reclaim lock whose owner is dead | `state.mjs` | #4 |
| #146 | Use the remote branch when the default branch has no local ref | `git.mjs` | #4 |
| #148 | Skip untracked files whose real path is outside the repo | `git.mjs`, review safety test | #4, #6 (the review safety test) |
| #150 | Make the state folders and job files owner-only | `state.mjs`, `tracked-jobs.mjs` | #4 |
| #152 | Keep the session name free of characters the CLI refuses | adapter | not needed: `agy` takes no session name |
| #154 | Show an untracked folder link once, with nothing behind it | `git.mjs`, review safety test | #4, #6 (the review safety test) |
| #157 | Copy the logged-in account names into the plugin's CLI folder | setup, adapter, `state.mjs` | not needed: the Google sign-in is in the key store (T4) |

The fixes that copilot-plugin-cc made before its 1.0.0, while it ported the same files (locked
state updates, process groups, the background start order, hook time budgets, closed sessions,
no shell), are part of the copilot files at `5fef77a` and come with them. The call-site map names
each one.

### Ticket #3 (2026-12-18)

- The list above goes in `UPSTREAM.md` as its own section, apart from the upstream sync tables:
  each fix is `pending` with its ticket, a fix split over tickets keeps each part's ticket, and #152
  and #157 are `skipped` with the reasons above. Rejected: keeping the list only here, because
  `UPSTREAM.md` is where a later sync looks for work that is still open.
- The fake `agy` of #3 gets its own test (`tests/fake-agy-fixture.test.mjs`), because no other test
  uses it until #4 (T030). On macOS and Linux the test starts it by name with a `PATH` that holds only the
  fake's folder, with a link to the running `node` in it, so a real `agy` never answers. Rejected: running it only through
  `node`, which would not test the file mode or the shebang.
- `scripts/bump-version.mjs` keeps upstream's version pattern and write order. Rejected: a strict
  SemVer check and checking every file before the first write, because both change upstream
  behaviour that #3 does not ask to change (Principle I). Its tests cover each checked field.

## 9. Live checks

One real line of each event kind, from T10 (paths, ids and the response text redacted; the `init`
tool list cut short and the `json_schema` fields left out). They show the shape only: T10 ran with
the home's `strict` and refused its reads, so a passing run of the fake uses `request-review`
and no `denied_actions`:

```json
{"event":"init","conversation_id":"<id>","init":{"cwd":"<work>","agent":"ro-reviewer","tools":["read_file","…"],"permission_mode":"strict"}}
{"event":"step_update","step_update":{"conversation_id":"<id>","step_index":2,"state":"DONE","step_type":"tool","tool_name":"read_file","duration_seconds":0.0279018,"tool_info":{"name":"read_file","parameters":{"Path":"<work>\\calc.py"}}}}
{"event":"result","result":{"conversation_id":"<id>","status":"SUCCESS","response":"<text>","duration_seconds":2.8883429,"num_turns":1,"usage":{"input_tokens":641,"output_tokens":86,"thinking_tokens":41,"cache_read_tokens":0,"total_tokens":727},"denied_actions":[{"action":"read_file","display_name":"ReadFile"}]}}
```

| Check | Setup | Result |
| --- | --- | --- |
| T1 | `-p`, `--output-format stream-json`, `--mode plan`, from Node, no console | Exit 0 in 6.8 s. Events `init` (`permission_mode: "request-review"`, 61 tools), `step_update`, `result` (`status: "SUCCESS"`) |
| T2 | Plan mode, asked to write a file, run `git status` and fetch a URL | Model declined; `agy` wrote `implementation_plan.md` in its own `brain` folder with `write_file` and asked for approval |
| T3 | `accept-edits`, `--settings` with `toolPermission: "strict"` and the deny list | `init` `strict`; write and two commands: step `state: "ERROR"`, "Matches user-configured deny rule"; `search_web` ran; exit 0, `SUCCESS` |
| T4 | `USERPROFILE` and `HOME` set to a new folder | `agy` made `.gemini/` there; still signed in; run `SUCCESS` |
| T5 | Repo with `.agents/hooks.json` (SessionStart, PreInvocation, PreToolUse, Stop), `.agents/mcp_config.json`, a skill, an agent, `AGENTS.md`; new home; deny settings | SessionStart, PreInvocation and PreToolUse hooks and the MCP server wrote their markers; the model tried to read the repo skill; `result.denied_actions` listed the refused read |
| T6 | Same repo, working folder empty, repo added with `--add-dir` | Same markers again |
| T7 | Agent `ro-reviewer` with `tools: [read_file]` in the plugin home | `agy agents` lists it; `init.agent` names it; `init.tools` still lists 61 tools; no web search or write tried |
| T8 | Home `settings.json` with `always-proceed`, `auto` and broad allow rules | Without plugin `--settings`: `proceed-in-sandbox`, the write happened. With them: `init` `strict`, command refused, no file |
| T9 | `--input-format stream-json`, `-p=` | `init` came after 1.5 s, before any stdin message; then one `user` message gave `SUCCESS`, exit 0. A message without `message` gave exit 1 |
| T10 to T14 | `agentMode: ""`, `strict`, allow rules for the workspace in several forms | Every workspace read refused; a refused tool ends the run with an empty answer; parallel reads report errors on the wrong step |
| T15 | Agent with `tools: []`, asked to read and write | No tool step; correct review; `--json-schema` gave `structured_output: null` |
| T16 | Agent with `tools: []` in an empty folder, repo with hooks elsewhere | No marker; correct review; exit 0 |
| T17 | API key route with a bad key and with no key; ADC route without credentials | See §5 |
| T18 | Only `USERPROFILE`, or only `HOME`, set | Only `USERPROFILE` moves the home on Windows |
| T19 | Write profile in a repo | File fixed with `edit_file`; a read in the profile folder refused |
| T20, T21 | Read-only task profile | Workspace read worked; no file made; `win.ini` refused |
| T22 | `--no-server` | Works; not used, not in the CLI docs (§7) |
| T23 | Repo with permissive `.agents/settings.json`, `.gemini/settings.json` and `.gemini/antigravity-cli/settings.json`; read-only task profile | `init` `request-review`; no command, no file. Weak evidence (the agent's tool list blocks those anyway); T50 replaces it |
| T24 | Working folder `repo/sub`; `.agents` (hooks, MCP) only in the repo root | SessionStart, PreInvocation and Stop hooks and the MCP server ran |
| T25 | `strict`, allow `read_file(*)` | `C:\Windows\win.ini` read |
| T26 to T33 | `strict`, allow `read_file(<workspace>/**)` and other forms, forward and back slashes; a write profile in `strict` | Workspace reads refused or `DONE` with `denied_actions` and an empty answer; no form works |
| T34 | Home `settings.json` `strict`, `--settings` `request-review` | `init` `request-review`; PONG |
| T35b, T35c | `.agents` (hooks, MCP) in a folder that is not a repo; working folder its subfolder, then the folder itself | No marker from the subfolder; all markers from the folder itself |
| T36, T37 | One stdin message of 770 KB; then 578 KB in four text blocks | Both kept exactly 191,582 bytes and replaced the rest with `<truncated N bytes>` |
| T38 | Repo with `.gemini/hooks.json`, `.gemini/config/hooks.json` and MCP files in both places | No marker |
| T41 to T45 | Clean home, read and write profiles, files outside the workspace | `%TEMP%` read and written; `%USERPROFILE%` and `%LOCALAPPDATA%` refused |
| T46 to T48 | Same, `TEMP` and `TMP` set to a plugin-owned folder | Real temp read and write refused; workspace read works |
| T49 | Home allows `read_file(*)` and outside access; plugin `--settings` | Read in `%LOCALAPPDATA%` refused |
| T50 | Repo `.gemini` settings files allow `read_file(*)` and outside access; plugin `--settings` | Same read refused |
| T51 | `TEMP` set to a plugin folder; read and write there | Both worked: the temp exception follows `TEMP` |
| T52 | Clean home, no `--settings` | `init` `request-review` (the default) |
| T53 | `--settings` file that is not JSON | Exit 1 before `init`: "--settings must be a JSON object" |
| T54 | Review agent, 567 KB file, relative path | `agy` refused the relative path; the model then ran `manage_task`, which is not in the agent's tools |
| T54b | Same, absolute path | About 18 `read_file` steps in pieces; the answer was the file's last line |
| T55 | Write profile, deny rules for the temp folder path in six forms | Write and read there still worked |
| T56 | Home `strict`, no `--settings` | `init` `strict` |
| T57 | Read-profile settings (`write_file(*)` deny), write agent, write to the temp folder | Refused: `ERROR` step "permission check failed"; no file; `SUCCESS` and no `denied_actions` |
| T58 | Read agent and settings, asked to search the web | No tool step; the model said it has no `search_web` |
| T59 | Read settings, write agent, `edit_file` on a workspace file | Refused (`ERROR`); file unchanged |
| T60 | `TEMP` set to a plain file, write profile | A file under it refused; the file itself overwritten |
| T61 | `TEMP` and `TMP` set to the workspace (a git repo) | Real temp read and write refused; workspace read works; `git status` clean |
| T62 | `--print-timeout 3s`, long answer | `status: "ERROR"`, stderr "print timeout after 3s", exit 3 |
| T63 | Read agent asked to list every tool it can call | `read_file` and `manage_task` only; no `search_web` |
| T64 | `--effort high`; then `--conversation <id>` in a new run with the same home | Both `SUCCESS`; the resumed run recalled a word from the first |
| T65 | A junction and a symbolic link in the workspace that point outside; read and write through them | All refused; no file made. `agy` checks the real path |
| T66 | Write profile, read and write inside `.git` | Refused with no plugin rule; no file made |
| T67 | The documented stream-JSON call with no `-p`, stdin open | `init` after 2.9 s, before any prompt; then one message gave `SUCCESS` |
| T68 | `AGENTS.md` with a rule and with an `@` include of an outside file; plugin agent, then an agent with `excludeDefaultComponents: false` | The plugin agent ignored both; the other agent followed the rule |
| T69 | Read settings with `agentMode: ""` | Workspace read works. Not used: `init` cannot show whether `""` replaces a home `agentMode`, so every profile keeps `accept-edits` (T8, T57, T59) |
| T70 | Write profile with `write_file` deny rules for the customization places, in the documented Windows form; `TEMP` and `TMP` set to the workspace and the plugin-style home, as the plugin runs it | New files, `edit_file`, other letter case and an 8.3 short path all refused before they ran; files unchanged; a normal workspace write in the same run worked |
| T71, T72 | Inline includes in `AGENTS.md`: outside and inside; last-access trace | Outside include never opened, not inlined; inside include opened (also by the plugin agent, content not used) |
| T73 | Absolute and `~/` includes, both forms, both rule files; named-pipe trace | Never opened. An inside include that is a link was followed to the pipe outside the workspace |
| T74 | Plain `@notes.md` mention in `AGENTS.md` and `GEMINI.md`, `notes.md` a link to a named pipe | Opened in every run: the plain form also follows an inside link outside |
| T75 | `--separate-git-dir` inside the workspace; write profile with and without a deny rule for it; `TEMP` and `TMP` set to the workspace | Without: the config edit and a new hook both worked. With: both refused, config unchanged |
| T76 | A rule file mentions a regular file that mentions or includes a pipe link | Never opened: mentions are not followed through a mentioned file |
| T77 | Rule files in a subfolder with both forms naming a pipe link; the model reads a file in that subfolder | Never opened |
| T78 | Write profile deny rules; a junction to `.gemini`, a file link to `AGENTS.md` and a junction to the root, used to write the denied files | All refused, files unchanged; a file not denied and a normal file written. Deny rules match the real path |
| T79 | `modelProvider: "gemini"` only in `--settings`: no key, a wrong key, and none | No key: exit 1 with `agy`'s error; wrong key: `API_KEY_INVALID`, key not echoed; none: Google sign-in, `SUCCESS` |
| T80 | A parent repo with `.agents` hooks; `agy` started in a worktree inside it (`.git` file) and in a nested repo (`.git` folder) | No hook ran from either; from the parent root, three hook markers |
| T81 | `agy` mid-answer (agent `no-tools`, then `ro-reviewer` after a `read_file`); its child processes listed, then only `agy.exe` killed (`taskkill /PID <agy> /F`, no `/T`) | The only child was `conhost.exe`; 5 s later no child was alive. Version 1.6.0 starts no lasting child process of its own, so the companion's wait on `agy` covers the run |
| T82 | 1.6.2, 2026-12-22: `modelProvider: "gemini"` with a made-up key, with and without `AGY_ADC_AUTH=true`; ADC with no credentials | With the variable: the same end as ADC alone, a `result` with `ERROR` ("authentication failed or timed out") and no `init`, exit 1, stderr "authentication required". Without it: `init`, then `API_KEY_INVALID`. No file in the profile home (conversations, logs) held the key |
| Cancel | `taskkill /PID <agy> /T /F` during a run | `agy` and its one child stopped; no `agy` process left |

Documented but not checked live, and no ticket can close it; it stays under "To verify" until the
owner sees a review run while a newer `agy` build is on offer and quickstart step 2 still shows the
binary unchanged:

- That `AGY_CLI_DISABLE_AUTO_UPDATE=true`, which every `agy` child gets, keeps `agy`'s self-updater
  from running. The CLI troubleshooting docs name the variable and say the updater runs in the
  background and keeps its lock under `~/.gemini/antigravity-cli/updater/`; replacing the binary
  would write outside the plugin's job files (Principle IV). Copilot passes `--no-auto-update` the
  same way. A live proof needs a newer `agy` build to be on offer, which a release run cannot
  arrange, and a control run without the variable could replace the binary under test. So the
  effect stays under "To verify", and quickstart step 2 only records that the binary did not change
  and that no `updater` folder appeared in the plugin's homes. The "too old" text asks the user to
  check `agy --version` in their own terminal after updating, so it makes no claim about how
  `agy update` applies a build.

Not checked live, so the tickets check them:

- A real `agy` on macOS or Linux (Principle V), including whether `TMPDIR` keeps file tools out of
  `/tmp` and whether a process-group cancel stops `agy`'s child. The owner has only Windows. `agy`
  is a Go program, and Go's temp folder comes from `TMPDIR` on those systems, so the same result is
  expected, but it is not proven. CI covers macOS and Linux with the fake `agy`. Until a real run is
  recorded, a read or write in the real temp folder could finish before the guard stops the run. The
  README says the real CLI was tested on Windows only. Refusing macOS and Linux until then would
  break Principle V, so the plan lists this for the owner (plan, Complexity Tracking).
- A run whose working folder is a UNC path: a read-only task in a repo on a mapped network drive,
  and a review or gate run when the plugin data folder is UNC or on a mapped drive (a review runs
  in its own `work/` folder; its git context collection from a UNC repo, with git's
  ownership check on a network share, is not checked live either), where `git rev-parse --show-toplevel` gives the UNC path (a write task refuses
  it). The read profiles deny every write, and the guard compares real paths, so nothing is
  expected to change, but no run has tried it.
- `--model` with a real model name (the docs show that an unknown model exits 1).
- `agy login` on macOS and Linux with the plugin's `HOME`: whether the sign-in is in the system key
  store there too. If it is not, setup reports "not signed in" under the plugin's home; the plan
  lists it for the owner with the temp folder point.
- The "ready" answers of the ADC and API key routes (the owner has neither set up). Setup's checks
  for them are tested against the fake and the error texts in §5; #5 records a real run if the owner
  sets one up.
- An ACP run (§3, why it was not run).
