---
kind: "pull"
number: 75
title: "[#33] Keep the reviewers in one list with one file per reviewer"
state: "merged"
draft: false
labels: []
author: "tmathura"
created_at: "2026-12-25T00:00:35Z"
closed_at: "2026-12-25T00:06:30Z"
merged_at: "2026-12-25T00:06:30Z"
merge_commit: "2e6c660eb60dbf7813139894a4a98d331b6d1c2f"
head: "feature/33-reviewers-one-list-files"
base: "main"
url: "https://github.com/tmathura/antigravity-plugin-cc/pull/75"
headings: ["Problem","Change","Testing","Plan comparison","Review rounds"]
version_set: null
release_runs: []
---

# PR #75: [#33] Keep the reviewers in one list with one file per reviewer

Raw copy from GitHub. Do not edit: `npm run history -- export` rewrites this file.

***

**Body** by `tmathura`, 2026-12-25T00:00:35Z, https://github.com/tmathura/antigravity-plugin-cc/pull/75

## Problem

The local reviewers were named in many places: `REVIEW-LOOP.md`, `REFERENCE.md`, `workflow-manual`, `workflow-auto` and `docs/development.md`. The PR review loop mixed steps for all bot reviewers with steps for one of them. To add, change or remove a reviewer, you had to find and edit all of these, and nothing said how.

## Change

- `REFERENCE.md` has a new section "Reviewers". It has a table of local reviewers (Codex, Copilot CLI), a table of online reviewers (Copilot on GitHub, CodeRabbit), the steps to add or remove one, and an empty **Removed reviewers** list.
- Each reviewer has a file in `.claude/skills/workflow-common/reviewers/` with fixed sections. "Outside this file" lists the scripts, tests and docs that name it. The constitution keeps its reviewer names and is listed there.
- `REVIEW-LOOP.md` and `PR-REVIEW-LOOP.md` hold only shared rules. The PR review loop has a step each for request, wait and read (1 to 3). Its later steps go up by one, and each pointer follows.
- `workflow-auto`, `workflow-manual`, `workflow-pr`, `BUG-TRIAGE.md` and `docs/development.md` say "local reviewer" or "online reviewer".
- New text: how to recover a local review that reaches the Bash time limit, or whose output is lost after a summary.
- The after-compaction hook names the `reviewers/` files and that recovery. `tests/shared-settings.test.mjs` checks the new sentences; its old checks stay.
- New test `tests/reviewers.test.mjs`: each row is full and has its file, each file has a row, its sections in order, and only paths that exist.
- `poll-reviews.mjs`: only comments change.

The same four reviewers run as before. No plugin file changes, so this is not a release.

