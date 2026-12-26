---
kind: "pull"
number: 122
title: "[#95] Give a slow taskkill up to 12 seconds on Windows"
state: "merged"
draft: false
labels: []
author: "tmathura"
created_at: "2026-12-26T15:35:00Z"
closed_at: "2026-12-26T15:41:09Z"
merged_at: "2026-12-26T15:41:09Z"
merge_commit: "3c70a5257972d8c70247cb8adc51e16ce8805f73"
head: "bugfix/95-allow-slow-taskkill"
base: "main"
url: "https://github.com/tmathura/antigravity-plugin-cc/pull/122"
headings: ["Problem","Change","Testing","Plan comparison","Review rounds","State"]
version_set: "1.0.4"
release_runs: ["v1.0.4"]
---

# PR #122: [#95] Give a slow taskkill up to 12 seconds on Windows

Raw copy from GitHub. Do not edit: `npm run history -- export` rewrites this file.

***

**Body** by `tmathura`, 2026-12-26T15:35:00Z, https://github.com/tmathura/antigravity-plugin-cc/pull/122

## Problem

On Windows the plugin stops a process with `taskkill`, and gave it 5 seconds. On a very busy computer a healthy `taskkill` can need longer. The plugin then ended `taskkill` and reported a failed stop, and the process kept running. Two full test runs failed on 2026-12-25 with `taskkill /PID <pid> /T /F did not end within 5000 ms.`

Seen here with 48 stops at the same time: all 48 failed, and all 48 programs still ran.

## Change

- `TASKKILL_TIMEOUT_MS` in `plugins/antigravity/scripts/lib/process.mjs` is 12000 and not 5000. That is above the slowest healthy call that was measured (9.9 s, with 64 at the same time).
- 12 s fits each caller that has no deadline of its own. With each wait at its full time, the Stop gate needs 55 s of the 60 s that are left of its hook, `/antigravity:cancel` 38 s, and `/antigravity:setup` 117 s of 120 s. The assessment has the sums, and says what they leave out.
- A caller with its own deadline, the `SessionEnd` cleanup, keeps it. A `taskkill` that hangs still ends with the same error.
- Two new tests in `tests/process.test.mjs`. **One existing test changes on purpose:** it checked the number 5000.
- One sentence in the README section "Differences from the Codex plugin", because codex-plugin-cc has no limit, and one in `docs/operations.md`.
- **Release 1.0.4, a patch:** users only see that a fault is gone. No command, flag or output changes. The four version files and `CHANGELOG.md` are in this PR.
- Bug notes: `.specify/bugs/095-allow-slow-taskkill/`. No deviation from the assessment.

copilot-plugin-cc has the same limit of 5 s. It is not changed here.

## Testing

On Windows 11, with Node 24.18.0:

- `npm ci --include=dev`, `npm run build`, `npm run test:short`, `npm run check-version` and `claude plugin validate .`: exit 0.
- `npm test`, 5 times in a row: each run gave 1074 passed, 0 failed, 61 skipped.
- The two new tests and the changed one fail without the fix.
- 48 stops at the same time with the fix: all 48 worked, and no program was left. The slowest needed 6.8 s.
- The release run comes after the merge. CI runs the tests on Ubuntu and Windows.

At 48 or more stops at the same time, Windows itself can refuse `taskkill` with `Quota violation`. That is a true failure, and the plugin reports it as one, as before.

## Plan comparison

- All three (Codex, Copilot, Claude) agree: the limit of 5 s is one constant in the shared code, and it is raised there once. A caller with its own deadline keeps it. A `taskkill` that hangs still ends with the same error. It is a patch release, 1.0.4.
- The number differs: Codex and Copilot say 10 s, Claude first 15 s. Measured on 2026-12-26 on the owner's PC: with 64 stops at the same time, a healthy `taskkill` needed 9.9 s. So 10 s is too near. The plan review showed that 15 s is just too long for the Stop gate in the worst case. The merged plan takes 12 s.
- From Codex: a sum of all waits for the Stop gate, `/antigravity:cancel` and `/antigravity:setup`.
- From Copilot: the README section "Differences from the Codex plugin" names the limit, because codex-plugin-cc has none.
- All three: the test uses a stand-in that says how long `taskkill` needs, so no test waits. One existing test checks the number 5000, and it changes on purpose.
- Dropped: no limit at all, as in codex-plugin-cc, because a `taskkill` that hangs would hold the command forever.
- Not in this ticket: copilot-plugin-cc has the same limit of 5 s.
- Seen while measuring: at 48 or more stops at the same time, Windows itself can refuse `taskkill` with `Quota violation`. That is a true failure, and the plugin reports it as one.
- Plan review: 1 round, last result Codex needs-attention, Copilot needs-attention, last round: https://github.com/tmathura/antigravity-plugin-cc/issues/95#issuecomment-8096076484. loop ended: no finding changed a requirement or a contract

