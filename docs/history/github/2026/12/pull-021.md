---
kind: "pull"
number: 21
title: "[#7] Add rescue, background tasks and the job commands"
state: "merged"
draft: false
labels: []
author: "tmathura"
created_at: "2026-12-23T01:19:02Z"
closed_at: "2026-12-23T01:32:50Z"
merged_at: "2026-12-23T01:32:50Z"
merge_commit: "6466d48b12f0c26c6943e82f6d5cd8f28a49c1aa"
head: "feature/7-rescue-background-job-commands"
base: "main"
url: "https://github.com/tmathura/antigravity-plugin-cc/pull/21"
headings: ["Problem","Change","Testing","Plan comparison","Review rounds"]
version_set: null
release_runs: []
---

# PR #21: [#7] Add rescue, background tasks and the job commands

Raw copy from GitHub. Do not edit: `npm run history -- export` rewrites this file.

***

**Body** by `tmathura`, 2026-12-23T01:19:02Z, https://github.com/tmathura/antigravity-plugin-cc/pull/21

## Problem

Users cannot hand a task to `agy` or manage background jobs yet.

## Change

This PR adds `/antigravity:rescue`, `/antigravity:status`, `/antigravity:result`, `/antigravity:cancel`, the `antigravity-rescue` subagent and the prompting skill.

- **Tasks.** A task is read-only unless `--write` is passed. A write task can read and change files in the workspace, but it cannot run commands, and it cannot change files that can steer later runs, such as `AGENTS.md`, `.agents` and the git folder. As upstream, the rescue subagent adds `--write`, except for read-only work.
- **Working folder.** The plugin adds a line with the working folder to each task prompt. A real run without it failed, because the file tools of `agy` refuse a relative path.
- **Prompt text.** A prompt that is the only argument is sent as it is. Upstream also looks for options in it, so a `--write` in a question would give a read-only task write access.
- **Resume.** `--resume` continues the last task of the same mode with `--conversation`.
- **Background.** What can be refused at once (a missing or old `agy`, a credential path that is not a full path, a prompt above 128 KiB) is refused before a job is made. The API key is removed before the request is stored.
- **Cancel.** It stops the worker and `agy` with their children, and removes the run folder. It also works when the log is refused or the job file cannot be written. `status`, and `cancel` without an id, also find a job whose stop did not finish.
- **Damaged files.** A `state.json` that cannot be read is an error, not an empty list. `result` says so when the job file cannot be read, and names the log. The log path comes from the job id, not from the record.
- **Docs.** `docs/operations.md` is new: job states, files, cancel, clean-up and resume.

All differences from the Codex plugin are in the README. All points of "Notes from #4" in the issue are done.

**Sources.** Claude read the parts that this ticket ports line by line:

- From tmathura/copilot-plugin-cc at `5fef77a4a24506682e969518bd4cea6de2d603ed`: the task and job parts of `copilot-companion.mjs`, `copilot.mjs`, `job-control.mjs`, `render.mjs` and `state.mjs`, `commands/rescue.md`, `status.md`, `result.md` and `cancel.md`, `agents/copilot-rescue.md`, `skills/gpt-5-4-prompting/`, `docs/operations.md`, and the tests `commands`, `runtime-task` and `runtime-jobs`.
- From openai/codex-plugin-cc at `db52e28f4d9ded852ab3942cea316258ae4ef346` (v1.0.6): the same files under their `codex` names.

Not a release: the version stays `0.1.0` (before the first release).

## Testing

- `npm run build`, `npm run check-version` and `claude plugin validate .`: pass.
- `npm test`: Windows 778 pass, 0 fail, 61 skipped. Linux (Docker, Node 22) 813 pass, 0 fail, 20 skipped.

**Real `agy` 1.6.2 on Windows, with the Google sign-in**, in throwaway repos:

| Run | Result |
| --- | --- |
| Read-only task, then `--resume-last` | Read the file and named its word; the resumed task still knew it |
| Background `--write` task, `status --wait`, `result` | Changed only the named word; both commands showed the answer |
| `cancel` of a running background task | Worker and `agy` gone, no run folder left |
| `/antigravity:rescue`, `status`, `result` and `cancel` through `claude -p` | Rescue fixed the planted bug with `--write`. The read-only request ran without `--write` and with `--model gemini-4-neon-low`, and changed nothing |
| Write settings with the plugin's own guard off (T069b) | `agy` refused every protected write: `.agents`, `_agent`, `.gemini/config.json`, `AGENTS.md`, the same through links, and the `config` of a git folder inside the repo. A normal file was written in each run |

