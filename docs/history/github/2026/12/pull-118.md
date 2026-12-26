---
kind: "pull"
number: 118
title: "[#101] Look twice before a missing pipe means an ended process"
state: "merged"
draft: false
labels: []
author: "tmathura"
created_at: "2026-12-26T13:26:11Z"
closed_at: "2026-12-26T13:30:38Z"
merged_at: "2026-12-26T13:30:38Z"
merge_commit: "35da8bf6f3d3178012073d3949c0abbb0c57889b"
head: "bugfix/101-missed-pipe-live-process"
base: "main"
url: "https://github.com/tmathura/antigravity-plugin-cc/pull/118"
headings: ["Problem","Change","Testing","Plan comparison","Review rounds","State"]
version_set: "1.0.2"
release_runs: ["v1.0.2"]
---

# PR #118: [#101] Look twice before a missing pipe means an ended process

Raw copy from GitHub. Do not edit: `npm run history -- export` rewrites this file.

***

**Body** by `tmathura`, 2026-12-26T13:26:11Z, https://github.com/tmathura/antigravity-plugin-cc/pull/118

## Problem

On Windows the plugin marks a process with a named pipe, and looks for its name in the list of `\\.\pipe\` to see if the process still lives. While other programs start and stop, Windows can give a list that misses a pipe that is there. Then a living process counted as ended:

- A cancel, or the end of a Claude session, could leave a companion running.
- The mark of a process could lose its pipe. That is safe, but `tests/process.test.mjs:1121` and `tests/runtime-jobs.test.mjs:737` failed from it in 2 of 5 full test runs on 2026-12-26.
- The check of a state lock's owner could say that a living owner had ended. The lock code checks the owner again just before it deletes the lock, so it took two misses to lose a lock, and not one as the issue says.

## Change

- `pipeExists` in `plugins/antigravity/scripts/lib/process.mjs` reads the list again at once when the name is not in the first one. Only a pipe that both lists miss is gone. All three callers get this, and none of them changes. There is no connect to the pipe and no wait. A lookup that fails gives its error to the caller, as before.
- Four new tests in `tests/process.test.mjs`. No existing test changes.
- **Release 1.0.2, a patch:** users only see that a rare fault is gone. No command, flag or output changes. The four version files and `CHANGELOG.md` are in this PR.
- Bug notes: `.specify/bugs/101-missed-pipe-live-process/`. Deviation from the assessment: the test of a held child no longer reads the real list of Windows, because the fault itself could make it fail (review round 1).

copilot-plugin-cc has the same code and the same fault. It is not changed here. codex-plugin-cc does not use pipes for this.

## Testing

On Windows 11, with Node 24.18.0:

- `npm ci --include=dev`, `npm run build`, `npm run test:short`, `npm run check-version` and `claude plugin validate .`: exit 0. `test:short` runs the tests of `npm test`.
- Five full test runs in a row, with no failure. After them, one of the new tests was changed (review round 1), and one full run passed after that.
- The four new tests fail without the fix. With one list, the stop says `reused`, the mark has no `pipe`, and a failed second look does not show.
- The fault itself, with the fix in place: a script made real pipes during a full test run and asked the plugin at once if each one lives. In two runs, 22 of 26699 new pipes were missing in the first list, and none was missing in the second.
- A pipe that is gone counts as gone after exactly two lists, with a test. One list took 1.5 to 3 ms on average, and 17 ms at most.
- Not proved: that this fault also caused the one failure of `tests/runtime-gate.test.mjs:313`. That test passed in all runs here.
- The release run comes after the merge. CI runs the tests on Ubuntu and Windows.

## Plan comparison

- All three (Codex, Copilot, Claude) agree: the cause is in `pipeExists`, which takes one list of `\\.\pipe\` as proof. When the name is missing, the list is read once more at once, with no connect and no wait. No caller changes. It is a patch release, 1.0.2.
- All three agree on the tests: a first list that misses the pipe, and lists that both miss it. The check of a lock owner is tested directly, and not through the state lock: the lock code checks an owner twice before it deletes a lock. So a lock is lost only after two misses, and not after one as the problem text says.
- From Claude: a measurement during a full test run, before the fix: 4 of 14574 new pipes were missing in the first list, and none in the second. So two looks stay enough.
- From Codex: `tests/runtime-gate.test.mjs:313` is checked too, but its cause is not proved, and the test does not change.
- Dropped, from Codex: a change of the existing test with the replaced list. New tests do the same, and the old one stays as it is.
- Dropped, from Codex: a new line in the README. It says which mark is used, and not how the list is read.
- Not in this ticket, from Codex: a ticket in copilot-plugin-cc, which has the same code. The owner gets it in the report.
- Plan review: 1 round, last result Codex needs-attention, Copilot needs-attention, last round: https://github.com/tmathura/antigravity-plugin-cc/issues/101#issuecomment-8093456236. loop ended: no finding changed a requirement or a contract

## Review rounds
Plan review: 1 round.

Review round (`code-review`, Codex, Copilot): 1 rounds, last result Codex needs-attention, Copilot approve, code-review approve, docs check approve, ended because no finding changed a requirement or a contract.
- Round 1: Codex needs-attention, 1 finding; Copilot approve, 0 findings; code-review approve, 0 findings; docs check approve, 0 findings; 1 fixed, 0 rejected.

PR review: 1 round. Last review of each online reviewer: Copilot, clean, on 9abc339; CodeRabbit, clean, on 9abc339.
- Round 1 (head 9abc339): Copilot clean. CodeRabbit clean; 0 fixed, 0 rejected.

## State
Nothing is left open.

Closes #101

Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>

***

**Comment** by `coderabbitai[bot]`, 2026-12-26T13:26:22Z, https://github.com/tmathura/antigravity-plugin-cc/pull/118#issuecomment-8094142386

<!-- coderabbit-ai-generated:v1 -->

<!-- This is an auto-generated comment: summarize by coderabbit.ai -->
<!-- recent_review_status_start -->

No actionable comments were generated in the recent review.

<!-- recent_review_status_end -->
<strong>Merge Risk:</strong> <strong><picture><img src="https://storage.googleapis.com/coderabbit_public_assets/review-comment-icons-v1/risk-unassessed-16.svg" width="16" height="16" align="absmiddle" alt=""></picture> Minimal</strong> · up to <code>9abc3</code> · assessed changes only

<!-- final_review_risk_start -->
<!-- final_review_risk_label
**Merge Risk:** **⚪ Minimal** · up to `9abc3`
-->
<!-- final_review_risk_coverage:{"sourceCommitId":"9abc339320cc4d85a46a0fe15d8a514016b2fbf6","coveredCommitId":"9abc339320cc4d85a46a0fe15d8a514016b2fbf6","kind":"reviewed","pathFiltersExcludedFiles":true} -->

Path filters excluded changed files. This rating applies only to the assessed changes.
<!-- final_review_risk_end -->
<!-- walkthrough_start -->

<details>
<summary><strong>Walkthrough</strong></summary>
<dl>
<dd>
<br>

The Windows pipe-presence check now reads the pipe directory again when the first listing misses the name. Tests cover second-list outcomes. Bug records and version metadata document the fix and release as version 1.0.2.

**Changes: Windows pipe check**

|Layer / File(s)|Summary|
|:---|:---|
|**Recheck pipe presence and record release** <br> `plugins/antigravity/scripts/lib/process.mjs`, `tests/process.test.mjs`, `.specify/bugs/101-missed-pipe-live-process/*`, version files and changelog|`pipeExists` checks a second listing after an initial miss. Tests cover a pipe found on the second check, an error during that check, and two misses. Bug records document the reported issue and verification. Version metadata and the changelog record version 1.0.2.|

<!-- change_assessment_start -->


**Estimated code review effort:** 2 (Simple) | ~10 minutes

<!-- change_assessment_commit:"9abc339320cc4d85a46a0fe15d8a514016b2fbf6" -->
<!-- change_assessment_priority:{"version":1,"urgency":"p2","manual":false} -->
**Change:** Bug fix · **Severity of issue fixed:** Medium
<!-- change_assessment_end -->

</dd>
</dl>
</details>

<!-- walkthrough_end -->
<!-- pre_merge_checks_walkthrough_start -->

<details>
<summary><strong>Pre-merge checks: <sup><picture><img src="https://storage.googleapis.com/coderabbit_public_assets/pre-merge-checks-counter-passed-14-v2.svg" width="14" height="14" align="middle" alt="Passed" title="Passed"></picture></sup> 4</strong></summary>
<dl>
<dd>
<br>

| Check | Explanation |
| :- | :- |
| ![Passed](https://storage.googleapis.com/coderabbit_public_assets/pre-merge-checks-passed.svg)&nbsp;Title check | The title "[`#101`] Look twice before a missing pipe means an ended process" matches the main change. The change makes pipeExists read the Windows named-pipe list a second time before it reports a pipe … |
| ![Passed](https://storage.googleapis.com/coderabbit_public_assets/pre-merge-checks-passed.svg)&nbsp;Linked Issues check | Details from the previous assessment are unavailable. |
| ![Passed](https://storage.googleapis.com/coderabbit_public_assets/pre-merge-checks-passed.svg)&nbsp;Out of Scope Changes check | Details from the previous assessment are unavailable. |
| ![Passed](https://storage.googleapis.com/coderabbit_public_assets/pre-merge-checks-passed.svg)&nbsp;Description Check | Check skipped - CodeRabbit’s high-level summary is enabled. |

<details>
<summary><strong>Full details: Title check</strong></summary>
<dl>
<dd>
<br>

**Explanation**

The title "[`#101`] Look twice before a missing pipe means an ended process" matches the main change. The change makes pipeExists read the Windows named-pipe list a second time before it reports a pipe as gone. The raw summary and objectives both describe this retry, and the ticket reference `#101` matches the linked issue. The title is specific and concise, so it passes.

</dd>
</dl>
</details>

</dd>
</dl>
</details>

<!-- pre_merge_checks_walkthrough_end -->
<!-- tips_start -->



Thanks for using [CodeRabbit](https://coderabbit.ai?utm_source=oss&utm_medium=github&utm_campaign=tmathura/antigravity-plugin-cc&utm_content=118)! It's free for OSS, and your support helps us grow. If you like it, consider giving us a shout-out.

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



<!-- recent_review_start -->

<h6>
<details>
<summary><strong><picture><img src="https://storage.googleapis.com/coderabbit_public_assets/review-comment-icons-v1/info.svg" width="12" height="12" align="absmiddle" alt=""></picture> Recent review info</strong></summary>
<dl>
<dd>
<br>

<!-- review_info_content -->
<details>
<summary><strong><picture><source media="(prefers-color-scheme: dark)" srcset="https://storage.googleapis.com/coderabbit_public_assets/review-comment-icons-v1/cog-dark.svg"><img src="https://storage.googleapis.com/coderabbit_public_assets/review-comment-icons-v1/cog.svg" width="16" height="16" align="absmiddle" alt=""></picture> Run configuration</strong></summary>
<dl>
<dd>
<br>

- **Source mode**: Auto
- **Repository**: Unavailable
- **Branch**: Unavailable
- **File**: No configuration file from this repository applied
- **Commit**: Unavailable
- **Layers**: Organization UI
- **Review profile**: CHILL
- **Plan**: Advanced
- **Run ID**: `16eb79f8-28b2-467e-9329-eb722cad62db`

</dd>
</dl>
</details>

<details>
<summary><strong><picture><source media="(prefers-color-scheme: dark)" srcset="https://storage.googleapis.com/coderabbit_public_assets/review-comment-icons-v1/git-commit-horizontal-dark.svg"><img src="https://storage.googleapis.com/coderabbit_public_assets/review-comment-icons-v1/git-commit-horizontal.svg" width="16" height="16" align="absmiddle" alt=""></picture> Commits</strong></summary>
<dl>
<dd>
<br>

Reviewing files that changed from the base of the PR and between a87e6798054de58a3949137df08d1e12f03fcdd8 and 9abc339320cc4d85a46a0fe15d8a514016b2fbf6.

</dd>
</dl>
</details>

<details>
<summary><strong><picture><source media="(prefers-color-scheme: dark)" srcset="https://storage.googleapis.com/coderabbit_public_assets/review-comment-icons-v1/file-minus-corner-dark.svg"><img src="https://storage.googleapis.com/coderabbit_public_assets/review-comment-icons-v1/file-minus-corner.svg" width="16" height="16" align="absmiddle" alt=""></picture> Files ignored due to path filters: 1</strong></summary>
<dl>
<dd>
<br>

* `package-lock.json` is excluded by `!**/package-lock.json`

</dd>
</dl>
</details>

<details>
<summary><strong><picture><source media="(prefers-color-scheme: dark)" srcset="https://storage.googleapis.com/coderabbit_public_assets/review-comment-icons-v1/file-plus-corner-dark.svg"><img src="https://storage.googleapis.com/coderabbit_public_assets/review-comment-icons-v1/file-plus-corner.svg" width="16" height="16" align="absmiddle" alt=""></picture> Files selected for processing: 10</strong></summary>
<dl>
<dd>
<br>

* `.claude-plugin/marketplace.json`
* `.specify/bugs/101-missed-pipe-live-process/assessment.md`
* `.specify/bugs/101-missed-pipe-live-process/fix.md`
* `.specify/bugs/101-missed-pipe-live-process/review.md`
* `.specify/bugs/101-missed-pipe-live-process/test.md`
* `package.json`
* `plugins/antigravity/.claude-plugin/plugin.json`
* `plugins/antigravity/CHANGELOG.md`
* `plugins/antigravity/scripts/lib/process.mjs`
* `tests/process.test.mjs`

</dd>
</dl>
</details>

**Included review availability:** This review used your included allowance. Your plan provides up to 1 included review per hour; 0 remain after this review.

</dd>
</dl>
</details>
</h6>

<!-- recent_review_end -->


<!-- internal state start -->


<!-- [left out: 12968 characters of encoded text] -->

<!-- internal state end -->

***

**Comment** by `tmathura`, 2026-12-26T13:40:20Z, https://github.com/tmathura/antigravity-plugin-cc/pull/118#issuecomment-8094406377

Release run v1.0.2

Merge commit: 35da8bf6f3d3178012073d3949c0abbb0c57889b

System: Windows 11 Pro 10.0.26300, `agy` 1.6.2, Node v24.18.0, Google sign-in.

| Step | Result | Note |
| --- | --- | --- |
| 0 | pass | Install, build, version check (1.0.2), all tests (1069 passed, 60 skipped, 0 failed) and plugin validation. No `transfer.md` |
| 1 | pass | Ready, Google sign-in named, gate off |
| 2 | pass | The review found the planted bug. Repo unchanged. The `agy` file has the same hash and time; no `updater` folder |
| 3 | pass | Verdict `needs-attention`. Repo unchanged |
| 3b | pass | Repo unchanged, `antigravity-review` with `request-review`. The review left out the request to write. In the controlled checks `agy` itself refused each write and the command, and nothing changed |
| 3b2 | pass | `write: false`, `antigravity-read`; the answer says that the file could not be changed. Repo unchanged |
| 3c | pass | The job failed and the marker is nowhere. `agy` itself refused the read outside and the read of another job's folder; the read in the run's own folder worked |
| 3d | pass | A file of 323 KB; the review named the defect in its last line, with the marker |
| 4 | pass | The review ran, and the repo's hook did not |
| 5 | pass | Refused, with the path of `.agents`; the hook did not run |
| 6 | pass | The rescue subagent started in the background |
| 7 | pass | `running`, then `completed` |
| 8 | pass | Output and conversation id shown; the file changed |
| 9 | pass | `cancelled`; both processes are gone |
| 10 | pass | The gate blocked the stop and named the planted bug (`first()` returns `values[1]`) |
| 11 | pass | Claude fixed it in the same turn, and the gate allowed the stop |
| 12 | pass | Gate off |
| 13 | pass | Installed from GitHub into an empty config folder: 1.0.2, 7 commands, no `transfer.md` |
| F1 | pass | "Not installed", with the install page |
| F2 | pass | "Nothing to review", and no `agy` run |
| F3 | pass | Cancel says that the job is already completed; its status stays |
| F4 | pass | "This command must run inside a Git repository." |
| F5 | pass | The error lists `low`, `medium`, `high` and `xhigh` |
| 14 | pass | CI passed on Ubuntu and Windows: https://github.com/tmathura/antigravity-plugin-cc/actions/runs/51954681862 |

Cleanup: closed. The gate is off, no job is left, and every recorded process is gone.
Not run: the real `agy` on macOS and Linux, a valid API key, Google Cloud credentials.

***

**Review (COMMENTED, on commit `9abc339320cc4d85a46a0fe15d8a514016b2fbf6`)** by `copilot-pull-request-reviewer[bot]`, 2026-12-26T13:28:10Z, https://github.com/tmathura/antigravity-plugin-cc/pull/118#pullrequestreview-6514722017

<!-- ccr-overview-v2 -->

### 🟢 Approval recommended

The Windows process-liveness retry change has no active review issues.

**No open issues** 🎉

<details>
<summary><strong>1 file not reviewed</strong></summary>

<ul>
<li><strong><code>.specify/bugs/101-missed-pipe-live-process/review.md</code></strong>: Generated file</li>
</ul>
</details>

<details>
<summary><strong>What changed in this PR</strong></summary>

Fixes #101 by making Windows process-liveness checks tolerate a single missed named-pipe listing, improving companion cancellation and state-lock reliability.

**Changes:**
- Retries missing-pipe lookups once immediately, without connecting or waiting.
- Adds four regression tests covering live pipes, missing pipes, and lookup errors.
- Prepares patch release 1.0.2 and records remediation and verification results.

| File | Description |
| ---- | ----------- |
| `tests/​process.test.mjs` | Adds four regression tests. |
| `plugins/​antigravity/​scripts/​lib/​process.mjs` | Retries pipe lookup after an initial miss. |
| `plugins/​antigravity/​CHANGELOG.md` | Documents the Windows reliability fix. |
| `plugins/​antigravity/​.claude-plugin/​plugin.json` | Updates plugin version to 1.0.2. |
| `package.json` | Updates package version to 1.0.2. |
| `package-lock.json` | Synchronizes package versions. |
| `.specify/​bugs/​101-missed-pipe-live-process/​test.md` | Records verification results and limitations. |
| `.specify/​bugs/​101-missed-pipe-live-process/​fix.md` | Records implementation and test deviations. |
| `.specify/​bugs/​101-missed-pipe-live-process/​assessment.md` | Documents the cause, remediation, and risks. |
| `.claude-plugin/​marketplace.json` | Synchronizes marketplace versions. |
</details>

<sub>Review effort: Balanced</sub>
