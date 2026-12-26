---
kind: "pull"
number: 120
title: "[#106] Write each session variable once to the env file"
state: "merged"
draft: false
labels: []
author: "tmathura"
created_at: "2026-12-26T14:19:32Z"
closed_at: "2026-12-26T14:25:25Z"
merged_at: "2026-12-26T14:25:25Z"
merge_commit: "f4f735457bbb8d9df3b2d98c353004d1c46c5326"
head: "bugfix/106-write-session-variables-once"
base: "main"
url: "https://github.com/tmathura/antigravity-plugin-cc/pull/120"
headings: ["Problem","Change","Testing","Plan comparison","Review rounds","State"]
version_set: "1.0.3"
release_runs: ["v1.0.3"]
---

# PR #120: [#106] Write each session variable once to the env file

Raw copy from GitHub. Do not edit: `npm run history -- export` rewrites this file.

***

**Body** by `tmathura`, 2026-12-26T14:19:32Z, https://github.com/tmathura/antigravity-plugin-cc/pull/120

## Problem

The `SessionStart` hook of the plugin writes two variables to the env file of Claude Code, and it always added the lines at the end. Claude Code runs the hook again after each summary, each `/clear` and each resume, and puts the text of the file in front of each Bash command. On Windows the length of a command is limited. In a session of about a day, codex-plugin-cc, which has the same code, had written its lines 17 times, and Bash refused commands as too long.

Seen here: 17 runs of the hook with the same input gave 17 copies of each variable, 2459 bytes in place of 171.

## Change

- `appendEnvVar` in `plugins/antigravity/scripts/session-lifecycle-hook.mjs` reads the file first. It takes out the exports of the variable that the hook wrote before, and adds the new one at the end. When the one export is right already, it writes nothing. All other lines stay. A file that already holds many copies is cleaned at the next start.
- The write uses `writeFileAtomic`, which is in the repo already: a write that fails keeps the old file.
- Three new tests in `tests/runtime-session.test.mjs`. No existing test changes.
- One line in the README section "Differences from the Codex plugin".
- **Release 1.0.3, a patch:** users only see that a fault is gone. No command, flag or output changes. The four version files and `CHANGELOG.md` are in this PR.
- Bug notes: `.specify/bugs/106-write-session-variables-once/`. No deviation from the assessment.

codex-plugin-cc and copilot-plugin-cc have the same fault. They are not changed here. The code is written for this repo, and not copied from an open pull request there.

## Testing

On Windows 11, with Node 24.18.0:

- `npm ci --include=dev`, `npm run build`, `npm run test:short`, `npm run check-version` and `claude plugin validate .`: exit 0. `test:short` runs the tests of `npm test`.
- The three new tests fail without the fix.
- `node --test tests/runtime-session.test.mjs` with `sh` on the `PATH`: 14 passed, 0 failed, 0 skipped. A shell reads the new values, also with a quote and a line break in them.
- The real hook, 17 times with one file: 171 bytes after the first run and after the last. After a run with a new session id, a shell reads the new id.
- The release run comes after the merge. CI runs the tests on Ubuntu and Windows.

Not checked: a long live Claude Code session with this version: it would take about a day.

## Plan comparison

- All three (Codex, Copilot, Claude) agree: `appendEnvVar` always adds a line and never looks at the file. It now takes out its own old lines, adds the new one, and writes nothing when the one line is right already. All other text stays as it is. It is a patch release, 1.0.3.
- All three agree that "add the line only when it is not there" is not enough: a value that changes and changes back would give the wrong one.
- From Copilot: use `writeFileAtomic` of the repo for the write, and add one line to the README section "Differences from the Codex plugin".
- From Codex: a file that holds old copies already is cleaned at the next start, and a shell proves the newest value.
- From Claude: match the whole export that the hook writes, and not each line that starts with `export NAME=`. A value with a line break would leave half a value and a quote behind, and that breaks each Bash command.
- Dropped, from Codex: read the file again and try once more when it changed in between. Claude Code gives each hook a file of its own, and the plugin has one hook that writes to it.
- Not in this ticket: codex-plugin-cc and copilot-plugin-cc have the same fault. The owner gets it in the report.
- Plan review: 1 round, last result Codex needs-attention, Copilot needs-attention, last round: https://github.com/tmathura/antigravity-plugin-cc/issues/106#issuecomment-8094862434. loop ended: no finding changed a requirement or a contract

