# Architecture

How the plugin is built. Paths are relative to `plugins/antigravity/`. The `agy` settings and the
folders are in [configuration.md](configuration.md). The job states, the job files and cancel are in
[operations.md](operations.md).

## Overview

Claude Code reads the plugin's commands, agent, skills and hooks. The commands and the agent run one
Node script, the companion. The hooks run their own scripts: the session hook works on the job state
directly, and the review gate hook starts the companion. The companion keeps the job state and calls
`agy` through one adapter module. The adapter starts one `agy` process for each run.

```mermaid
flowchart LR
  subgraph Claude Code
    CMD["commands/*.md"]
    AGENT["agents/antigravity-rescue.md"]
    HOOKS["hooks/hooks.json"]
  end
  CMD --> COMP["scripts/antigravity-companion.mjs"]
  AGENT --> COMP
  HOOKS --> LIFE["scripts/session-lifecycle-hook.mjs"]
  HOOKS --> GATE["scripts/stop-review-gate-hook.mjs"]
  GATE --> COMP
  COMP --> ADAPTER["lib/antigravity.mjs"]
  COMP --> STATE["lib/state.mjs"]
  LIFE --> STATE
  ADAPTER --> PM["lib/print-mode.mjs"]
  PM --> AGY(["agy (print mode, stream JSON)"])
```

## Modules

| File | What it does |
| --- | --- |
| `scripts/antigravity-companion.mjs` | The entry point for every command: `setup`, `review`, `adversarial-review`, `task`, `task-worker`, `task-resume-candidate`, `status`, `result`, `cancel` and `args-file`. It creates the job records, collects the review context and prints the output. |
| `scripts/lib/antigravity.mjs` | The adapter. It is the only module that builds the arguments, settings and environment of `agy`, and that decides permissions. It checks the version and the sign-in, runs reviews and tasks, and checks each event of `agy`. |
| `scripts/lib/print-mode.mjs` | The transport helper. It starts one `agy` process without a shell, sends the prompt on stdin, reads one JSON event per line and stops the process tree. |
| `scripts/lib/print-mode-protocol.d.ts` | Types for the JSON events of `agy`, written by hand. `npm run build` checks them. |
| `scripts/lib/process.mjs` | Runs commands without a shell, finds the real program on the `PATH` and stops process trees. Makes and checks the marks that tell whether a stored pid still belongs to its process. |
| `scripts/lib/git.mjs` | Finds the review target and collects the diff with safe `git` options. Writes the patch files for a large review. |
| `scripts/lib/state.mjs` | Job state, job files and the folders of the plugin. Changes to `state.json` hold a lock and replace the file in one step, so a reader never sees half a file. |
| `scripts/lib/tracked-jobs.mjs` | Runs a job: marks it `running`, writes progress to its log and saves the final status. |
| `scripts/lib/job-control.mjs` | Finds the jobs for `status`, `result` and `cancel`. |
| `scripts/lib/render.mjs` | Turns setup reports, reviews, task results and job lists into Markdown. |
| `scripts/lib/args.mjs`, `prompts.mjs`, `fs.mjs`, `workspace.mjs` | Argument parsing, prompt templates, file helpers and the workspace folder. |
| `scripts/session-lifecycle-hook.mjs` | `SessionStart` gives the Claude session id and the plugin data folder to the commands. `SessionEnd` stops and removes the jobs of the session. |
| `scripts/stop-review-gate-hook.mjs` | The `Stop` hook. When the review gate is on, it runs an `agy` review of the last turn and can block the stop. |
| `prompts/*.md` | Prompt templates for the review, the adversarial review and the review gate. |
| `schemas/review-output.schema.json` | The answer format of the adversarial review. |

## One `agy` run

