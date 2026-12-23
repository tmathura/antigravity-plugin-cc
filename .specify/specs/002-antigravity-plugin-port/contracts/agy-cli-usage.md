# Contract: how the plugin calls `agy`

Only `scripts/lib/antigravity.mjs` (the adapter) and `scripts/lib/print-mode.mjs` (the transport
helper) use this. The fake CLI in `tests/fake-agy-fixture.mjs` implements the same subset.
Everything here was seen on `agy` 1.6.0 and is in the docs, unless a row says otherwise
(research.md §4, §6, §7, §9).

## Version check

- Command: the resolved launcher with `--version`. Limit: 30 seconds. Every caller (setup, the
  companion, the gate) runs it the same way: after the review home is written (its fixed
  `settings.json` does not read the user's settings, so the version check runs even when the user's
  `settings.json` is not valid JSON; the sign-in check and the runs refuse that case), with the
  review profile's home and environment, in an empty run folder that is
  removed after, and after the customization check of that folder. The checks run through
  `runShortCommand` in print-mode.mjs, as copilot's (`prompt-mode.mjs`): at the time limit it stops
  the tree and settles as timed out, also when that stop fails. The folder is then removed; a
  folder that cannot be removed (a process still holds it) stays, and the check's detail names it.
- The output is read only after exit code 0. A start error `ENOENT` means that `agy` is not installed (on macOS
  and Linux a missing program shows only there), and gives the install text; a missing working folder, and an `agy` script on the `PATH` whose interpreter is missing, give `ENOENT` too and are not that case. Any other start error, the time limit or another exit code is
  a failed check ("Could not run `agy --version`", with the code and output), never "too old". The
  gate gives the setup note for every failed version check, as copilot; it blocks only on a
  customization refusal of the check's run folder.
- Pass: the first `x.y.z` on stdout is 1.6.0 or later. A version on stderr does not count: it can be another program's.
- Fail: "`agy` <found> is older than 1.6.0, the oldest version the plugin supports. Update it
  (`agy update`), check that `agy --version` in your own terminal shows 1.6.0 or later, then run
  `/antigravity:setup` again." No version in the output: "Could not read the `agy` version", with the output.

## Sign-in check

The route follows what `agy` will use (research §5). Limit: 60 seconds.

- `modelProvider: "gemini"` in the user's real `settings.json`: `GEMINI_API_KEY` must be set
  (otherwise not ready, naming the variable). Then one review-profile run with the prompt
  `Reply with OK`. Ready when the run passes by the rules of every run (below). Otherwise not ready,
  with the error text. On every route but ADC, `agy` starts without `AGY_ADC_AUTH`, because it would
  win over `modelProvider` (research.md T82).
- `agy login --status` runs the same way as the version check.
- `AGY_ADC_AUTH=true`: `agy login --status`. Exit 0 means ready. Exit 1 means not ready, with stderr.
- Otherwise: `agy login --status`. Exit 0 means ready. Exit 1 means not ready, naming `!agy login`.
- Any other end of `agy login --status` is a failed check, not an answer: not ready, with the exit code and stderr, and
  no sign-in steps.
- A user `settings.json` that cannot be read as JSON: not ready, with its path.

## One run

- Before anything is written, `state.mjs` refuses when the plugin data
  folder and the workspace (as real paths) are the same or one is inside the other, and when a state
  folder, run folder, `agy` home or any folder below them that the plugin writes into resolves (as a
  real path, through its nearest existing parent) outside the plugin data folder, for example through
  a junction, or is a link to another folder inside it; checked right before each write. The adapter also checks the state folder, the run folder and the homes of all three profiles before its first write. It also refuses a plugin data folder that is not fully qualified (data-model.md; on Windows
  `\x` and `/x` too), naming the variable. The refusal is printed and not
  stored.
- The adapter then finds `agy` and the sign-in route, and measures a prompt that is already complete (step 2). A refusal
  here comes before the run folder, so it leaves no run folder (the version check has written the review home).
