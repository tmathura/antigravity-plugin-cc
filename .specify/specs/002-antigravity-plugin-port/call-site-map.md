# Call-site map: Codex to `agy` (print mode)

Every place in upstream codex-plugin-cc v1.0.6 (commit `db52e28f4d9ded852ab3942cea316258ae4ef346`)
that calls Codex or depends on Codex, with its `agy` match. The transport is print mode with stream
JSON, as chosen in [research.md](research.md) §7. Section numbers like "§4" point to research.md.

"Rename only" means the code stays the same apart from the naming rules below. Every row with a
real change, and every "dropped" row, needs a line in the README section "Differences from the
Codex plugin".

"As copilot" means: take the copilot-plugin-cc file at `5fef77a`, which already holds the sister
repo's fixes for that place (locked state updates, process groups, the background start order, hook
time budgets, closed sessions, no shell), and rename it. Its PR lists the copilot files (Principle
II). The copilot spec (`005-copilot-plugin-port/call-site-map.md`) gives the reason for each of
those fixes.

Naming rules:

- `codex` becomes `antigravity` in file, command, agent, skill, hook and variable names, and
  `Codex` becomes `Antigravity` in text. The CLI is `agy` in text and in commands.
- Environment variables: `CODEX_COMPANION_*` becomes `ANTIGRAVITY_COMPANION_*`.
- The transport helper is `print-mode.mjs`, after the `agy` docs name for `-p` ("print mode").
- The fake CLI is `tests/fake-agy-fixture.mjs`, because it fakes the `agy` program, as upstream's
  fake fakes `codex`.

Paths are relative to `plugins/codex/` upstream and `plugins/antigravity/` here, unless they start
at the repo root.

## Process start and protocol client

| Upstream place | What it does with Codex | `agy` match | Ticket |
| --- | --- | --- | --- |
| `scripts/lib/app-server.mjs` → `SpawnedCodexAppServerClient.initialize` | `spawn("codex", ["app-server"])`, with a shell on Windows; JSON-RPC handshake | `scripts/lib/print-mode.mjs`: spawn the resolved launcher with the arguments and environment the adapter built, `shell: false`, `windowsHide: true`, its own process group on macOS and Linux. No handshake. It calls the adapter's `onInit` check with the `init` event, and writes the stdin message only when the check passes (§4, stream guard) | 5 |
| `AppServerClientBase.request`, `notify`, `pending`, `nextId` | JSON-RPC requests and responses | None. Print mode has one input message and one output stream | 5 |
| `AppServerClientBase.handleLine`, `handleChunk` | Parses one JSON message per line; a bad line ends the client | Same: one JSON event per line, split at LF only (copilot PR #144), passed to the adapter's event handler. A bad line ends the run with an error that quotes it | 5 |
| `AppServerClientBase.handleServerRequest` | Refuses every server request | None. A tool that needs approval is refused by `agy` itself in print mode | 5 |
| `AppServerClientBase.handleExit`, `exitPromise` | Ends pending requests when the process exits | Resolves the run with the exit code, signal and stderr on the process's `close` event, after stdout and stderr have ended, so a refusal notice still buffered is read before the result is decided. On macOS and Linux, at that event the client first stops what is left of the process group (2026-12-22). When a child of `agy` keeps the output open, `close` never comes: 5 seconds after the process exits, the plugin closes the pipes and fails the run, because the output can be incomplete. On macOS and Linux it first stops what is left of the process group. It never signals the pid of an `agy` that has exited, because another program can have it by then (the same for `runShortCommand`). On Windows that child cannot be found once `agy` has ended, so it can still run; the folder of a run stays, and the error says so and names the folder (2026-12-22). The folder of a version or sign-in check is empty and has no job, so it is removed when Windows allows it, and named only when it stays | 5 |
| `runShortCommand` (copilot `prompt-mode.mjs`) | None (the app server checks run in the client) | Ported to print-mode.mjs for the version and `login --status` checks, as copilot: async, a time limit, the tree stop, and on the limit it settles as timed out and releases the child's pipes, also when the stop fails; when a child of the command keeps the output open after the command has ended, it waits up to that limit, not 5 seconds as a run does; it also stops on `SIGTERM` and `SIGINT` and refuses to start while the companion stops (copilot `trackClient`). The API key sign-in run is a full run, not a short command (its limit is in the run client) | 5 |
| `SpawnedCodexAppServerClient.close` | Ends stdin, then kills the process tree on Windows | `close` kills the process tree if `agy` still runs: a guard stop, a cancel, the run timer, or 5 seconds after `result` (as copilot). As copilot's `prompt-mode.mjs` (`5fef77a`): stdin has an error handler, so a child that closes stdin early cannot crash the companion; when the tree kill fails, the run settles at once as failed with "`agy` could not be stopped" and the surviving id, and the pipes are destroyed and the child is released (`unref`), because `close` may never come and the companion must still exit; the run folder stays, because no one waits for that process: the failure message names its path with the id. When the failed stop says that `agy` itself has ended and only its children are left (`orphans`, `process.mjs`), the message names the children and the job keeps no `agyPid`, because a new stop cannot reach them and the id can go to another program (2026-12-22). The same holds when `agy` ended while a stop failed for another reason. Otherwise, for a job, `agyPid` and `runDir` stay on the job, which then has a pending stop (copilot's `hasPendingStop`: a `cancelled` or `failed` job that still has `pid` or `agyPid`), so `pruneJobs` keeps it and `SessionEnd` leaves it alone, as copilot; only a later `cancel` that stops the tree clears the pids and `runDir` and removes the folder. A kill made by a cancel leaves the job `cancelled` and names the surviving id, as copilot | 5 |
| `BrokerCodexAppServerClient`, `CodexAppServerClient.connect` | Broker connection, or a direct client | Dropped. One direct process per run | 5 |
| `BROKER_ENDPOINT_ENV`, `BROKER_BUSY_RPC_CODE`, `DEFAULT_CLIENT_INFO`, `DEFAULT_CAPABILITIES` | Broker and handshake constants | Dropped | 5 |
| `scripts/app-server-broker.mjs` | Long-lived broker that shares one `codex app-server` | Dropped. Each run starts its own `agy`, and the CLI docs describe no server that runs can share (research §7) | 5 |
| `scripts/lib/broker-endpoint.mjs` | Builds and parses broker endpoints | Dropped | 5 |
| `scripts/lib/broker-lifecycle.mjs` | Starts, finds and tears down the broker | Dropped | 5 |
| `scripts/lib/app-server-protocol.d.ts` | Types from `codex app-server generate-ts` | `scripts/lib/print-mode-protocol.d.ts`: hand-written types for the `init`, `step_update` and `result` events (§4, §7) and the stdin message | 5 |
| root `tsconfig.app-server.json` | Type-checks the protocol client and adapter | `tsconfig.print-mode.json`, same settings, with the renamed files | 5 |

