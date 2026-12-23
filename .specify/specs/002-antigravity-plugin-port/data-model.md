# Data model: Antigravity plugin port

The records keep upstream's shape (`scripts/lib/state.mjs`, `scripts/lib/tracked-jobs.mjs`), as
copilot-plugin-cc ported them at `5fef77a`, so that upstream changes port cleanly. Only the meaning
of some fields changes, as noted.

## Workspace state (`state.json`)

One file per workspace, at `<state root>/<slug>-<hash>/state.json`.

- `<state root>` is `<plugin data>/state`. `<plugin data>` is `$ANTIGRAVITY_COMPANION_PLUGIN_DATA`,
  which the `SessionStart` hook exports for Claude's Bash tool, or else `$CLAUDE_PLUGIN_DATA`, or
  else `~/.antigravity-companion`. Every hook (`SessionStart`, Stop and `SessionEnd`) first replaces an inherited
  `ANTIGRAVITY_COMPANION_PLUGIN_DATA` with `CLAUDE_PLUGIN_DATA`, or drop it when that is unset
  (copilot `useHookPluginData`), and `SessionStart` then exports the folder that results
  (`CLAUDE_PLUGIN_DATA` as it is, or the fallback) as `ANTIGRAVITY_COMPANION_PLUGIN_DATA`, so the
  commands and the hooks use the same folder. None of these defaults is in the shared temp folder; a folder the
  user sets through either variable is used as it is, but a path that is not fully qualified refuses
  (`state.mjs`, naming the variable), because each process would resolve it against its own
  folder. On Windows that includes `\plugin-data` and `/plugin-data`, which depend on the current
  drive: only a drive path (`C:\...`) or a UNC path is accepted. The state folders and job
  files are owner-only (copilot PR #150), and so are `runs/`, each run folder, the gate's
  `context` staging folder and `agy-home/` with each profile home: on macOS and Linux the plugin
  creates them with mode `0700` and sets `0700` again when they already exist, before it writes
  context or starts `agy`. On Windows the plugin sets no ACL: the folders get the ACL of their
  parent, which is the user's profile folder for the defaults, as with copilot's state folders. The
  plugin also refuses, before it writes anything, when the plugin data folder and the workspace
  overlap, and when a folder below the plugin data folder is a link (2026-12-21, ticket #4;
  research.md §4). It makes no other check of the folder's place (spec.md, "Accepted limits").
- `<slug>` is the folder name of the workspace's real path with unsafe characters
  replaced, cut to 200 characters.
- `<hash>` is the first 16 hex characters of the SHA-256 of the real workspace path.

| Field | Type | Notes |
| --- | --- | --- |
| `version` | number | `1` |
| `config.stopReviewGate` | boolean | Default `false`. Set by `setup --enable-review-gate` or `--disable-review-gate` |
| `jobs` | Job summary[] | Newest first. All queued and running jobs, jobs that still name a pid because a stop did not finish, plus at most 50 finished jobs |
| `closedSessions` | `{ id, closedAt }[]` | As copilot: Claude sessions that `SessionEnd` closed; kept 30 days |
| `removedJobs` | string[] | Ids of removed jobs whose job file, log or run folder can still be there. Each update tries to delete them again (ticket #16) |

Every update holds the lock file `state.json.lock` (created with its owner written, copilot PR #37;
a dead reclaim lock is passed, PR #145) and replaces `state.json` through a temp file and a rename.

## Job

A summary lives in `state.json`. The full record lives in `jobs/<id>.json`, and the log in
`jobs/<id>.log`.

| Field | Type | Notes |
| --- | --- | --- |
| `id` | string | `<prefix>-<base36 time>-<random>`; prefix `review` or `task` |
| `kind` | string | `review`, `adversarial-review` or `task` |
| `kindLabel` | string | `review`, `adversarial-review` or `rescue` |
| `jobClass` | string | `review` or `task` |
| `title`, `summary` | string | "Antigravity Review", "Antigravity Task", "Antigravity Stop Gate Review", and so on |
| `workspaceRoot` | string | Git top level, or the cwd outside git |
| `sessionId` | string | Claude session id from `ANTIGRAVITY_COMPANION_SESSION_ID`, when set |
| `stopGateRunId` | string | Only on a review gate job (as copilot) |
| `status` | string | See the state flow below |
| `phase` | string | `queued`, `starting`, `reviewing`, `investigating`, `editing`, `finalizing`, `done`, `failed`, `cancelled` |
| `threadId` | string or null | **`agy` conversation id**, from the first event that carries `conversation_id` (upstream: Codex thread id) |
| `turnId` | string or null | Always `null`: print mode has one turn per run (upstream: Codex turn id) |
| `pid` | number or null | The process to kill on cancel: the worker for background jobs, the companion for foreground jobs (as copilot). Kept on a finished job only when a stop did not finish (a pending stop) |
| `agyPid` | number or null | The `agy` child's process id while a run is active, saved in the job file and the `state.json` summary in the same locked update that starts `agy`; cancel stops its tree too (as copilot's `copilotPid`). Kept on a finished job only when `agy` could not be stopped and still runs itself (not when only its children are left) |
| `write` | boolean | `true` only for `task --write` |
| `runDir` | string or null | The run folder `<plugin data>/runs/<id>` while a run is active, so `cancel` and `SessionEnd` remove it after the process tree exits; `pruneJobs` also removes it with the job. Kept on a finished job only while it has a pending stop (`pid` or `agyPid` still set after a stop that did not finish) |
| `logFile` | string | Path of `jobs/<id>.log` |
| `request` | object | Background tasks only: the stored task request for `task-worker` |
| `createdAt`, `startedAt`, `updatedAt`, `completedAt`, `cancelledAt` | ISO string | |
| `errorMessage` | string | On failure or cancel, and on a job whose result could not be saved (research.md §7). A refused tool names the tool |
| `result` | object | Full record only: the command payload (see below) |
| `rendered` | string | Full record only: the text the command printed |

The overlap check of the plugin data folder and the workspace runs before any state exists, so it
never makes a job.

State flow:

```mermaid
stateDiagram-v2
  [*] --> queued: task --background
  [*] --> running: foreground review or task
  queued --> running: task-worker starts
  running --> completed: result SUCCESS, no refusal
  running --> failed: non-zero exit, no result event, broken JSON, wrong, early or repeated init, a second result, a failed tree kill, tool or path outside profile, refused tool, gate timeout
  [*] --> failed: customization check or other refusal before start
  queued --> cancelled: cancel
  running --> cancelled: cancel (process tree killed)
```

## Payloads in `result`

- **Native review** (`review`): `review`, `target` (`mode`, `label`, `explicit`, for both reviews), `threadId`, `sourceThreadId` (same as
  `threadId`), and `antigravity` with `status`, `stderr` and `stdout` (the review text).
- **Adversarial review**: as upstream, with `antigravity` in place of `codex`, plus `result` (parsed
  JSON that matches `schemas/review-output.schema.json`), `rawOutput` and `parseError`.
- **Task**: `status`, `threadId`, `rawOutput`, `touchedFiles` (paths of `write_file` and
  `edit_file` steps) and `reasoningSummary` (always empty: `agy` streams no reasoning).

## Run profile

Not stored in the state. The adapter builds it for each run from the job kind and its `write`
value, and writes its files at the start of the run:

| Profile | Used by | Agent file (in its own `agy` home) | Working folder | Tools and paths the guard accepts |
| --- | --- | --- | --- | --- |
| `review` | `review`, `adversarial-review`, the review gate (a `task` with `ANTIGRAVITY_COMPANION_STOP_GATE_RUN_ID` set), the API key check | `antigravity-review.md`, `tools: [read_file]` | `<plugin data>/runs/<id>/work`, with only the context files the plugin writes | `read_file` inside the working folder |
| `read` | `task` without `--write` | `antigravity-read.md`, `tools: [read_file]` | workspace root | `read_file` inside the workspace |
| `write` | `task --write` | `antigravity-write.md`, `tools: [read_file, write_file, edit_file]` | workspace root | the three tools inside the workspace |

The settings of each profile are in research.md §4 and contracts/agy-cli-usage.md. The run folder
`<plugin data>/runs/<id>` holds the settings file and, for a review, the working folder `work/` (with the patch files and,
for a change to very many files, the list file `patches.txt`). It
is removed when the run ends, except after a stop that failed, on Windows when a child of `agy` kept the output open, or
when the system refuses the removal (contracts/agy-cli-usage.md), and `pruneJobs` removes one left by a crashed run with its job.

## Plugin `agy` home

`<plugin data>/agy-home/<profile>`, one per profile. `agy` keeps its settings, conversations and
logs there. Before every run the adapter writes the profile's
`.gemini/config/agents/antigravity-<profile>.md` and `.gemini/antigravity-cli/settings.json` (the
same fixed settings for every profile, with `toolPermission: "strict"` and no repo path,
research.md §4), each through a temp file and a
rename, and only when the content differs. Conversations stay there, so a task can be continued with
`--conversation` in the same mode. The plugin never stores a credential there.