The slash commands ran after the round 1 fix. Later fixes changed how a lone prompt argument is read, and the line in the runtime skill that says where options go.

Not tested: the real `agy` on macOS or Linux, and the API key and ADC routes with real credentials.

## Plan comparison

Codex and Copilot each wrote a plan from this issue alone, before Claude's plan was shown.

- **Agree:** all three port `task`, `task-worker`, `task-resume-candidate`, `status`, `result` and `cancel` from the mapped sources, and reuse the run profiles, the job runner and the locked start that exist. All find the task to resume in the plugin's job state, in one mode, without gate jobs and jobs with a stop that did not finish. All remove the API key before a request is stored, read the state strictly, take the log path from the job id, and stop both saved processes without `cwd`.
- **Differ:** Codex checks the ADC paths before a task is queued. Copilot compared Claude's own background Bash and found it is not enough, because it keeps no job for `status`, `result` and `cancel`. Claude also refuses a prompt that is too large before a task is queued, and lets `cancel` go on when a job file cannot be written.
- **Taken:** the ADC check before the queue (it is also in the spec).
- **Order:** the text that a user types after a slash command still goes through the shell here, as in the other commands. #20 changes that for all commands at once.

## Review rounds

Plan review (Codex, Copilot): 1 round. Taken: remove the API key from the context files of the gate, and take the log path of a cancel from the job id. Rejected: the rescue subagent must not add `--write` by default (the constitution and upstream say that it does; FR-020 in the spec now says so too).

Code review (`code-review`, Codex, Copilot): 4 rounds. Fixed: options in a lone task prompt were read, so a `--write` in a question gave write access (rounds 1 to 3, now with a simpler rule); the runtime skill showed the old form; two lines in the docs. In round 4 `code-review` had no findings, and the findings of Codex and Copilot were rejected.

PR review: 1 round, on `75605a4`. Copilot had 1 finding, rejected, and its thread is closed. CodeRabbit: not available (no reviews left). The owner allows a merge without it when Copilot has reviewed.