## Adapter: `scripts/lib/codex.mjs` → `scripts/lib/antigravity.mjs`

| Upstream place | What it does with Codex | `agy` match | Ticket |
| --- | --- | --- | --- |
| (none upstream) | Codex is found on the PATH by the shell | `resolveLauncher("agy")` from `process.mjs` (as copilot). `agy` is a native program, so no `.cmd` shim is expected | 5 |
| (none upstream) | Codex gets `sandbox` and `approvalPolicy` per thread | `buildAgyArgs`, `buildAgyEnv` (no credential path check here, so the version check never refuses on it; `getAgyAuthStatus` and each run entry refuse, on the ADC route, a `GOOGLE_APPLICATION_CREDENTIALS` or `CLOUDSDK_CONFIG` that is not fully qualified (an empty value counts as unset), naming the variable; `AGY_CLI_DISABLE_AUTO_UPDATE=true` on every `agy` child, as copilot's `--no-auto-update`; on macOS and Linux `PWD` set to the given working folder), `writeRunProfile`: the review, read-only task and write task profiles (§4): the `--settings` file, each profile's `agy` home with its agent file and `strict` settings file (temp file and rename, only when changed), `--agent`, the home variables (`USERPROFILE` and `HOME` on Windows, `HOME` elsewhere), the temp variables (`TEMP` and `TMP`, or `TMPDIR`) set to the working folder, and the run folder. The 128 KiB stdin limit. Only this module builds `agy` arguments and settings | 5 |
| (none upstream) | Codex reads no repo files of its own | `findAgyCustomizations(cwd)`: the customization check before every run and again at `init` (§4). It looks for any entry named `.agents`, `.agent`, `_agents` or `_agent` (a folder, a file, a link or a junction, never followed), `.gemini/config.json` and a `.gemini` that is a link, in the working folder and its parents up to the repository root (`.git` or `.jj`), or only the working folder outside a repo. A hit refuses the run and names the path. `AGENTS.md` and `GEMINI.md` are not checked, as copilot does not check its instruction files | 5 |
| (none upstream) | No output check | `checkInit` (permission mode, agent, real working folder) and `checkStep` (on every tool step in any state: tool name, file path with missing, relative and new paths and links to missing targets, and the permission error texts): the stream guard (§4). `checkResult`: passes a run only with `SUCCESS` and no `error` text, exit 0 or the plugin's own 5 s kill after `result` (a time-limit kill fails), a prompt written in full, no output that a child of `agy` kept open, and no stderr `auto-denied` notice, no error with `permission check failed` or `deny rule`, and no `denied_actions` | 5 |
| `getCodexAvailability` | Runs `codex --version` and `codex app-server --help` | `getAgyAvailability`: runs `agy --version` with the review home written, in an empty checked run folder, for every caller, and refuses versions below 1.6.0 with the update command (§6) | 5 |
| `getCodexAuthStatus`, `getCodexAuthStatusFromClient` | `account/read` and `config/read` over the app server | `getAgyAuthStatus`: the route follows the user's `modelProvider` and `AGY_ADC_AUTH`. API key route: the key must be set, then one tiny review-profile run must give `SUCCESS`. Google account and ADC: `agy login --status` with the plugin's home (§5) | 5 |
| `buildAppServerAuthStatus`, `buildAuthStatus` | Builds the auth report from the Codex account | Builds it from the check. Sources: Google account, ADC (`AGY_ADC_AUTH`), or API key (`GEMINI_API_KEY` with `modelProvider: "gemini"`). Names only, never values. `requiresOpenaiAuth` becomes `requiresGoogleAuth` | 5 |
| `resolveProviderConfig`, `normalizeProviderId`, `formatProviderLabel`, `BUILTIN_PROVIDER_LABELS` | Reads the Codex model provider from config | Reads only `modelProvider` from the user's real `~/.gemini/antigravity-cli/settings.json` (§4). Labels: `google` (the default) and `gemini` (API key) | 5 |
| `getSessionRuntimeStatus` | Reports "shared session" when a broker exists | Always reports "direct startup". The function stays, because setup and status show it | 4 |
| `withAppServer`, `withDirectAppServer` | Connects, with a retry without the broker | `withPrintMode`: one process for the run, closed at the end. No retry | 5 |
| `buildThreadParams`, `startThread` | `thread/start` with `cwd`, `model`, `approvalPolicy`, `sandbox`, `serviceName`, `ephemeral`; then `thread/name/set` | The profile, `--model`, and the working folder (§4). `agy` has no session name and no `ephemeral` | 5 |
| `buildResumeParams`, `resumeThread` | `thread/resume` | `--conversation <id>`, with the profile of the new run, in the same mode (§7) | 7 |
| `buildTurnInput` | `[{ type: "text", text, text_elements: [] }]` | The stdin message `{"event":"user","message":{"role":"user","content":[{"type":"text","text":...}]}}` (§7) | 5 |
| `captureTurn` | Starts a turn, buffers notifications, waits for `turn/completed` | Same name. Feeds every event to the state until the process's `close` event, so also the events still buffered at its exit (also after the first `result`); the transport kills the run on a second `result` | 5 |
| `createTurnCaptureState`, `completeTurn`, `scheduleInferredCompletion`, `belongsToTurn` | Tracks turn ids, subagent threads and inferred completion | Same state, smaller. The `result` event marks the end, so no inference and no thread routing | 5 |
| `applyTurnNotification` | Handles `thread/started`, `turn/started`, `item/started`, `item/completed`, `error`, `turn/completed` | Handles `init`, `step_update` (`step_type` `agent_response`, `tool`, `error_message`) and `result` | 5 |
| `recordItem`: `agentMessage` | Final answer text | `response` of the `result` event | 5 |
| `recordItem`: `reasoning` | Reasoning summary sections | None. `agy` streams no reasoning text | 5 |
| `recordItem`: `fileChange`, `collectTouchedFiles` | Edited file paths | `tool_info.parameters.Path` of `write_file` and `edit_file` steps. `checkStep` checks the path first; the collected list is for display only | 5 |
| `recordItem`: `commandExecution` | Commands run | None. Every profile denies commands | 5 |
| `recordItem`: `exitedReviewMode` | Native review text | None. The review text is the `response` | 6 |
| `describeStartedItem`, `describeCompletedItem` | Progress text per item type | Per tool name: `read_file` gives "investigating"; `write_file` and `edit_file` give "editing" | 5 |
| `collabAgentToolCall`, subagent thread labels | Codex subagents | Not tracked. The agents set `subagent: false` and list no subagent tool; the stream guard kills the tree at once and fails the run on any `subagent_info` | 5 |
| `runAppServerReview` | Read-only thread, then `review/start` with a target (native reviewer) | `runPrintModeReview`: a review-profile run whose prompt is `prompts/review.md` with the review context inline up to 128 KiB, or in patch files in the review folder above that (§7). `agy` has no native reviewer, and slash commands are off | 6 |
| `runAppServerTurn` | `thread/start` or `thread/resume`, then `turn/start` with `model`, `effort`, `outputSchema` | `runPrintModeTurn`: a run with its profile, `--model`, `--effort`, `--conversation`; `outputSchema` goes into the prompt text (§7). For a job, `agy` starts inside the locked start guard (as copilot's `guardCopilotStart`: the job still `running`, its session open, `agyPid` saved in the job file and the `state.json` summary, the `agy` stopped when the save fails) | 5 |
| `interruptAppServerTurn` | `turn/interrupt` through the broker, from the cancel process | `interruptPrintModeTurn`: returns `attempted: false`; print mode has no interrupt. Cancel kills the process tree, as upstream does next | 7 |
| `findLatestTaskThread` | `thread/list` with the `Codex Companion Task` name prefix | The conversation id of the newest task job in the plugin state for this workspace with the same `write` value, or `null`. Never a review gate job (as copilot) | 7, 8 |
| `buildTaskThreadName`, `buildPersistentTaskThreadName`, `TASK_THREAD_PREFIX` | Thread name for later lookup | Kept for the job title only. `agy` takes no name (copilot PR #152 not needed) | 7 |
| `buildResultStatus` | `turn.status === "completed"` gives exit 0 | `checkResult` decides: `status: "SUCCESS"` with no refusal and none of the other failures of `checkResult` gives 0. Only the plugin's kill in the 5 s after `result` keeps it; a kill at a time limit fails the run. Without a `result` event, the run fails | 5 |
| `cleanCodexStderr` | Drops a Codex PATH warning | `cleanAgyStderr`: drops empty lines and applies the redaction of §7 (the `GEMINI_API_KEY` value). The soft-deny notice is kept and shown | 5 |
| `parseStructuredOutput` | `JSON.parse` of the final message; Codex enforced the schema | JSON from the answer text: plain, in one code fence, or with text around it (copilot PRs #42, #102). `validateReviewOutput` checks the schema locally | 6 |
| `readOutputSchema` | Reads the schema file | Rename only | 6 |
| `DEFAULT_CONTINUE_PROMPT` | Prompt for `--resume-last` with no text | Rename only | 7 |
| `SERVICE_NAME` | `claude_code_codex_plugin` | Dropped | 5 |
| `extractThreadId`, `extractTurnId`, `labelForThread`, `registerThread`, `clearCompletionTimer` | Read ids from app-server messages; route subagent threads; inferred completion timer | `conversation_id` from each event; no threads, no timer. Dropped | 5 |
| `normalizeReasoningText`, `extractReasoningSections`, `mergeReasoningSections` | Reasoning summaries | Dropped: no reasoning events | 5 |
| `looksLikeVerificationCommand` | Labels a command as "verifying" | Dropped: commands are denied | 5 |
| `shorten`, `emitProgress`, `emitLogEvent` | Progress and log helpers, no Codex call | Rename only | 5 |
| `importExternalAgentSession`, `requestExternalAgentSessionImport`, `externalAgentSessionMigration`, `importedThreadIdForSource`, `sourceContentSha256`, `resolveCodexHome`, `EXTERNAL_AGENT_IMPORT_*` | Claude session transfer | Dropped with `transfer` (§7) | 5 |

## Companion: `scripts/codex-companion.mjs` → `scripts/antigravity-companion.mjs`

| Upstream place | What it does with Codex | `agy` match | Ticket |
| --- | --- | --- | --- |
| `printUsage` | Lists subcommands, including `transfer` and `--model <model\|spark>` | Each ticket lists the subcommands that exist (2026-12-22); at the end the same list without `transfer` and `spark`; `--effort <low\|medium\|high\|xhigh>` | 5 to 7 |
| `MODEL_ALIASES` (`spark`) | Maps `spark` to `gpt-5.3-codex-spark` | Empty map, so an alias can be added later | 7 |
| `VALID_REASONING_EFFORTS`, `normalizeReasoningEffort` | `none` to `xhigh` | `low`, `medium`, `high`, `xhigh` pass through; `none`, `minimal` and other values give an error that lists the four (§7) | 7 |
| `buildSetupReport` | Checks node, npm, Codex, auth; next steps `npm install -g @openai/codex`, `!codex login` | Checks node (looked up from the folder of the caller, not from `--cwd` as upstream), the `agy` version, auth, and the customization check of the plugin's run folder. Next steps: the install page of the docs (no npm package), `!agy login`, or the variable names for ADC and the API key | 5 |
| `handleSetup` | Review gate on or off | Renamed. A plugin data folder that is refused is an error with exit 1, and the switch is not saved (contracts/companion-cli.md) | 5 |
| `ensureCodexAvailable` | Install hint for `@openai/codex` | `ensureAgyAvailable`: the one "`agy` is not installed" text with the install page, or the version floor message | 5 |
| `buildNativeReviewTarget`, `validateNativeReviewRequest` | Maps the target to `uncommittedChanges` or `baseBranch` | `validateNativeReviewRequest` keeps its check for focus text; its check of the target mode is dropped, because `resolveReviewTarget` gives only the two modes. `buildNativeReviewTarget` is dropped; the companion collects the context with `collectReviewContext` | 6 |
| `executeReviewRun` (native branch) | `runAppServerReview` | `runPrintModeReview` | 6 |
| `executeReviewRun` (adversarial branch) | `runAppServerTurn` with `sandbox: "read-only"` and `outputSchema` | `runPrintModeReview` too, with its own prompt; the schema goes into the prompt. A verdict without valid JSON (copilot PR #42). Both branches stop on an empty scope before `agy` starts | 6 |
| `buildAdversarialReviewPrompt` | Fills the template | Also fills `{{OUTPUT_SCHEMA}}` | 6 |
| `executeTaskRun` | `sandbox: write ? "workspace-write" : "read-only"`, `persistThread: true` | Write task or read-only task profile (§4); the review profile when `ANTIGRAVITY_COMPANION_STOP_GATE_RUN_ID` is set (the gate). Conversations always persist in the profile's `agy` home | 7 |
| `resolveLatestTrackedTaskThread`, `findLatestResumableTaskJob` | Pick the newest finished task | As copilot: same `write` value only, never the gate's job | 7, 8 |
| `handleTaskResumeCandidate` | Reports the newest finished task | As copilot, with its `write` value | 7 |
| `handleTask`, `buildTaskRequest` | Parse task options and build the request | As copilot, with `--context-dir`: taken only with the gate's run id set; the companion copies its regular files into the review folder (§7); when their paths push the line above 128 KiB it writes `work/patches.txt` and names only it. A prompt above 128 KiB is refused; the prompt gets the redaction of §7 before it is stored or sent. The overlap check runs in `state.mjs` (#4) | 7 |
| `enqueueBackgroundTask`, `handleTaskWorker` | Start the worker and run the job | As copilot (background start order); on the ADC route, a `GOOGLE_APPLICATION_CREDENTIALS` or `CLOUDSDK_CONFIG` that is not fully qualified (an empty value counts as unset) refuses at the foreground `task` call, before the worker is queued (research.md §5) | 7 |
| `spawnDetachedTaskWorker` | Background worker with `process.execPath`, no shell | Rename only | 7 |
| `handleStatus`, `waitForSingleJobSnapshot`, `handleResult` | Job state only | Rename only; job summaries skip headings and label lines (copilot PR #48) | 7 |
| `handleCancel` | Signals the recorded `pid`, then saves `cancelled` | As copilot, with `agyPid` in place of `copilotPid`: stops the process tree of the saved `pid` and of `agyPid`, names a child it cannot reach (copilot PR #50), saves `cancelled`, and removes the run folder after the tree exits (§7). As copilot, it also takes an ended job with a pending stop (copilot's `hasPendingStop`: a `cancelled` or `failed` job that still has `pid` or `agyPid`): it keeps the status, clears the pids and `runDir` after the stop and removes the folder; a stop that fails keeps them | 7 |
| `buildReviewJobMetadata`, `buildTaskRunMetadata`, `renderQueuedTaskLaunch` | "Codex Review", "Codex Task", `/codex:status` | Rename only | 6, 7 |
| `STOP_REVIEW_TASK_MARKER` | Marks the stop-gate task | Rename only | 8 |
| Every other function (`main`, `handleReview`, `handleReviewCommand`, `runForegroundCommand`, `normalizeArgv`, `parseCommandInput`, `resolveCommandCwd`, `resolveCommandWorkspace`, `outputResult`, `outputCommandResult`, `normalizeRequestedModel`, `renderStatusPayload`, `isActiveJobStatus`, `getCurrentClaudeSessionId`, `filterJobsForCurrentClaudeSession`, `getJobKindLabel`, `createCompanionJob`, `createTrackedProgress`, `buildTaskJob`, `readTaskPrompt`, `requireTaskRequest`, `firstMeaningfulLine`, `shorten`, `sleep`) | No Codex call | As copilot, or rename only | 5 to 7 |
| `handleTransfer`, `executeTransfer`, `renderTransferResult`, `transfer` case | Session transfer | Dropped (§7) | 5 |

## Hooks

| Upstream place | What it does with Codex | `agy` match | Ticket |
| --- | --- | --- | --- |
| `hooks/hooks.json` | `SessionStart`, `SessionEnd`, `Stop` with timeouts 5, 5, 900 | Same events and timeouts | 8 |
| `scripts/session-lifecycle-hook.mjs` → `handleSessionStart` | Exports the session id, transcript path and `CLAUDE_PLUGIN_DATA` | As copilot: `ANTIGRAVITY_COMPANION_SESSION_ID` and `ANTIGRAVITY_COMPANION_PLUGIN_DATA` after `useHookPluginData`: `CLAUDE_PLUGIN_DATA` as it is (a relative one too, so the companion in Bash refuses it as the hooks do), or the fallback when it is unset. No transcript path (only `transfer` used it) | 8 |
| same → `handleSessionEnd`, `cleanupSessionJobs` | Shuts down the broker; stops each running job; prunes | As copilot (closed sessions, one locked update, a 3.5 s budget, taskkill inside that budget: copilot PR #77), with `agyPid`, but in a detached process that the hook starts, because Claude Code gives `SessionEnd` 1.5 s. No broker. Stops each job as `handleCancel` does, and skips a job with a pending stop (`hasPendingStop`), as copilot | 8 |
| same → `shellEscape`, `appendEnvVar` | Writes `export` lines to `CLAUDE_ENV_FILE` | Rename only | 8 |
| `scripts/stop-review-gate-hook.mjs` → `buildSetupNote` | `getCodexAvailability`, "Run /codex:setup" | `getAgyAvailability`, "Run /antigravity:setup". Every failed version check (missing, below 1.6.0, cannot run, timeout, unreadable version) gives a note, as copilot; a customization refusal, a sign-in or a run failure, or an ADC credential variable that is set and not fully qualified (an empty value counts as unset) blocks and names setup (copilot PR #47) | 8 |
| same → `runStopReview` | Runs `codex-companion.mjs task --json <prompt>` (read-only) with a 15-minute limit | As copilot (prompt on stdin, 840 s from the hook's start, run id, cancel on the limit), with the review profile | 8 |
| same → `buildStopReviewPrompt` | Claude's last message; Codex inspects the repo with read-only `git` | Fills `{{REVIEW_INPUT}}` with the working-tree context from `collectReviewContext`: inline up to 128 KiB, and above that patch files passed with `--context-dir`, plus the repository summary as one more staged file, with no untracked body inline (untracked text streamed and capped as in `git.mjs`; a failed staging write removes the partial files and blocks the stop with the reason) (§7; copilot PR #134). The review profile can read only its own folder | 8 |
| both hooks → `readHookInput`, `emitDecision`, `logNote`, `filterJobsForCurrentSession`, `main` | No Codex call | As copilot (hook input read with `readStdinSync`) | 8 |
| same → `parseStopReviewOutput`, messages | `ALLOW:` or `BLOCK:` first line | Rename only; a stopped gate job stays cancelled (copilot PR #97) | 8 |

## Shared modules

| Upstream place | What it does with Codex | `agy` match | Ticket |
| --- | --- | --- | --- |
| `scripts/lib/process.mjs` | `runCommand` with a shell on Windows; `terminateProcessTree`; `binaryAvailable`; `formatCommandFailure` | As copilot: no shell, `resolveLauncher`, the tree stop with a `SIGKILL` fallback, Windows stops in parallel (PR #75), taskkill of exited children accepted (PR #43), a limited wait (PR #77). Unlike copilot, on Windows a program is not taken from the working folder unless the user's PATH names it, an ended process is known in any system language, and `runCommandStreaming` hands git's output on in chunks (research §7). `runCommand` stays copilot's `spawnSync` with no time limit (git calls); the version and `login --status` checks use print-mode.mjs's `runShortCommand`, which #5 adds (contract, version check). Ticket #5 makes a relative `PATH` entry absolute, because `agy` starts in another folder: on Windows in `resolveLauncher`, on macOS and Linux in the adapter's `buildAgyEnv` (`searchPath`), where the system does the lookup | 4, 5 |
| `scripts/lib/git.mjs` | Review context and git calls without a shell | As copilot, with two changes for the 128 KiB stdin limit (research §7): in patch mode no untracked file body is inline (each goes to a patch file, streamed, up to 16 MiB of untracked text in all per run (a file past that total is named as skipped with its size), and a failed write removes the partial files and fails the review; copilot keeps up to 24 KiB inline), and the repository summary can go to a file (`patches.txt`, or the gate's staged summary file). Unlike copilot, git calls get no output or trace file that the user's settings name, forced colours are off, the commit list checks no signature, a review from a subfolder sees the untracked files of the whole repo, a target that the user names needs no look at the working tree, the text of new files counts toward the inline limit, and the default branch that the plugin detects wins over a tag of the same name (research §7). Otherwise as copilot: `--binary --no-ext-diff --submodule=diff` (no `--binary` when `GEMINI_API_KEY` is set, research §7), hardened git calls, non-ASCII names (PR #27), status column (PR #39), remote default branch (PR #146), untracked files outside the repo (PR #148) and folder links (PR #154) skipped, symlinks not followed. Ticket #5 adds `listGitDirs` and `gitEnvWithoutLocation` (the git folders that a run must not touch), and a repo root whose name ends with a carriage return is not cut on macOS and Linux | 4, 5 |
| same → `buildAdversarialCollectionGuidance`, here the exported `buildCollectionGuidance`, because both reviews use it | "inspect the target diff yourself with read-only git commands" | "The context below is the whole change", or, above 128 KiB, "Read the patch files listed below (or named in the one list file `patches.txt`) with `read_file`; they are the whole change" (as copilot's patch folder, PR #134). No git commands: the review profile can only read its own folder | 4, 6 |
| `scripts/lib/state.mjs` | State folder, `updateState`, `saveState`, `pruneJobs` | As copilot: `~/.antigravity-companion/state` fallback, locked updates with the owner written at creation (PR #37), a dead reclaim lock passed (PR #145), owner-only folders and files (PR #150). Unlike copilot, it refuses a data folder that overlaps the workspace, that is not a full path or that holds a link in place of a folder (research §4), and a job id with path parts, and on Windows it tries the release of a busy lock again; the state folder's name comes from the real path of the workspace, and its slug is cut to 200 characters (research §7). `pruneJobs` also removes the job's `runs/<id>` folder, as copilot removes the job's patch folder, so a run folder left by a crash goes with its job. Ticket #5 exports `isFullyQualified` and `resolveRealPath` for the adapter, and a folder that another process makes during `resolveRealPath` is no longer taken for a broken link | 4, 5 |
| `scripts/lib/fs.mjs` | `createTempDir`, `readStdinIfPiped` | As copilot; prefix `antigravity-plugin-`. Ticket #5 adds `replaceCutApiKey`, for output that ends inside the API key | 4, 5 |
| `scripts/lib/tracked-jobs.mjs` | Session variable, progress reporter, `runTrackedJob` | As copilot: `ANTIGRAVITY_COMPANION_SESSION_ID`, `[antigravity]`, never revive a cancelled job, owner-only job files (PR #150). Unlike copilot, a log that is a link is refused, a progress line that cannot be logged does not fail the run, an ended run is saved in the state also when its job file cannot be written, and the `GEMINI_API_KEY` value is replaced in logs and job records (research §4, §7) | 4 |
| `scripts/lib/job-control.mjs` | Job lists, cancel selection, legacy phases | As copilot: an explicit reference matches all jobs first (PR #41); unlike copilot, a log that cannot be read gives no progress lines, not an error (research §7); "starting agy", "agy error:" | 4 |
| `scripts/lib/render.mjs` | `formatCodexResumeCommand`, titles, hints | Shows only the conversation id, never an `agy` command: conversations live in the plugin home (§7). Backslashes escaped in status cells (PR #104). Titles renamed | 4 |
| `scripts/lib/args.mjs` | Argument parser | As copilot: equals signs kept in long option values (PR #38). The splitter of the raw text also keeps Windows paths, apostrophes and empty values (research §7), and can cut text out as typed | 4, 15, 20 |
| `scripts/lib/prompts.mjs` | Template loader | Copied unchanged | 4 |
| `scripts/lib/workspace.mjs` | `resolveWorkspaceRoot` | As copilot (`.git` marker fallback) | 4 |
| `scripts/lib/claude-session-transfer.mjs` | Finds the Claude transcript for `transfer` | Dropped | 4 |

## Prompts, schema, commands, agent and skills

| Upstream place | What it does with Codex | `agy` match | Ticket |
| --- | --- | --- | --- |
| `prompts/adversarial-review.md` | "You are Codex"; "matching the provided schema" | "You are Antigravity"; adds an `{{OUTPUT_SCHEMA}}` block and `{{REVIEW_INPUT}}` | 6 |
| (none upstream) | Codex's native reviewer needs no prompt | New `prompts/review.md` with `{{REVIEW_INPUT}}` | 6 |
| `prompts/stop-review-gate.md` | Mentions `/codex:setup` and `/codex:status` | Renamed, plus `{{REVIEW_INPUT}}`; the companion appends the context-files block after it (research §7) | 8 |
| `schemas/review-output.schema.json` | Output schema | Copied unchanged | 6 |
| `commands/review.md`, `commands/adversarial-review.md` | Call the companion; size estimate with `git status` and `git diff --shortstat` | Renamed, with the hardened git calls (as copilot) | 6 |
| `commands/rescue.md` | `codex:codex-rescue`, `--model <model\|spark>`, `--effort` | `antigravity:antigravity-rescue`, `--model <model>`, no `spark`, `--effort` with the four `agy` values; a continued task keeps its mode; the setup step when `agy` cannot run (copilot PR #46) | 7 |
| `commands/status.md`, `commands/result.md`, `commands/cancel.md` | Call the companion | Rename only | 7 |
| `commands/setup.md` | Offers `npm install -g @openai/codex`; `!codex login` | Points to the `agy` install page; `!agy login` | 5 |
| `commands/transfer.md` | `/codex:transfer` | Dropped | 5 |
| `agents/codex-rescue.md` | Forwards to `codex-companion.mjs task`; skills `codex-cli-runtime`, `gpt-5-4-prompting` | `agents/antigravity-rescue.md`; skills `antigravity-cli-runtime`, `gpt-5-4-prompting`; no `spark`; `--effort` with the four `agy` values | 7 |
| `skills/codex-cli-runtime/SKILL.md` | Contract for calling the companion | `skills/antigravity-cli-runtime/SKILL.md`, as copilot (the `--write` exceptions for review, diagnosis and research) | 5, 7 |
| `skills/codex-result-handling/SKILL.md` | How Claude shows Codex output | `skills/antigravity-result-handling/SKILL.md`, rename only | 6 |
| `skills/gpt-5-4-prompting/SKILL.md` and `references/*.md` | Prompting advice for Codex and GPT-5.4 | Same name (Principle I); `Codex` becomes `Antigravity`; a first line says the advice was written for GPT-5.4 and its structure rules also fit Gemini. `codex-prompt-*.md` become `antigravity-prompt-*.md` | 7 |
| `.claude-plugin/plugin.json` | `name: "codex"`, author OpenAI | `name: "antigravity"`, author tmathura | 3 |
| `CHANGELOG.md`, `LICENSE`, `NOTICE` (plugin folder) | Plugin copies of the release files | Kept, with the Apache-2.0 change notice | 3 |

## Repo root

| Upstream place | What it does with Codex | `agy` match | Ticket |
| --- | --- | --- | --- |
| `.claude-plugin/marketplace.json` | Marketplace `openai-codex`, plugin `codex` | Marketplace `tmathura-antigravity`, plugin `antigravity` | 3 |
| `package.json` | `@openai/codex-plugin-cc`, Node 18.18+, `prebuild` runs `codex app-server generate-ts`, `build` runs `tsc` | `antigravity-plugin-cc`, Node 22+, no `prebuild`, `build` runs `tsc -p tsconfig.print-mode.json` | 3 (scripts), 5 (`build`) |
| `package-lock.json` | Locks the devDependencies | Same: no dependencies in #3, the devDependencies with the type check in #5 | 3, 5 |
| `scripts/bump-version.mjs` | Checks and sets the version in the package, lock, plugin and marketplace files | Same, with `plugins/antigravity` paths | 3 |
| `.github/workflows/pull-request-ci.yml` | On PRs only: Ubuntu, Node 22, installs `@openai/codex` for type generation, runs tests and build | As copilot: on PRs and on each push to `main`; Ubuntu, macOS and Windows; no `agy` install (the fake CLI); `persist-credentials: false`; a `check-version` step. The `npm run build` step waits for #5 (T039) | 3, 5 (build step) |
| `.gitignore` | Ignores `plugins/codex/.generated/` | Skipped: the repo keeps its own `.gitignore`, which has `node_modules/` and no `.generated` line (no Codex types) | 3 |
| `README.md` | Codex install and command docs | The README from ticket #1, with each ticket adding its differences; #9 completes it | 3 to 9 |
| `LICENSE`, `NOTICE` | Apache-2.0 and OpenAI notice | Kept, plus a notice that names the changes | 3 |

## Tests

| Upstream place | What it does with Codex | `agy` match | Ticket |
| --- | --- | --- | --- |
| `tests/fake-codex-fixture.mjs` | Fake `codex` binary that speaks the app-server protocol | `tests/fake-agy-fixture.mjs`. #3: `--version` and `login --status` only, with the Windows `.cmd` wrapper and `buildEnv` as copilot, and `tests/fake-agy-fixture.test.mjs`. #5: print mode with stream-JSON input and output, which records its arguments, environment and stdin, plays the failure modes of Principle VI, and runs a planted `.agents/hooks.json` `SessionStart` hook from its working folder and parents up to the repository root, as `agy` does (so the customization test is not empty) | 3, 5 |
| `tests/helpers.mjs` | Temp folders and git repos; `run()` uses a shell on Windows | As copilot (no shell), with copilot's `tests/helpers.test.mjs`. The repo's existing workflow test helpers stay | 3 |
| `tests/bump-version.test.mjs` | Version script | As copilot, plus check-mode tests for each checked field, a passing check, a bad version, a missing `antigravity` entry and each broken manifest | 3 |
| `tests/process.test.mjs`, `tests/git.test.mjs`, `tests/state.test.mjs`, `tests/render.test.mjs` | Shared modules | As copilot, plus tests for each ported copilot fix | 4 |
| `tests/runtime.test.mjs` | End-to-end companion runs against the fake | Split by ticket: setup and adapter (5), reviews (6, in `tests/runtime-review.test.mjs`, as copilot), tasks and jobs (7, in `tests/runtime-task.test.mjs` and `tests/runtime-jobs.test.mjs`, as copilot), hooks (8, in `tests/runtime-gate.test.mjs` and `tests/runtime-session.test.mjs`) | 5 to 8 |
| `tests/commands.test.mjs` | Checks the command files | Rename only, without `transfer`; no command puts `$ARGUMENTS` in a shell command | 6, 7, 20 |
| `tests/broker-endpoint.test.mjs` | Broker endpoint parsing | Dropped | 5 |