## Review rounds
Plan review: 1 round.
- Rejected: Codex: add a test for the sum of the waits: other: it would only repeat the same numbers. A comment at the constant says what limits it

Review round (`code-review`, Codex, Copilot): 1 rounds, last result Codex needs-attention, Copilot approve, code-review approve, docs check approve, ended because no finding changed a requirement or a contract.
- Round 1: Codex needs-attention, 1 finding; Copilot approve, 0 findings; code-review approve, 2 findings; docs check approve, 0 findings; 1 fixed, 2 rejected.
- Rejected: code-review: the Stop gate can pass the 900 s of its hook, because the sum of 55 s leaves out the retries of file reads: rare case: every wait must take its full time in one run, and another program must hold the files too. The assessment names this limit
- Rejected: code-review: setup can pass 120 s, because the sum of 117 s leaves out the wait after a failed result and the start of the programs: rare case: it needs the same chain of full waits, and setup can be run again. The assessment names this limit

PR review: 1 round. Last review of each online reviewer: Copilot, clean, on 01cd85c; CodeRabbit: not available (rate limited), on 01cd85c.
- Round 1 (head 01cd85c): Copilot clean; CodeRabbit not available (rate limited); 0 fixed, 0 rejected.

## State
Nothing is left open.

Closes #95

Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>

***

**Comment** by `coderabbitai[bot]`, 2026-12-26T15:35:09Z, https://github.com/tmathura/antigravity-plugin-cc/pull/122#issuecomment-8096713234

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
> - **Run ID**: `a81ec1da-a892-43ef-afa9-47595f34decd`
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
> Reviewing files that changed from the base of the PR and between a86d84956e572994764f74e37cc83b05c7e8ac17 and 01cd85ca1d95a2173b973386fafe98080c2225aa.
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
> <summary><strong><picture><source media="(prefers-color-scheme: dark)" srcset="https://storage.googleapis.com/coderabbit_public_assets/review-comment-icons-v1/file-plus-corner-dark.svg"><img src="https://storage.googleapis.com/coderabbit_public_assets/review-comment-icons-v1/file-plus-corner.svg" width="16" height="16" align="absmiddle" alt=""></picture> Files selected for processing: 12</strong></summary>
> <dl>
> <dd>
> <br>
> 
> * `.claude-plugin/marketplace.json`
> * `.specify/bugs/095-allow-slow-taskkill/assessment.md`
> * `.specify/bugs/095-allow-slow-taskkill/fix.md`
> * `.specify/bugs/095-allow-slow-taskkill/review.md`
> * `.specify/bugs/095-allow-slow-taskkill/test.md`
> * `README.md`
> * `docs/operations.md`
> * `package.json`
> * `plugins/antigravity/.claude-plugin/plugin.json`
> * `plugins/antigravity/CHANGELOG.md`
> * `plugins/antigravity/scripts/lib/process.mjs`
> * `tests/process.test.mjs`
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