The text comes from the sister repo, tmathura/copilot-plugin-cc commit `40bdf4e` (its PR #236): `REFERENCE.md`, `REVIEW-LOOP.md`, `PR-REVIEW-LOOP.md`, the four `reviewers/*.md` files, `workflow-auto`, `workflow-manual`, `workflow-pr`, `BUG-TRIAGE.md`, `poll-reviews.mjs`, `docs/development.md`, `.claude/settings.json`, `tests/reviewers.test.mjs` and `tests/shared-settings.test.mjs`. Claude read them line by line. Its history export parts do not exist here and are left out. The section names are those of issue #33.

## Testing

Ran locally on Windows:

- `npm test`, each test file in its own process: 899 tests, 836 passed, 63 skipped, 0 failed.
- `npm run build`, `npm run check-version` and `claude plugin validate .`: passed.
- The new test fails, as it must, on an empty file cell, a removed row, a renamed section, an empty section and a wrong path.
- A script listed the words of the old files that are gone: only names, step numbers and pointers.
- Time limit check, with a limit of 12 seconds in place of 600: one `adversarial-review` call and one `task` call of each local reviewer. The Bash tool moved each of the four calls to the background, the job went on and completed, and `status <job-id> --wait` and `result <job-id>` gave the answer. So the job survives the limit.
- `grep -rniE 'codex|copilot|coderabbit'` over `.claude/skills/workflow-*`, `docs/development.md` and `CLAUDE.md`, without the "Reviewers" section, the reviewer files and `poll-reviews.mjs`. No hit names a reviewer as the tool that a step runs. What is left:

```text
all files                      names of repos: codex-plugin-cc (upstream), copilot-plugin-cc (sister repo)
BUG-TRIAGE.md, development.md  README section "Differences from the Codex plugin"
REFERENCE.md, development.md   the ruleset name "Protect main + Copilot review"
REFERENCE.md "Naming"          examples: "[#12] Poll for the Copilot review", copilot-review-polling
development.md                 codex.mjs to antigravity.mjs, and the text on the sister repo and its CLI
```

CI runs the tests on Ubuntu and Windows.

Not checked: the real limit of 600 seconds, and the cancel of a job that is still active after 30 minutes. No new workflow session was started with the new files.

## Plan comparison

- Planned blind: Codex and Copilot. No plan is missing.
- All plans agree on: translate the sister repo's change (tmathura/copilot-plugin-cc commit `40bdf4e`); two tables and the add and remove steps in `REFERENCE.md`; four files in `workflow-common/reviewers/`; request, wait and read as steps 1 to 3 of the PR review loop, with each pointer corrected; the constitution stays; `poll-reviews.mjs` keeps its behaviour; the hook and its test name the reviewer files; a new test for rows, files, sections and paths; not a release.
- Taken from Codex: test the time limit with a `task` call too, not only with `adversarial-review`; edit `workflow-pr`, `pr-and-merge.md` and `BUG-TRIAGE.md` as well.
- Different: both reviewers would test the full 600000 ms limit. Claude tests with a limit of 12 seconds, because the same step of the Bash tool acts at any limit. The PR says so.
- Different: Copilot leaves the comments of `poll-reviews.mjs` as they are if possible. They name the old "Bot reviewers" table, so they must change.
- Plan review (Codex and Copilot): 1 round, 8 findings, 5 applied. The recovery is tested for `task` and `adversarial-review` calls of both reviewers, with `status --wait` and `result`. `workflow-auto` is in the pointer sweep. Fixed counts ("both", "all three") go. The dropped request, `--no-copilot` and the rate-limit wait each have a named place. The test reads every table row, so a row with an empty cell fails. Rejected: Codex and Copilot: test the real 600000 ms limit: the same step of the Bash tool acts at any limit. Codex: ask the owner before the hook test changes: this issue asks for that change, and the old assertions stay. Copilot: assert the four exact rows: the test would be a second list of reviewers.

## Review rounds

Review round (`code-review`, `Codex`, `Copilot`): 3 rounds, last result `code-review` 2 findings, fixed; Codex needs-attention, 1 finding, fixed; Copilot approve; ended because no finding changed a requirement or a contract. Rejected findings:
- Copilot: no automated test for the recovery of a call at the time limit: the recovery is an instruction for the Bash tool, which a node test cannot drive; it was tested by hand.
- Codex: the recovery can accept a verdict some minutes after the 30-minute limit: the answer is still a valid review, and the limit only bounds the wait.
- code-review: a poll that ends while CodeRabbit is rate-limited can count as a timeout: `main` also excludes only the wait, and this ticket keeps the rules of `main`.
PR review: 1 round, Copilot: no open issues; CodeRabbit: no actionable comments. Rejected findings: none.

Closes #33

***

**Comment** by `coderabbitai[bot]`, 2026-12-25T00:00:44Z, https://github.com/tmathura/antigravity-plugin-cc/pull/75#issuecomment-8050195779

<!-- coderabbit-ai-generated:v1 -->

<!-- This is an auto-generated comment: summarize by coderabbit.ai -->
<!-- recent_review_status_start -->

No actionable comments were generated in the recent review.

<!-- recent_review_status_end -->
<strong>Merge Risk:</strong> <strong><picture><img src="https://storage.googleapis.com/coderabbit_public_assets/review-comment-icons-v1/risk-unassessed-16.svg" width="16" height="16" align="absmiddle" alt=""></picture> Minimal</strong> · up to <code>85829</code>

<!-- final_review_risk_start -->
<!-- final_review_risk_label
**Merge Risk:** **⚪ Minimal** · up to `85829`
-->
<!-- final_review_risk_coverage:{"sourceCommitId":"85829fb8ea98e81882d6050e6fa05f8a13138245","coveredCommitId":"85829fb8ea98e81882d6050e6fa05f8a13138245","kind":"reviewed"} -->

The change centralizes reviewer guidance and documents recovery without an established functional regression. Full-duration recovery and a fresh workflow session remain unverified, but no concrete merge-blocking risk is identified.
<!-- final_review_risk_end -->
<!-- walkthrough_start -->

<details>
<summary><strong>Walkthrough</strong></summary>
<dl>
<dd>
<br>

The change adds a central reviewer registry and four reviewer-specific guides. Shared review loops and workflow instructions now use local and online reviewer categories. The compact hook and tests include reviewer-file rereads and local-review recovery guidance.

**Changes: Reviewer workflow**

|Layer / File(s)|Summary|
|:---|:---|
|**Reviewer registry and validation** <br> `.claude/skills/workflow-common/REFERENCE.md`, `tests/reviewers.test.mjs`|The reference defines local and online reviewer tables, per-reviewer file requirements, and steps to add or remove reviewers. Tests check table rows, guide sections, and referenced paths.|
|**Reviewer-specific instructions** <br> `.claude/skills/workflow-common/reviewers/*.md`|Four guides document reviewer-specific readiness or request procedures, review calls or polling, result handling, skip records, and related files.|
|**Shared review loops and recovery** <br> `.claude/skills/workflow-common/REVIEW-LOOP.md`, `.claude/skills/workflow-common/PR-REVIEW-LOOP.md`, `.claude/skills/workflow-common/poll-reviews.mjs`, `.claude/settings.json`, `tests/shared-settings.test.mjs`|The shared loops use reviewer-specific instructions for calls, polling, recovery, findings, and completion. The compact hook directs workflow steps to reread reviewer files and recover in-progress local calls.|
|**Workflow entry points** <br> `.claude/skills/workflow-auto/SKILL.md`, `.claude/skills/workflow-common/BUG-TRIAGE.md`, `.claude/skills/workflow-manual/*`, `.claude/skills/workflow-pr/SKILL.md`, `docs/development.md`|Automated, manual, PR, triage, and development instructions refer to local or online reviewers rather than prescribing named reviewers for shared steps.|

<!-- change_assessment_start -->


**Estimated code review effort:** 3 (Moderate) | ~25 minutes

<!-- change_assessment_commit:"85829fb8ea98e81882d6050e6fa05f8a13138245" -->
<!-- change_assessment_priority:{"version":1,"urgency":"p3","manual":false} -->
**Change:** Other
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
| ![Passed](https://storage.googleapis.com/coderabbit_public_assets/pre-merge-checks-passed.svg)&nbsp;Title check | The title "[`#33`] Keep the reviewers in one list with one file per reviewer" matches the main change. The PR puts the reviewer list in REFERENCE.md and gives each reviewer its own file under reviewers/… |
| ![Passed](https://storage.googleapis.com/coderabbit_public_assets/pre-merge-checks-passed.svg)&nbsp;Linked Issues check | Details from the previous assessment are unavailable. |
| ![Passed](https://storage.googleapis.com/coderabbit_public_assets/pre-merge-checks-passed.svg)&nbsp;Out of Scope Changes check | Details from the previous assessment are unavailable. |
| ![Passed](https://storage.googleapis.com/coderabbit_public_assets/pre-merge-checks-passed.svg)&nbsp;Description Check | Check skipped - CodeRabbit’s high-level summary is enabled. |

<details>
<summary><strong>Full details: Title check</strong></summary>
<dl>
<dd>
<br>

**Explanation**

The title "[`#33`] Keep the reviewers in one list with one file per reviewer" matches the main change. The PR puts the reviewer list in REFERENCE.md and gives each reviewer its own file under reviewers/. Linked issue `#33` asks for the same structure. The title names the issue number and one main change, and it does not list files. It does not mention the recovery documentation or the shared loop rule changes, but the title does not need to cover every detail.

</dd>
</dl>
</details>

</dd>
</dl>
</details>

<!-- pre_merge_checks_walkthrough_end -->
<!-- tips_start -->



Thanks for using [CodeRabbit](https://coderabbit.ai?utm_source=oss&utm_medium=github&utm_campaign=tmathura/antigravity-plugin-cc&utm_content=75)! It's free for OSS, and your support helps us grow. If you like it, consider giving us a shout-out.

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
- **Run ID**: `4bfc3cde-03bc-45c4-ace9-46464cab62be`

</dd>
</dl>
</details>

<details>
<summary><strong><picture><source media="(prefers-color-scheme: dark)" srcset="https://storage.googleapis.com/coderabbit_public_assets/review-comment-icons-v1/git-commit-horizontal-dark.svg"><img src="https://storage.googleapis.com/coderabbit_public_assets/review-comment-icons-v1/git-commit-horizontal.svg" width="16" height="16" align="absmiddle" alt=""></picture> Commits</strong></summary>
<dl>
<dd>
<br>

Reviewing files that changed from the base of the PR and between fba069c8b0ae5d4785fe0e6c6f0254e63556f2ce and 85829fb8ea98e81882d6050e6fa05f8a13138245.

</dd>
</dl>
</details>

<details>
<summary><strong><picture><source media="(prefers-color-scheme: dark)" srcset="https://storage.googleapis.com/coderabbit_public_assets/review-comment-icons-v1/file-plus-corner-dark.svg"><img src="https://storage.googleapis.com/coderabbit_public_assets/review-comment-icons-v1/file-plus-corner.svg" width="16" height="16" align="absmiddle" alt=""></picture> Files selected for processing: 17</strong></summary>
<dl>
<dd>
<br>

* `.claude/settings.json`
* `.claude/skills/workflow-auto/SKILL.md`
* `.claude/skills/workflow-common/BUG-TRIAGE.md`
* `.claude/skills/workflow-common/PR-REVIEW-LOOP.md`
* `.claude/skills/workflow-common/REFERENCE.md`
* `.claude/skills/workflow-common/REVIEW-LOOP.md`
* `.claude/skills/workflow-common/poll-reviews.mjs`
* `.claude/skills/workflow-common/reviewers/coderabbit.md`
* `.claude/skills/workflow-common/reviewers/codex.md`
* `.claude/skills/workflow-common/reviewers/copilot-cli.md`
* `.claude/skills/workflow-common/reviewers/copilot-github.md`
* `.claude/skills/workflow-manual/SKILL.md`
* `.claude/skills/workflow-manual/pr-and-merge.md`
* `.claude/skills/workflow-pr/SKILL.md`
* `docs/development.md`
* `tests/reviewers.test.mjs`
* `tests/shared-settings.test.mjs`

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


<!-- [left out: 22576 characters of encoded text] -->

<!-- internal state end -->

***

**Review (COMMENTED, on commit `85829fb8ea98e81882d6050e6fa05f8a13138245`)** by `copilot-pull-request-reviewer[bot]`, 2026-12-25T00:03:32Z, https://github.com/tmathura/antigravity-plugin-cc/pull/75#pullrequestreview-6502227739

<!-- ccr-overview-v2 -->

### 🟢 Approval recommended

No active review issues are reported for the reviewer-configuration centralization.

**No open issues** 🎉

<details>
<summary><strong>What changed in this PR</strong></summary>

Centralizes reviewer configuration for the development workflow, addressing #33 without changing the four reviewers, plugin code, or polling behavior.

**Changes:**
- Adds one reviewer registry, individual reviewer files, and add/remove procedures.
- Separates shared review steps from reviewer-specific instructions and documents interrupted-review recovery.
- Updates compaction guidance and adds registry validation tests.

| File | Description |
| ---- | ----------- |
| `tests/​shared-settings.test.mjs` | Checks updated compaction guidance. |
| `tests/​reviewers.test.mjs` | Validates reviewer rows, sections, and paths. |
| `docs/​development.md` | References centralized reviewer instructions. |
| `.claude/​skills/​workflow-pr/​SKILL.md` | Updates reviewer terminology. |
| `.claude/​skills/​workflow-manual/​SKILL.md` | Uses shared local-review instructions. |
| `.claude/​skills/​workflow-manual/​pr-and-merge.md` | Uses online-reviewer terminology. |
| `.claude/​skills/​workflow-common/​reviewers/​copilot-github.md` | Documents GitHub Copilot requests and retries. |
| `.claude/​skills/​workflow-common/​reviewers/​copilot-cli.md` | Documents Copilot CLI calls and recovery. |
| `.claude/​skills/​workflow-common/​reviewers/​codex.md` | Documents Codex readiness, calls, and recovery. |
| `.claude/​skills/​workflow-common/​reviewers/​coderabbit.md` | Documents CodeRabbit review handling. |
| `.claude/​skills/​workflow-common/​REVIEW-LOOP.md` | Retains shared local-review rules. |
| `.claude/​skills/​workflow-common/​REFERENCE.md` | Adds reviewer registry and maintenance procedures. |
| `.claude/​skills/​workflow-common/​PR-REVIEW-LOOP.md` | Separates request, wait, and read steps. |
| `.claude/​skills/​workflow-common/​poll-reviews.mjs` | Updates comments only. |
| `.claude/​skills/​workflow-common/​BUG-TRIAGE.md` | References reviewer-specific instructions. |
| `.claude/​skills/​workflow-auto/​SKILL.md` | Uses registry-based reviewer guidance. |
| `.claude/​settings.json` | Adds reviewer-file and recovery reminders. |
</details>

<sub>Review effort: Balanced</sub>
