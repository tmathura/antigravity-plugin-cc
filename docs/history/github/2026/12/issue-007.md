---
kind: "issue"
number: 7
title: "Add /antigravity:rescue and the background job commands"
state: "closed"
state_reason: "completed"
labels: ["enhancement"]
author: "tmathura"
created_at: "2026-12-17T09:40:43Z"
closed_at: "2026-12-23T01:32:52Z"
url: "https://github.com/tmathura/antigravity-plugin-cc/issues/7"
headings: ["Problem","Expected behaviour","Solution requirements","Acceptance criteria","Notes from #4","Plan comparison"]
---

# Issue #7: Add /antigravity:rescue and the background job commands

Raw copy from GitHub. Do not edit: `npm run history -- export` rewrites this file.

***

**Body** by `tmathura`, 2026-12-17T09:40:43Z, https://github.com/tmathura/antigravity-plugin-cc/issues/7

## Problem

Users cannot hand a task to `agy` or manage background jobs yet.

Spec: `.specify/specs/002-antigravity-plugin-port/` (from #2). Upstream is openai/codex-plugin-cc at commit `db52e28f4d9ded852ab3942cea316258ae4ef346` (v1.0.6). Follow the porting rules in `tasks.md`: read each upstream file line by line, apply its rows in `call-site-map.md`, mark changed files, and list the ported files and the upstream commit in the PR. Code taken from copilot-plugin-cc lists the copilot commit too. Add this ticket's differences to the README section "Differences from the Codex plugin".

The tasks are `tasks.md` Phase 6, T059 to T071 (spec merged in #2).

## Expected behaviour

`/antigravity:rescue`, the `antigravity-rescue` subagent, `status`, `result` and `cancel` work as upstream's do.

## Solution requirements

- `tasks.md` Phase 6, tasks T059 to T071. Where this list and the tasks differ, the tasks win (they were reviewed with the spec).
- Port the commands, the subagent, the skills and the companion `task`, `status`, `result` and `cancel` subcommands.
- A task is read-only unless `--write` is passed. `--write` gives the fewest `agy` permissions that do the job and no access outside the workspace.
- Resume uses the documented `--conversation` flag.

## Acceptance criteria

- [x] Tests cover a background task with status and result, and cancel with the child process stopped.
- [x] Tests prove that a task without `--write` cannot change a file.
- [x] `claude plugin validate .` and `npm test` pass.

## Notes from #4

Scope change, 2026-12-22: the review of #4 (PR #14) found these points, which this ticket must handle.

- The background worker and `readJobProgressPreview` (`job-control.mjs`) must take the log path from the checked job id (`resolveJobLogFile`), not from `logFile` in the stored job record. A damaged record could otherwise name another file.
- `appendLogLine` throws for a log that is refused (a link, or a file that cannot be checked). `cancel` must still stop the job then.
- The companion must remove the `GEMINI_API_KEY` value from a new background request before `upsertJob` and `writeJobFile` store it. `runTrackedJob` cleans only what it writes itself.
- `status` and `cancel` without an id do not show a job whose stop did not finish (`job-control.mjs`, `render.mjs`). They must show it.
- When a run's job file could not be written, `state.json` has the status and an `errorMessage` that names the job log, but the job file has no result. Take the status and the pids from `state.json`. `result` must say so and name the job log.
- When the job file cannot be read, `readStoredJob` throws. `result` must still show the `errorMessage` from `state.json`.
- `status` and `cancel` must read the state with `strict`, or say that the state file cannot be read. Without it, a damaged file looks like "no jobs".
- Call `terminateProcessTree` without `cwd`. With a folder that no longer exists, Windows reports `taskkill` as missing, and only the root process is stopped.

## Plan comparison

Codex and Copilot each wrote a plan from this issue alone, before Claude's plan was shown.

- **Agree:** all three port `task`, `task-worker`, `task-resume-candidate`, `status`, `result` and `cancel` from the mapped sources, and reuse the run profiles, the job runner and the locked start that exist. All find the task to resume in the plugin's job state, in one mode, without gate jobs and jobs with a stop that did not finish. All remove the API key before a request is stored, read the state strictly, take the log path from the job id, and stop both saved processes without `cwd`.
- **Differ:** Codex checks the ADC paths before a task is queued. Copilot compared Claude's own background Bash and found it is not enough, because it keeps no job for `status`, `result` and `cancel`. Claude also refuses a prompt that is too large before a task is queued, and lets `cancel` go on when a job file cannot be written.
- **Taken:** the ADC check before the queue (it is also in the spec).
- **Order:** the text that a user types after a slash command still goes through the shell here, as in the other commands. #20 changes that for all commands at once.

Spec: .specify/specs/002-antigravity-plugin-port/