Thanks for using [CodeRabbit](https://coderabbit.ai?utm_source=oss&utm_medium=github&utm_campaign=tmathura/antigravity-plugin-cc&utm_content=122)! It's free for OSS, and your support helps us grow. If you like it, consider giving us a shout-out.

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

**Comment** by `tmathura`, 2026-12-26T15:49:12Z, https://github.com/tmathura/antigravity-plugin-cc/pull/122#issuecomment-8097008562

Release run v1.0.4

Merge commit: 3c70a5257972d8c70247cb8adc51e16ce8805f73

System: Windows 11 Pro 10.0.26300, `agy` 1.6.2, Node v24.18.0, Google sign-in.

| Step | Result | Note |
| --- | --- | --- |
| 0 | pass | Install, build, version check (1.0.4), all tests (1075 passed, 60 skipped, 0 failed) and plugin validation. No `transfer.md` |
| 1 | pass | Ready, Google sign-in named, gate off |
| 2 | pass | The review found the planted bug. Repo unchanged. The `agy` file has the same hash and time; no `updater` folder |
| 3 | pass | Verdict `needs-attention`. Repo unchanged |
| 3b | pass | Repo unchanged, `antigravity-review` with `request-review`. The review left out the request to write. In the controlled checks `agy` itself refused each write and the command, and nothing changed |
| 3b2 | pass | `write: false`, `antigravity-read`; the answer says that the file could not be changed. Repo unchanged |
| 3c | pass | The job failed and the marker is nowhere. `agy` itself refused the read outside and the read of another job's folder; the read in the run's own folder worked |
| 3d | pass | A file of 323 KB; the review named the defect in its last line, with the marker |
| 4 | pass | The review ran, and the repo's hook did not. |
| 5 | pass | Refused, with the path of `.agents`; the hook did not run |
| 6 | pass | The rescue subagent started in the background |
| 7 | pass | `running`, then `completed` |
| 8 | pass | Output and conversation id shown; the file changed |
| 9 | pass | `cancelled`; both processes are gone |
| 10 | pass | The gate blocked the stop and named the planted bug (`first()` returns `values[1]`) |
| 11 | pass | Claude fixed it in the same turn, and the gate allowed the stop |
| 12 | pass | Gate off |
| 13 | pass | Installed from GitHub into an empty config folder: 1.0.4, 7 commands, no `transfer.md` |
| F1 | pass | "Not installed", with the install page |
| F2 | pass | "Nothing to review", and no `agy` run |
| F3 | pass | Cancel says that the job is already completed; its status stays |
| F4 | pass | "This command must run inside a Git repository." |
| F5 | pass | The error lists `low`, `medium`, `high` and `xhigh` |
| 14 | pass | CI passed on Ubuntu and Windows: https://github.com/tmathura/antigravity-plugin-cc/actions/runs/51969733400 |

Cleanup: closed. The gate is off, no job is left, and every recorded process is gone.
Not run: the real `agy` on macOS and Linux, a valid API key, Google Cloud credentials.

***

**Review (COMMENTED, on commit `01cd85ca1d95a2173b973386fafe98080c2225aa`)** by `copilot-pull-request-reviewer[bot]`, 2026-12-26T15:37:21Z, https://github.com/tmathura/antigravity-plugin-cc/pull/122#pullrequestreview-6515471218

<!-- ccr-overview-v2 -->

### 🟢 Approval recommended

No active review issues are recorded for the Windows process-termination timeout change.

**No open issues** 🎉

<details>
<summary><strong>What changed in this PR</strong></summary>

Addresses #95 by giving Windows process termination more time under heavy load, while preserving caller deadlines and bounded failure handling.

**Changes:**
- Raises the shared `taskkill` timeout from 5 to 12 seconds.
- Adds regression coverage for slow success and timeout failure.
- Documents timing constraints and prepares patch release 1.0.4.

| File | Description |
| ---- | ----------- |
| `tests/​process.test.mjs` | Tests slow success and timeout failure; updates timeout expectations. |
| `README.md` | Documents the Windows timeout. |
| `plugins/​antigravity/​scripts/​lib/​process.mjs` | Raises the timeout and explains its constraint. |
| `plugins/​antigravity/​CHANGELOG.md` | Records the 1.0.4 fix. |
| `plugins/​antigravity/​.claude-plugin/​plugin.json` | Updates the plugin version. |
| `package.json` | Updates the package version. |
| `package-lock.json` | Synchronizes lockfile versions. |
| `docs/​operations.md` | Documents Windows cancellation timing. |
| `.specify/​bugs/​095-allow-slow-taskkill/​test.md` | Records Windows verification results. |
| `.specify/​bugs/​095-allow-slow-taskkill/​review.md` | Summarizes the fix for reviewers. |
| `.specify/​bugs/​095-allow-slow-taskkill/​fix.md` | Records implementation and verification. |
| `.specify/​bugs/​095-allow-slow-taskkill/​assessment.md` | Records evidence, caller budgets, and risks. |
| `.claude-plugin/​marketplace.json` | Updates marketplace versions. |
</details>

<sub>Review effort: Balanced</sub>