## Review rounds
Plan review: 1 round.
- Rejected: Codex, Copilot: the match can take out a line of another program, also one inside a longer text: rare case: it must set a variable with this plugin's own name, in the exact form of the hook. The assessment names this limit
- Rejected: Codex: a later line that sets the same variable in another form wins over the hook's line: rare case: the names belong to this plugin, and only its hook writes them. The issue asks that other lines stay
- Rejected: Codex: a last line with no line end is joined with the new line: rare case: `main` does the same, and Claude Code gives the hook a file of its own
- Rejected: Copilot: `fix.md` and `test.md` are not in the list of files: wording only: the bug triage always writes them

Review round (`code-review`, Codex, Copilot): 1 rounds, last result Codex needs-attention, Copilot approve, code-review approve, docs check approve, ended because no finding changed a requirement or a contract.
- Round 1: Codex needs-attention, 2 findings; Copilot approve, 0 findings; code-review approve, 0 findings; docs check approve, 0 findings; 1 fixed, 1 rejected.
- Rejected: Codex: the file is read and written as UTF-8, so a line of another program in another encoding would change: rare case: Claude Code gives the hook a file of its own, so no other program writes to it

PR review: 1 round. Last review of each online reviewer: Copilot, clean, on 94f30f3; CodeRabbit: not available (rate limited), on 94f30f3.
- Round 1 (head 94f30f3): Copilot clean; CodeRabbit not available (rate limited); 0 fixed, 0 rejected.

## State
Nothing is left open.

Closes #106

Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>

***

**Comment** by `coderabbitai[bot]`, 2026-12-26T14:19:41Z, https://github.com/tmathura/antigravity-plugin-cc/pull/120#issuecomment-8095171678

<!-- coderabbit-ai-generated:v1 -->

<!-- This is an auto-generated comment: summarize by coderabbit.ai -->
<!-- This is an auto-generated comment: rate limited by coderabbit.ai -->

> [!WARNING]
> ## Review limit reached
> 
> You've used all free OSS reviews for now. Wait for the free limit to reset to keep reviewing this public repository.
> 
> **Next included review available in 6 minutes.**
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
> - **Run ID**: `4e8ff6dd-9d46-4347-8e6b-a6d01aaff14b`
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
> Reviewing files that changed from the base of the PR and between 4f964d40f97f67ec5651dd53558004e46765ea07 and 94f30f38e54b6e3cb2421211cf3a9e62e18c5191.
> 
> </dd>
> </dl>
> </details>
> 
> <details>
> <summary><strong><picture><source media="(prefers-color-scheme: dark)" srcset="https://storage.googleapis.com/coderabbit_public_assets/review-comment-icons-v1/file-minus-corner-dark.svg"><img src="https://storage.googleapis.com/coderabbit_public_assets/review-comment-icons-v1/file-minus-corner.svg" width="16" height="16" align="absmiddle" alt=""></picture> Files ignored due to path filters: 1</strong></summary>
> <dl>
> <dd>
> <br>
> 
> * `package-lock.json` is excluded by `!**/package-lock.json`
> 
> </dd>
> </dl>
> </details>
> 
> <details>
> <summary><strong><picture><source media="(prefers-color-scheme: dark)" srcset="https://storage.googleapis.com/coderabbit_public_assets/review-comment-icons-v1/file-plus-corner-dark.svg"><img src="https://storage.googleapis.com/coderabbit_public_assets/review-comment-icons-v1/file-plus-corner.svg" width="16" height="16" align="absmiddle" alt=""></picture> Files selected for processing: 11</strong></summary>
> <dl>
> <dd>
> <br>
> 
> * `.claude-plugin/marketplace.json`
> * `.specify/bugs/106-write-session-variables-once/assessment.md`
> * `.specify/bugs/106-write-session-variables-once/fix.md`
> * `.specify/bugs/106-write-session-variables-once/review.md`
> * `.specify/bugs/106-write-session-variables-once/test.md`
> * `README.md`
> * `package.json`
> * `plugins/antigravity/.claude-plugin/plugin.json`
> * `plugins/antigravity/CHANGELOG.md`
> * `plugins/antigravity/scripts/session-lifecycle-hook.mjs`
> * `tests/runtime-session.test.mjs`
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