Every review and task is one run in one of three profiles: review, read or write. The profile sets the
tools and the permission rules ([Run profiles](configuration.md#run-profiles)). Each profile has its own `agy` home, so
the user's settings and saved approvals do not count.

```mermaid
sequenceDiagram
  participant C as Companion
  participant A as Adapter (antigravity.mjs)
  participant T as Transport (print-mode.mjs)
  participant P as agy process
  C->>A: runPrintModeReview or runPrintModeTask
  A->>P: agy --version (refuse an old or missing agy)
  A->>A: make the run folder, settings.json, the agent file and the arguments
  A->>A: refuse a working folder with agy customizations
  A->>T: start(command, args, env, message)
  T->>P: spawn without a shell
  P-->>T: init event, within 60 seconds
  T->>A: checkInit: the mode, the agent and the folder must be the plugin's own
  T->>P: prompt on stdin, then close stdin
  loop one JSON event per line
    P-->>T: step event
    T->>A: checkStep: stop the run at a tool or path outside the profile
    A-->>C: progress
  end
  P-->>T: result event
  T->>P: stop the process tree if it is still alive 5 seconds later
  A->>A: checkResult: the result, the exit code and the stderr text must all agree
  A->>A: delete the run folder (it stays when a process may still use it or the system holds it)
  A-->>C: status, answer, conversation id, touched files
```

- No prompt is sent before `checkInit` passes.
- The exit code alone does not count, because `agy` exits with 0 when it refuses a tool.
- A line that is not a known JSON event stops the run.
- When the companion gets `SIGTERM` or `SIGINT`, it stops its `agy` process tree first.

## Reviews

The companion collects the diff itself, because the review profile has no shell and cannot read the
repo. The run works in a new folder in the plugin data folder.

```mermaid
flowchart TD
  T["resolveReviewTarget: working tree or branch"] --> C["collectReviewContext"]
  C -->|the message fits in 128 KiB| I["diff in the prompt"]
  C -->|the message is larger| W["one patch file per changed file in the run folder"]
  I --> R["run with the review profile"]
  W --> R
  R --> X["run folder deleted, unless a process may still use it or the system holds it"]
```

- `review` uses the prompt `prompts/review.md`, because `agy` has no reviewer of its own.
- `adversarial-review` puts the answer schema in the prompt and checks the answer against it. An
  answer that does not match fails the job.

## Tasks and background jobs

`/antigravity:rescue` goes through the `antigravity-rescue` subagent to the companion's `task` command. With
`--background`, Claude runs the subagent in the background, and the subagent waits for a foreground `task`.

The companion can also put a task in the background itself, with `task --background`:

```mermaid
sequenceDiagram
  participant S as Caller
  participant C as Companion (task)
  participant St as State
  participant W as Worker (task-worker)
  participant P as agy
  S->>C: task --background [--write] --prompt-file file
  C->>St: write the job as queued, with its request
  C->>W: start a detached worker (node, no shell)
  C-->>S: "started in the background as task-..."
  W->>St: claim the job if it is still queued (running, worker pid)
  W->>St: start agy inside the locked update, save its pid
  W->>P: one run (read or write profile)
  P-->>W: result
  W->>St: completed or failed, unless the job was cancelled
```

- A job that was cancelled, or whose Claude session has ended, is never claimed and never started.
- `cancel` marks the job `cancelled` in one locked update, then stops the worker and the `agy` process: at the same
  time on macOS and Linux, the worker first on Windows. Each pid is saved with a mark that names its process, so a
  pid that now belongs to another program is not stopped. See [operations.md](operations.md#cancel).
- `--resume` continues the newest finished task of the same mode, with the conversation id that the
  plugin saved.

### Job states

A background task starts as `queued`, and a foreground review or task as `running`. The worker takes a
`queued` job and marks it `running`. A `running` job ends as `completed` or `failed`. A cancel, or the
end of the Claude session, marks a `queued` or `running` job `cancelled`. These three end states are
final. Every change goes through `updateState`, which holds `state.json.lock` for the whole read, change
and write. The diagram and the job files are in [operations.md](operations.md#job-states).

## Hooks

```mermaid
sequenceDiagram
  participant CC as Claude Code
  participant L as session-lifecycle-hook
  participant G as stop-review-gate-hook
  participant C as Companion (task, review profile)
  CC->>L: SessionStart
  L-->>CC: export ANTIGRAVITY_COMPANION_SESSION_ID and ANTIGRAVITY_COMPANION_PLUGIN_DATA
  CC->>G: Stop (last assistant message)
  alt gate off
    G-->>CC: let Claude stop (note about running jobs)
  else gate on
    G->>C: prompt on stdin, with the changes in it or in files
    C-->>G: first line ALLOW: or BLOCK:
    G-->>CC: let Claude stop, or block with the reason
  end
  CC->>L: SessionEnd
  L->>L: start a detached cleanup process and return
  Note over L: the cleanup closes the session and stops and removes its jobs
```

- The cleanup is a process of its own, because Claude Code gives a `SessionEnd` hook 1.5 seconds.
- The gate stops its review 14 minutes after the hook starts, inside the hook's limit of 15 minutes.
  What the gate does when a review cannot run is in [operations.md](operations.md#review-gate).