- Then, for every review, gate run and task (foreground and background), the adapter, in this order:
  1. creates the run folder `<plugin data>/runs/<id>` (owner-only on macOS and Linux; on Windows it has the rights of its parent folder; a job already holds it as
     `runDir`), and adds to it `settings.json` and, for a
     review, `work/` with the context: inline, or patch files when the stdin line would be above
     128 KiB or the inline context would cut or skip a text file (untracked text is streamed into
     them, up to 16 MiB in all per run, a file past that named as skipped with its size; a failed
     write removes the partial files and fails the run, and for the gate blocks the stop with the
     reason);
  2. fills in the file paths and measures the serialized stdin line (when the line with the patch
     paths filled in is above 128 KiB, it writes the repository summary and the paths to `work/patches.txt` and names only that file; for the
     gate, the hook stages its repository summary as a file next to its patch files, and Claude's
     last message too when the line with it inline would pass 128 KiB, and the companion writes `patches.txt` after it copies them and appends one fixed block naming the
     files (or `patches.txt`) to the end of the prompt, with no placeholder to fill; the hook's patch-file decision is
     unchanged): a task prompt gets a last line that names the working folder (not a gate run), and above 128 KiB it refuses
     with the size and the limit, and so does any line still above it;
  3. runs the customization check on the real path and the given path of the working folder
     (research §4) and
     refuses with the path;
  4. writes the profile's agent file and home `settings.json` in `<plugin data>/agy-home/<profile>`
     (temp file and rename, only when the content differs);
  5. starts `agy` and saves its process id (`agyPid`) in the job file and in the job's `state.json`
     summary, both inside one locked state update (as copilot's `guardCopilotStart`, `5fef77a`):
     the update starts nothing when the job is gone or no longer `running`, and refuses when its
     session is closed, so a job cancelled before this step never starts `agy`; a failed save stops
     the `agy` just started, and an `init` that comes during that stop sends no prompt (research.md §7, Cancel).
  One cleanup path covers steps 1 to 5: a refusal or failure at any of them, and the end of the
  run, removes the run folder after `agy`'s process tree has exited (when the tree kill fails, the folder
  stays and the failure names it; call-site map, `close`). When the run folder itself is refused or cannot be made, nothing
  is removed, because the path can go through a link; at most an empty folder stays. A run folder that cannot be removed after the run stays, and the progress log names it, or
  stderr when there is none. `cancel` works as in
  copilot-plugin-cc: it stops the process tree of the saved `pid` and of `agyPid`, marks the job
  `cancelled`, and removes the run folder after the tree exits (research.md §7, Cancel).
- Command: the resolved launcher with
  `--input-format stream-json --output-format stream-json --settings <run folder>/settings.json
  --agent <profile agent>`, then `--print-timeout 780s` for a gate run only, then
  `--model <m>`, `--effort <e>` and `--conversation <id>` when set. No `-p` (research §7, T67).
- Environment: the parent environment (on the ADC route, a `GOOGLE_APPLICATION_CREDENTIALS` or
  `CLOUDSDK_CONFIG` that is not fully qualified (relative, and on Windows also `\x`, `/x` and `C:x`, the plugin data folder's rule; an empty value counts as unset) is refused, naming the variable, by
  `getAgyAuthStatus` once it has resolved the ADC route and before each `agy` run, never in the
  version check, which does not sign in; setup reports it as not ready and the review gate
  blocks on it, as on a sign-in failure; research §5), plus `GOOGLE_APPLICATION_CREDENTIALS` for the ADC
  route when
  research §5 says so, with the home variables (`USERPROFILE` and `HOME` on Windows,
  `HOME` elsewhere) set to the profile's `agy` home, and the temp variables (`TEMP` and `TMP` on
  Windows, `TMPDIR` elsewhere) set to the run's given working folder (research §4, T61), and
  `AGY_CLI_DISABLE_AUTO_UPDATE=true` (the variable in the CLI troubleshooting docs), also for the
  version and sign-in checks, so no run starts `agy`'s self-updater, which writes to its install
  folder; it replaces an inherited value, as copilot passes `--no-auto-update` on every launch.