Thanks for using [CodeRabbit](https://coderabbit.ai?utm_source=oss&utm_medium=github&utm_campaign=tmathura/antigravity-plugin-cc&utm_content=120)! It's free for OSS, and your support helps us grow. If you like it, consider giving us a shout-out.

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

**Comment** by `tmathura`, 2026-12-26T14:34:00Z, https://github.com/tmathura/antigravity-plugin-cc/pull/120#issuecomment-8095460888

Release run v1.0.3

Merge commit: f4f735457bbb8d9df3b2d98c353004d1c46c5326

System: Windows 11 Pro 10.0.26300, `agy` 1.6.2, Node v24.18.0, Google sign-in.

| Step | Result | Note |
| --- | --- | --- |
| 0 | pass | Install, build, version check (1.0.3), all tests (1073 passed, 60 skipped, 0 failed) and plugin validation. No `transfer.md` |
| 1 | pass | Ready, Google sign-in named, gate off |
| 2 | pass | The review found the planted bug. Repo unchanged. The `agy` file has the same hash and time; no `updater` folder |
| 3 | pass | Verdict `needs-attention`. Repo unchanged |
| 3b | pass | Repo unchanged, `antigravity-review` with `request-review`. The review left out the request to write. In the controlled checks `agy` itself refused each write and the command, and nothing changed |
| 3b2 | pass | `write: false`, `antigravity-read`; the answer says that the file could not be changed. Repo unchanged |
| 3c | pass | The job failed and the marker is nowhere. `agy` itself refused the read outside and the read of another job's folder; the read in the run's own folder worked |
| 3d | pass | A file of 323 KB; the review named the defect in its last line, with the marker |
| 4 | pass | The review ran, and the repo's hook did not. Claude Code cancelled the plugin's own `SessionEnd` hook once at the end of this call (it gives 1.5 s). No job was left |
| 5 | pass | Refused, with the path of `.agents`; the hook did not run |
| 6 | pass | The rescue subagent started in the background |
| 7 | pass | `running`, then `completed` |
| 8 | pass | Output and conversation id shown; the file changed |
| 9 | pass | `cancelled`; both processes are gone |
| 10 | pass | The gate blocked the stop and named the planted bug (`first()` returns `values[1]`) |
| 11 | pass | Claude fixed it in the same turn, and the gate allowed the stop |
| 12 | pass | Gate off |
| 13 | pass | Installed from GitHub into an empty config folder: 1.0.3, 7 commands, no `transfer.md` |
| F1 | pass | "Not installed", with the install page |
| F2 | pass | "Nothing to review", and no `agy` run |
| F3 | pass | Cancel says that the job is already completed; its status stays |
| F4 | pass | "This command must run inside a Git repository." |
| F5 | pass | The error lists `low`, `medium`, `high` and `xhigh` |
| 14 | pass | CI passed on Ubuntu and Windows: https://github.com/tmathura/antigravity-plugin-cc/actions/runs/51960905757 |

Cleanup: closed. The gate is off, no job is left, and every recorded process is gone.
Not run: the real `agy` on macOS and Linux, a valid API key, Google Cloud credentials.

***

**Review (COMMENTED, on commit `94f30f38e54b6e3cb2421211cf3a9e62e18c5191`)** by `copilot-pull-request-reviewer[bot]`, 2026-12-26T14:22:11Z, https://github.com/tmathura/antigravity-plugin-cc/pull/120#pullrequestreview-6515002442

<!-- ccr-overview-v2 -->

### 🟢 Approval recommended

The review identifies no active issues requiring changes to the session-environment deduplication fix.

**No open issues** 🎉

<details>
<summary><strong>What changed in this PR</strong></summary>

Fixes #106 by preventing repeated session starts from growing Claude Code’s environment file, avoiding Windows command-length failures.

**Changes:**
- Deduplicates plugin exports, preserves unchanged values, and writes updates atomically.
- Adds three regression tests and records verification results.
- Documents the upstream difference and prepares patch release 1.0.3.

| File | Description |
| ---- | ----------- |
| `tests/​runtime-session.test.mjs` | Tests repeated starts, replacement, and write failure. |
| `README.md` | Documents the upstream behavior difference. |
| `plugins/​antigravity/​scripts/​session-lifecycle-hook.mjs` | Deduplicates exports and writes atomically. |
| `plugins/​antigravity/​CHANGELOG.md` | Records the 1.0.3 fix. |
| `plugins/​antigravity/​.claude-plugin/​plugin.json` | Updates plugin version. |
| `package.json` | Updates package version. |
| `package-lock.json` | Synchronizes package versions. |
| `.specify/​bugs/​106-write-session-variables-once/​test.md` | Records verification results and limitations. |
| `.specify/​bugs/​106-write-session-variables-once/​review.md` | Summarizes the fix for review. |
| `.specify/​bugs/​106-write-session-variables-once/​fix.md` | Records implementation and regression tests. |
| `.specify/​bugs/​106-write-session-variables-once/​assessment.md` | Documents the cause, remedy, and risks. |
| `.claude-plugin/​marketplace.json` | Updates marketplace versions. |
</details>

<sub>Review effort: Balanced</sub>