CI passed on Ubuntu and Windows, and CodeQL passed. **`CI (macos-latest)` did not run:** it stayed in the queue because of a problem at GitHub (https://github.com/orgs/community/discussions/211885). The owner allows a merge without it for now. The macOS code paths of this PR were tested on Linux only.

Rejected:

- Copilot (PR): `/antigravity:rescue` can offer to continue an older task while another task runs: the choice is then refused with a clear message, and both source plugins do the same.
- Codex, Copilot: a prompt that starts with `--write=`, `--model=` or `--effort=` and comes after another option is read as that option: nobody starts a request like that in normal use.
- Codex: a task can read a repo file that holds the API key: `agy` reads the user's files itself, and the plugin cannot stand between.
- Codex: a cancel sends no signal when `state.json` cannot be saved: it needs a full disk, and the error is reported. copilot-plugin-cc does the same.
- Codex: `/antigravity:rescue --background` does not pass the flag to `task`: upstream does the same, and the task still has a job.
- Codex: a cancel can leave an `agy --version` that hangs and ignores SIGTERM: rare.
- Copilot: the deny rules name only `write_file`: `agy` applies them to `edit_file` too (T069b above).
- Copilot: the API key stays in job records when the path of the workspace holds it: an unlikely setup, and the paths must be exact.
- Copilot: a cancel after a crash can signal a reused process id: both source plugins do the same.
- Copilot: a cancel only logs a run folder that it cannot remove: the record keeps the folder, and pruning removes it later.
- Copilot: a `state.json` with wrong types reads as empty: only an edit by hand gives that.

Closes #7

***

**Comment** by `coderabbitai[bot]`, 2026-12-23T01:19:09Z, https://github.com/tmathura/antigravity-plugin-cc/pull/21#issuecomment-7974719053

<!-- coderabbit-ai-generated:v1 -->

<!-- This is an auto-generated comment: summarize by coderabbit.ai -->
<!-- This is an auto-generated comment: rate limited by coderabbit.ai -->

> [!WARNING]
> ## Review limit reached
> 
> You've used all free OSS reviews for now. Wait for the free limit to reset to keep reviewing this public repository.
> 
> **Next included review available in 5 minutes.**
> 
> [Check out review usage here](https://app.coderabbit.ai/dashboard/review-capacity?orgId=0b20bd7d-0a87-4a0b-9360-a3dc3b53d982).
> 
> <details>
> <summary><strong>View limit details</strong></summary>
> <dl>
> <dd>
> <br>
> 
> **Limit details:** You’ve used the included review currently available.
> 
> [Learn how review limits work](https://docs.coderabbit.ai/management/rate-limits).
> 
> **Review configuration:**
> 
> <details>
> <summary><strong><picture><source media="(prefers-color-scheme: dark)" srcset="https://storage.googleapis.com/coderabbit_public_assets/review-comment-icons-v1/cog-dark.svg"><img src="https://storage.googleapis.com/coderabbit_public_assets/review-comment-icons-v1/cog.svg" width="16" height="16" align="absmiddle" alt=""></picture> Run configuration</strong></summary>
> <dl>
> <dd>
> <br>
> 
> - **Source mode**: Auto
> - **Repository**: Unavailable
> - **Branch**: Unavailable
> - **File**: No configuration file from this repository applied
> - **Commit**: Unavailable
> - **Layers**: Organization UI
> - **Review profile**: CHILL
> - **Plan**: Advanced
> - **Run ID**: `2e66c66c-9554-4993-9ddd-3423f22b40f2`
> 
> </dd>
> </dl>
> </details>
> 
> <details>
> <summary><strong><picture><source media="(prefers-color-scheme: dark)" srcset="https://storage.googleapis.com/coderabbit_public_assets/review-comment-icons-v1/git-commit-horizontal-dark.svg"><img src="https://storage.googleapis.com/coderabbit_public_assets/review-comment-icons-v1/git-commit-horizontal.svg" width="16" height="16" align="absmiddle" alt=""></picture> Commits</strong></summary>
> <dl>
> <dd>
> <br>
> 
> Reviewing files that changed from the base of the PR and between acf53e5a7afa78b86e3a4b1db38b585a4910a26e and 75605a4de311518e69b22e936601dd03148deef2.
> 
> </dd>
> </dl>
> </details>
> 
> <details>
> <summary><strong><picture><source media="(prefers-color-scheme: dark)" srcset="https://storage.googleapis.com/coderabbit_public_assets/review-comment-icons-v1/file-plus-corner-dark.svg"><img src="https://storage.googleapis.com/coderabbit_public_assets/review-comment-icons-v1/file-plus-corner.svg" width="16" height="16" align="absmiddle" alt=""></picture> Files selected for processing: 34</strong></summary>
> <dl>
> <dd>
> <br>
> 
> * `.specify/specs/002-antigravity-plugin-port/call-site-map.md`
> * `.specify/specs/002-antigravity-plugin-port/contracts/agy-cli-usage.md`
> * `.specify/specs/002-antigravity-plugin-port/contracts/companion-cli.md`
> * `.specify/specs/002-antigravity-plugin-port/research.md`
> * `.specify/specs/002-antigravity-plugin-port/review.html`
> * `.specify/specs/002-antigravity-plugin-port/spec.md`
> * `.specify/specs/002-antigravity-plugin-port/tasks.md`
> * `README.md`
> * `UPSTREAM.md`
> * `docs/configuration.md`
> * `docs/operations.md`
> * `plugins/antigravity/CHANGELOG.md`
> * `plugins/antigravity/NOTICE`
> * `plugins/antigravity/agents/antigravity-rescue.md`
> * `plugins/antigravity/commands/cancel.md`
> * `plugins/antigravity/commands/rescue.md`
> * `plugins/antigravity/commands/result.md`
> * `plugins/antigravity/commands/status.md`
> * `plugins/antigravity/scripts/antigravity-companion.mjs`
> * `plugins/antigravity/scripts/lib/antigravity.mjs`
> * `plugins/antigravity/scripts/lib/job-control.mjs`
> * `plugins/antigravity/scripts/lib/render.mjs`
> * `plugins/antigravity/scripts/lib/state.mjs`
> * `plugins/antigravity/skills/antigravity-cli-runtime/SKILL.md`
> * `plugins/antigravity/skills/gpt-5-4-prompting/SKILL.md`
> * `plugins/antigravity/skills/gpt-5-4-prompting/references/antigravity-prompt-antipatterns.md`
> * `plugins/antigravity/skills/gpt-5-4-prompting/references/antigravity-prompt-recipes.md`
> * `plugins/antigravity/skills/gpt-5-4-prompting/references/prompt-blocks.md`
> * `tests/agy-helpers.mjs`
> * `tests/commands.test.mjs`
> * `tests/runtime-jobs.test.mjs`
> * `tests/runtime-review.test.mjs`
> * `tests/runtime-task.test.mjs`
> * `tests/runtime.test.mjs`
> 
> </dd>
> </dl>
> </details>
> 
> </dd>
> </dl>
> </details>

<!-- end of auto-generated comment: rate limited by coderabbit.ai -->

<!-- tips_start -->



Thanks for using [CodeRabbit](https://coderabbit.ai?utm_source=oss&utm_medium=github&utm_campaign=tmathura/antigravity-plugin-cc&utm_content=21)! It's free for OSS, and your support helps us grow. If you like it, consider giving us a shout-out.

<details>
<summary><strong>Share</strong></summary>
<dl>
<dd>
<br>

- [X](https://twitter.com/intent/tweet?text=I%20just%20used%20%40coderabbitai%20for%20my%20code%20review%2C%20and%20it%27s%20fantastic%21%20It%27s%20free%20for%20OSS%20and%20offers%20a%20free%20trial%20for%20the%20proprietary%20code.%20Check%20it%20out%3A&url=https%3A//coderabbit.ai)
- [Mastodon](https://mastodon.social/share?text=I%20just%20used%20%40coderabbitai%20for%20my%20code%20review%2C%20and%20it%27s%20fantastic%21%20It%27s%20free%20for%20OSS%20and%20offers%20a%20free%20trial%20for%20the%20proprietary%20code.%20Check%20it%20out%3A%20https%3A%2F%2Fcoderabbit.ai)
- [Reddit](https://www.reddit.com/submit?title=Great%20tool%20for%20code%20review%20-%20CodeRabbit&text=I%20just%20used%20CodeRabbit%20for%20my%20code%20review%2C%20and%20it%27s%20fantastic%21%20It%27s%20free%20for%20OSS%20and%20offers%20a%20free%20trial%20for%20proprietary%20code.%20Check%20it%20out%3A%20https%3A//coderabbit.ai)
- [LinkedIn](https://www.linkedin.com/sharing/share-offsite/?url=https%3A%2F%2Fcoderabbit.ai&mini=true&title=Great%20tool%20for%20code%20review%20-%20CodeRabbit&summary=I%20just%20used%20CodeRabbit%20for%20my%20code%20review%2C%20and%20it%27s%20fantastic%21%20It%27s%20free%20for%20OSS%20and%20offers%20a%20free%20trial%20for%20proprietary%20code)

</dd>
</dl>
</details>

<!-- tips_end -->

***

**Review (COMMENTED, on commit `75605a4de311518e69b22e936601dd03148deef2`)** by `copilot-pull-request-reviewer[bot]`, 2026-12-23T01:24:35Z, https://github.com/tmathura/antigravity-plugin-cc/pull/21#pullrequestreview-6471609058

<!-- ccr-overview-v2 -->

### 🟡 Changes recommended

The rescue flow offers an older completed task while another task is active or has a pending stop, presenting a continuation option that the runtime rejects.

<details open>
<summary><strong>1 open issue</strong></summary>

- <picture><source media="(prefers-color-scheme: dark)" srcset="https://github.githubassets.com/static/images/icons/copilot-code-review/medium-v2-dark.svg"><source media="(prefers-color-scheme: light)" srcset="https://github.githubassets.com/static/images/icons/copilot-code-review/medium-v2-light.svg"><img src="https://github.githubassets.com/static/images/icons/copilot-code-review/medium-v2-light.png" alt="Medium severity" width="62" height="18" align="texttop"></picture> [Hide stale tasks while session has active work or a pending stop](https://github.com/tmathura/antigravity-plugin-cc/pull/21#discussion_r5026347616) · New
</details>

<details>
<summary><strong>What changed in this PR</strong></summary>

Adds task delegation and background job management to the Antigravity plugin, extending its existing review runtime.

**Changes:**
- Adds rescue, status, result and cancel commands, plus a rescue subagent.
- Implements task permissions, resume, background workers and cancellation.
- Adds tests, prompting guidance and operational documentation.

| File | Description |
| ---- | ----------- |
| `UPSTREAM.md` | Records completed task and job ports. |
| `tests/​runtime.test.mjs` | Updates test-location comments. |
| `tests/​runtime-task.test.mjs` | Covers permissions, prompts and resume. |
| `tests/​runtime-review.test.mjs` | Reuses shared runtime helpers. |
| `tests/​runtime-jobs.test.mjs` | Covers workers, cancellation and damaged state. |
| `tests/​commands.test.mjs` | Checks command and subagent contracts. |
| `tests/​agy-helpers.mjs` | Shares runtime test helpers. |
| `README.md` | Documents capabilities and upstream differences. |
| `plugins/​antigravity/​skills/​gpt-5-4-prompting/​SKILL.md` | Adds prompt-composition guidance. |
| `plugins/​antigravity/​skills/​gpt-5-4-prompting/​references/​prompt-blocks.md` | Provides reusable prompt blocks. |
| `plugins/​antigravity/​skills/​gpt-5-4-prompting/​references/​antigravity-prompt-recipes.md` | Provides task prompt templates. |
| `plugins/​antigravity/​skills/​gpt-5-4-prompting/​references/​antigravity-prompt-antipatterns.md` | Documents prompting pitfalls. |
| `plugins/​antigravity/​skills/​antigravity-cli-runtime/​SKILL.md` | Clarifies task argument placement. |
| `plugins/​antigravity/​scripts/​lib/​state.mjs` | Adds cleanup and strict job listing. |
| `plugins/​antigravity/​scripts/​lib/​render.mjs` | Shows actions for pending stops. |
| `plugins/​antigravity/​scripts/​lib/​job-control.mjs` | Resolves logs safely and includes pending stops. |
| `plugins/​antigravity/​scripts/​lib/​antigravity.mjs` | Adds task profiles, preflight checks and resume. |
| `plugins/​antigravity/​scripts/​antigravity-companion.mjs` | Implements task execution and job commands. |
| `plugins/​antigravity/​NOTICE` | Attributes ported files. |
| `plugins/​antigravity/​commands/​status.md` | Exposes job status. |
| `plugins/​antigravity/​commands/​result.md` | Exposes stored results. |
| `plugins/​antigravity/​commands/​rescue.md` | Routes tasks to the rescue subagent. |
| `plugins/​antigravity/​commands/​cancel.md` | Exposes job cancellation. |
| `plugins/​antigravity/​CHANGELOG.md` | Lists new commands. |
| `plugins/​antigravity/​agents/​antigravity-rescue.md` | Defines rescue forwarding behavior. |
| `docs/​operations.md` | Documents job lifecycle and maintenance. |
| `docs/​configuration.md` | Updates availability and operations links. |
| `.specify/​specs/​002-antigravity-plugin-port/​tasks.md` | Records Phase 6 completion. |
| `.specify/​specs/​002-antigravity-plugin-port/​spec.md` | Clarifies task and job behavior. |
| `.specify/​specs/​002-antigravity-plugin-port/​research.md` | Records working-folder prompt requirements. |
| `.specify/​specs/​002-antigravity-plugin-port/​contracts/​companion-cli.md` | Updates parsing and job-command contracts. |
| `.specify/​specs/​002-antigravity-plugin-port/​contracts/​agy-cli-usage.md` | Documents working-folder prompt augmentation. |
| `.specify/​specs/​002-antigravity-plugin-port/​call-site-map.md` | Records task and job test locations. |
| `.specify/​specs/​002-antigravity-plugin-port/​review.html` | This file's changes may not have been reviewed. |
</details>

<sub>Review effort: Balanced</sub>

***

**Review (COMMENTED, on commit `75605a4de311518e69b22e936601dd03148deef2`)** by `tmathura`, 2026-12-23T01:32:30Z, https://github.com/tmathura/antigravity-plugin-cc/pull/21#pullrequestreview-6471677625

_(empty)_

***

**Review thread on `plugins/antigravity/scripts/antigravity-companion.mjs` line 1059 (resolved)** by `copilot-pull-request-reviewer`, 2026-12-23T01:24:35Z, https://github.com/tmathura/antigravity-plugin-cc/pull/21#discussion_r5026347616

With an older completed task and a newer queued or running task in the same session, this reports `available: true` for the older task; a pending stop causes the same problem. `/antigravity:rescue` then offers “Continue current Antigravity thread”, but `resolveLatestTrackedTaskThread` rejects that choice. Suppress the candidate while any non-gate task in this session is active or has a pending stop, matching the runtime's resume guard.

***

**Reply in the thread** by `tmathura`, 2026-12-23T01:32:30Z, https://github.com/tmathura/antigravity-plugin-cc/pull/21#discussion_r5026406894

Not changed. When a task still runs, choosing "Continue" stops with "Task <id> is still running. Use /antigravity:status before continuing it.", so nothing is lost and the user sees what to do. codex-plugin-cc and copilot-plugin-cc do the same, and this port keeps their behaviour.