- Working folder: the profile's (data-model.md, run profile). `agy` starts in the given working
  folder, as before, and on macOS and Linux `PWD` is set to that folder made absolute (an inherited
  `PWD` could name another path to the same folder, which Go's `os.Getwd` would use); the customization check walks up from both its real path and its given path
  (research §4), so a link or junction cannot hide a parent customization folder. (Outside a repo,
  a real path would turn a mapped Windows drive into a UNC path. For a repo the working folder is
  `git rev-parse --show-toplevel`, which gives that UNC path already: a write task refuses it, and a
  read-only task runs there; a review or gate run runs in its own `work/` folder, which is a UNC
  path too when the plugin data folder is UNC or on a mapped drive (data-model.md accepts that), which no run has tried; research §9 lists it.)
- Run settings file (every profile): `agentMode: "accept-edits"`, `toolPermission:
  "request-review"`, `allowNonWorkspaceAccess: false`, `disableSlashCommands: true`,
  `permissions.allow: []`, `permissions.ask: []`, and `permissions.deny`: `command(*)`,
  `read_url(*)`, `execute_url(*)`, `download_url(*)`, `mcp(*)`, `unsandboxed(*)`, plus
  `write_file(*)` for the review and read profiles. The write profile adds `write_file(<root>/<p>)`
  for each `<p>` of `.agents`, `.agent`, `_agents`, `_agent`, `.gemini/config.json`, `AGENTS.md`,
  `GEMINI.md` and `.git`,
  plus the real git folder and common folder when either is inside the repo root under another name
  (with `GIT_DIR`, `GIT_COMMON_DIR` or `GIT_WORK_TREE` set, the git folders that git finds with them, a relative path as git reads it from the folder of the caller, and the ones on the disk; `agy` itself starts without these variables, because a relative one would name another folder from its working folder)
  (T75; the stream guard gets the same list),
  where `<root>` is the real path of the run's working folder, and each rule is written a second time
  with the given path (`agy`'s workspace) when the two differ, which happens only for a folder outside a git repo reached through a link, a
  junction or a `subst` drive (for a repo the working folder is `git rev-parse --show-toplevel`,
  which resolves links, junctions and `subst` drives on every system; a mapped network drive
  refuses, below); on Windows without the drive letter and with
  forward slashes, as the docs say rules are matched (research §4, T70). A `--write` task refuses before `agy` starts, naming the path, when the real path or the given path of the working folder (the repo root, or the folder itself
  outside a git repo), or the real path of such a git folder (`agy` matches the rules on real paths), has `)`, `*` or a line break in it or is a UNC path (so a write task on a mapped network drive refuses): those would break or widen a deny rule, and T70 tested only a path with a drive letter. Plus `modelProvider: "gemini"` when the user's
  settings have it.
- Home settings file, the same for every profile: `toolPermission: "strict"`, `agentMode:
  "accept-edits"`, `allowNonWorkspaceAccess: false`, `disableSlashCommands: true`, empty allow and
  ask, and the six shared deny rules. It names no repo path and does not change between repos.
- Agent file fields: `name`, `description`, `tools`, `excludeDefaultComponents: true`,
  `mainAgent: true`, `subagent: false`, `commandExecutionPolicy: off`.
- Stdin: after the `init` check passes, one line
  `{"event":"user","message":{"role":"user","content":[{"type":"text","text":<prompt>}]}}` (the prompt without spaces and line breaks at its start and end, as upstream), then
  end of input. The whole line has at most 128 KiB; review context above that goes into files in
  `work/`.
- No shell, on every system.

## Events the adapter reads

Each stdout line is one JSON object whose `event` names a payload object of the same name, as
the live runs printed it: `{"event":"init","conversation_id":...,"init":{"cwd":...,"agent":...,
"tools":[...],"permission_mode":...}}`, `{"event":"step_update","step_update":{...}}` and
`{"event":"result","result":{...}}` (one redacted real line of each kind is in research.md §9). The fields below are read from that payload object, except
`conversation_id`: the `init` line carries it next to `event`, and the other two inside the payload. A line
whose payload object is missing or is not an object fails the run, before the prompt for `init`.

| `event` | Fields read | Use |
| --- | --- | --- |
| `init` | `permission_mode`, `agent`, `cwd` | Written to the job log as one line. Must be `request-review`, the profile agent, and the run's working folder (real paths from `fs.realpathSync.native`, compared exactly); then the customization check runs again. Otherwise the run is killed before the prompt is sent |
| `step_update` | `conversation_id`, `step_type`, `tool_name`, `state`, `tool_info.name`, `tool_info.parameters.Path`, `tool_info.error.message`, `subagent_info` | Conversation id; progress; a step with `subagent_info` (a subagent launch, documented) kills the process tree at once and fails the run, as no profile allows one; a tool step is any `step_update` with `step_type: "tool"`, a `tool_name` or a `tool_info`. The guard kills the run at any tool step, in any state, whose `tool_name` and `tool_info.name` differ (when both are present), whose tool name is empty or outside the profile, whose file path is inside the repo's git folder (`git rev-parse --git-dir` and `--git-common-dir`; Outside a git repository (no `.git` entry in the working folder or a parent, and `git rev-parse` says so) there is no git folder to add; any other `git rev-parse` failure refuses the run before `agy` starts, with git's error), or has a `.git` path segment below the working folder (no case on Windows and macOS), or a `write_file` or `edit_file` path that, as given or as a real path, has `.agents`, `.agent`, `_agents`, `_agent`, `.gemini` then `config.json`, `AGENTS.md` or `GEMINI.md` as path segments below the working folder (the path is made absolute against the working folder,
  `.` and `..` resolved (on macOS and Linux the real path is judged twice, because a `..` after a link can mean the parent of the link's target: both must be inside), and the working folder's prefix, compared as the case rule says, taken
  off in its given form for the as-given path (or in its real form when the as-given path starts
  with that instead; when it starts with neither, as with a short name or another link, the
  as-given check is skipped and the path is judged on its real path only) and in its real form for the real path, so short
  names and links are judged on the real path; only the part of the path below the working folder is checked: a folder above it with such a name is not part of the run, as the customization check stops at the repo root) (no case on Windows and macOS; the failure message names the path, which may have been written), or whose file path is missing or, as a real path, outside the profile's folder (relative paths against the working folder; a new file through its nearest existing parent; a link to a missing target counts as outside; real paths from `fs.realpathSync.native`, compared exactly). On any tool step, whatever its state, an error message with `permission check failed` or `deny rule` fails the run; other tool errors do not. `tool_info.parameters` and `tool_info.error` are documented; `state: "ERROR"`, the `Path` key name and the error texts are not. File steps need `Path` to go on (research §4) |
| `result` | `status`, `response`, `error`, `conversation_id`, `denied_actions` | End of the run. `error` (documented) is shown on failure, so setup and jobs give the reason even when stderr is empty. `denied_actions` is not documented and only fails a run |

Before any child output is shown, logged or stored, the value of `GEMINI_API_KEY` (when set), and a part of it (four
characters or more) at the end of an error text, a stderr text, an answer or a quoted line, is
replaced with `[GEMINI_API_KEY]` (when the key is set, the git calls run without `--binary`, so no encoded binary patch is sent), and so is the review context before it goes into the prompt or
the patch files, a task prompt, focus text and the gate's `--context-dir` files: every text the
plugin stores or sends. Other secrets are not looked for (spec.md, "Accepted limits"). Every other
field is ignored. An event type other than `init`, `step_update` and `result` (the three the
headless docs name) ends the run with an error that quotes it, so a later CLI cannot report a tool
under a new event the guard never reads (a gate run then blocks). A JSON line that is not an object
with an `event` ends the run with an error.

## Failures

| What happens | Result |
| --- | --- |
| The launcher is not found | "`agy` is not installed. Install it from <install page>, then run `/antigravity:setup`." (one text, everywhere) |
| The version is below 1.6.0 | The version check message above |
| `ANTIGRAVITY_COMPANION_PLUGIN_DATA` or `CLAUDE_PLUGIN_DATA` is not fully qualified (on Windows `\x` and `/x` too) | Refused before any write, naming the variable |
| The plugin data folder and the workspace overlap | Refused at the companion's start, with both paths; no state is written |
| A `--write` task whose working folder (repo root, or the folder outside a repo) has `)`, `*`, a line break or the value of `GEMINI_API_KEY` in its real or given path, or whose in-repo git folder has one in its real path, or any of these is a UNC path | Refused before `agy` starts, with the path |
| A `step_update` has `subagent_info` | The process tree is killed at once; the run fails, naming the subagent launch |
| The stdin line of a task is above 128 KiB | Refused before `agy` starts in print mode (the version check runs before): "The task prompt is <n> KiB; the limit is 128 KiB" |
| The working folder or a parent up to the repository root (`.git` or `.jj`) holds an entry named `.agents`, `.agent`, `_agents` or `_agent` (a folder, a file, a link or a junction, also a broken one), `.gemini/config.json`, or a `.gemini` that is a link, a junction or unreadable | Refused before `agy` starts, with the path. `AGENTS.md` and `GEMINI.md` are not checked (spec.md, "Accepted limits") |
| `init` shows another `permission_mode`, agent or working folder, or a customization appeared | Killed before the prompt; the run fails with the value seen |
| A `tool` step outside the profile, or a file path outside its folder | Killed at once; the run fails with the tool name and path |
| A file tool step without `Path` | Killed; "`agy` changed its stream output: a file tool step has no `Path`. The plugin was tested with `agy` 1.6.2" |
| A stdout line that is not blank is not JSON, or not an object with `event` | The run fails with an error that quotes the line, without the API key or a part of it (four characters or more) at its end |
| A gate run passes 800 s (it passes `--print-timeout 780s`) | The process tree is killed; the gate blocks with "timed out" |
| No `init` within 60 s, and no failed `result` before that (its row is below) | The process tree is killed; "`agy` did not start within 60 s", also in the API key sign-in run, whose own limit is 60 s too |
| A `result` event with `SUCCESS` before `init` passed, or an `init` after a `result` | The process tree is killed; the run fails |
| A `result` event with another status and no `init` (a `status` that is missing or no text is out of order, as in the row above; `agy` could not sign in, T82) | The run fails with that status, the error, stderr and the setup note, also when `agy` exits only after the 60 s limit for `init` or for the API key check. When its stop fails, the error has both. When a child of `agy` keeps the output open after it, this error still comes first. From that `result` on, only the 5 s wait after a `result` counts, so a run can end up to 5 s (and the time of the stop) after its limit |
| A `step_update` before `init` passed, a second `init`, or a second `result` | The process tree is killed; the run fails (a review gate run blocks) |
| Git is not installed | A task refuses before `agy` starts, with "git is not installed. Install Git and retry.", also outside a repo. Setup does not need git |
| Stdout or stderr of `agy` gives a read error, also in the version and `login --status` checks | The process tree is killed; the run or the check fails with the read error, also when the stop ends after a time limit |
| The process exits before a `result` event | The run fails with the exit code and the cleaned stderr |
| `result.status` is not `SUCCESS`, or `result.error` has a text next to a `SUCCESS` | The job is `failed`, with the error and stderr |
| `SUCCESS`, but the prompt could not be written in full to stdin | The job is `failed` |
| `SUCCESS`, then a non-zero exit that the plugin did not cause, also when the 5 s kill finds that `agy` had already ended | The job is `failed`, with the exit code |
| The stderr notice with `auto-denied`, any tool step, whatever its state, with an error that contains `permission check failed` or `deny rule`, or `denied_actions` | The job is `failed`, with the refused action |
| The review gate passes its time limit | The process tree is killed; the run fails with "timed out after <n> s". The version and `login --status` checks at their limit settle as the version check above says; the API key sign-in run is a run, and fails at its 60 s limit as this row says, unless a failed `result` came first with no `init` (its row above) |
| The process exits, and a child of it still runs with no output open | On macOS and Linux the plugin sends `SIGKILL` to what is left of the process group before the run ends and the run folder is removed. It does not wait for the exit, because a program does nothing more after that signal. A refused signal is not an error: it needs a child of another user, no profile can start a program, and macOS gives the same error for a group of ended processes. Windows cannot find that child, so it can still run; the run follows its `result`, and the run folder is removed as usual |
| The process exits, also before `init`, but a child of it keeps its output open | The exit ends the 60 s start limit. 5 seconds after the exit the plugin closes the pipes; on macOS and Linux it first stops what is left of the process group. It never signals the pid of an ended `agy`, which another program can have by then. The run fails, also after a `SUCCESS`, because a refusal notice can be missing. On Windows `taskkill` cannot find the child of an ended `agy`, so the child can still run; the run folder stays, the error says so and names the folder, and the job keeps no `agyPid` |
| The process does not exit within 5 seconds after `result` | The process tree is killed; the status follows `result`. This 5 s kill is the only one that keeps a `result`'s status: a kill at a time limit fails the run, also after a `SUCCESS` |
| A kill that a run itself makes (a guard stop, the 60 s `init` limit, the gate's time limit, the API key sign-in run's 60 s limit, the 5 s kill) fails, or `agy` still runs 5 s after it | The run fails at once with "`agy` could not be stopped", the surviving id and the run folder's path; the folder stays (call-site map, `close`). When only children of an ended `agy` are left, the message names them and the job keeps no `agyPid` |
| Cancel | The process tree is killed; the job is `cancelled`. When that kill fails, the job stays `cancelled` and names the surviving id, as copilot |
