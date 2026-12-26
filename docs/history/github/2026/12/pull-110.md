---
kind: "pull"
number: 110
title: "[#55] Read the planning folder at session start"
state: "merged"
draft: false
labels: []
author: "tmathura"
created_at: "2026-12-26T07:00:11Z"
closed_at: "2026-12-26T07:05:39Z"
merged_at: "2026-12-26T07:05:39Z"
merge_commit: "505f3b15b5b4b347f5045fd206f5f57e66e18576"
head: "feature/55-read-planning-folder-at-start"
base: "main"
url: "https://github.com/tmathura/antigravity-plugin-cc/pull/110"
headings: ["Problem","Change","Testing","Plan comparison","Review rounds","State"]
version_set: null
release_runs: []
---

# PR #110: [#55] Read the planning folder at session start

Raw copy from GitHub. Do not edit: `npm run history -- export` rewrites this file.

***

**Body** by `tmathura`, 2026-12-26T07:00:11Z, https://github.com/tmathura/antigravity-plugin-cc/pull/110

## Problem

- The constitution says that every session reads the ticket's spec folder first, but no step did it.
- After a summary, the session went on with only what the summary says about the plan. The hook that runs after a summary named the workflow files, not the plan, and it does nothing for a session with no workflow.

## Change

Workflow and docs text, one hook text and its test. Not a release.

- `CLAUDE.md`, new part "Session start": on a ticket branch, a session reads the planning folder of the ticket before the work, at its start, when it enters the branch and after each summary, and says in one line what it read. The folder line of the issue decides the folder. The number of the branch finds it when there is no such line or folder, or when the issue cannot be read. In a bug folder, it reads `assessment.md` and `fix.md`. In a spec folder, it reads `spec.md` and the open tasks of `tasks.md`. Of a file over 25 KB, it reads the headings and the sections that the present step needs. With no such folder, it reads nothing more.
- `.claude/settings.json`: the hook after a summary points to this part first, for every session on such a branch. The `permissions` block did not change.
- `tests/shared-settings.test.mjs` checks both texts and their order.
- The constitution ("Implementation-to-Spec Consistency") says the same, with the limit for a large file. Version 2.3.0 to 2.4.0 (MINOR).
- `docs/development.md` points to the part.

No sister repo has this yet, so nothing is translated.

## Testing

- `npm ci --include=dev`, `npm run build`, `npm run test:short`, `npm run check-version` and `claude plugin validate .`: exit 0. `test:short` runs the tests of `npm test`.
- The changed test fails with the old texts (2 of 13 tests) and passes with the new ones. Its pointer check now also covers a pointer to `CLAUDE.md`.
- Tried with real `claude -p` sessions in a clone on the branch name of a merged bug ticket. This was before the review rounds, which made the choice of the folder more exact:
  - Asked to go on with the ticket, 4 of 4 fresh sessions read `assessment.md` and `fix.md`. The question asks for the plan too, so this is weak proof that the rule itself caused it.
  - After `/compact`, a session that got another small question read both files before its answer, and said so in one line.
  - A fresh session that got only a small question did not read the folder.
- Walked through by hand: a bug folder (24,530 bytes read), a bug folder with no `fix.md` yet, and no folder (nothing read). For the large spec of the port, 7,368 of 157,687 bytes are read, with the headings and the sections for one step.
- Not checked: whether each session follows the rule. It is an instruction, and nothing enforces it.

## Plan comparison

- All three (Codex, Copilot, Claude) agree: the rule is a short "Session start" part in `CLAUDE.md`; the folder comes from the folder line of the issue or from the number in the branch name; a bug reads `assessment.md` and `fix.md`, a spec reads `spec.md` and the open tasks; a file over 25 KB is read by its headings and the needed sections; no folder means no extra reading; the text of the compact hook and its test change; the constitution goes up by a MINOR; no script and no new hook.
- Codex and Claude: the hook text points to the rule in `CLAUDE.md`, and stands before the sentence that stops a session with no workflow. Copilot repeats the whole rule in the hook. Dropped, because two copies can differ later.
- From Codex: the constitution text names bug folders too. The proof uses both ways to find the folder.
- Plan review: 1 round, last result Codex needs-attention, Copilot needs-attention. Applied from both: early in a ticket some planning files are not there yet, so the session reads the ones that exist. Applied from Codex: the order after #48 is in the plan; the proof uses a real fresh session. Rejected: none. loop ended: no finding changed a requirement or a contract

## Review rounds
Review round (`code-review`, Codex, Copilot): 2 rounds, last result Codex needs-attention, Copilot approve, code-review needs-attention, docs check approve, ended because no finding changed a requirement or a contract.
- Round 1: Codex needs-attention, 1 finding; Copilot needs-attention, 1 finding; code-review needs-attention, 2 findings; docs check approve, 0 findings; 3 fixed, 1 rejected.
- Round 2: Codex needs-attention, 1 finding; Copilot approve, 0 findings; code-review needs-attention, 1 finding; docs check approve, 0 findings; 2 fixed, 1 rejected.
- Rejected: Copilot: the test does not check every sentence of the new part: by design: a test of each sentence only repeats the text; it checks the sentences that decide what is read
- Rejected: Codex: stop the ticket work until the issue can be read: rare case: the search by the number of the branch finds the folder without GitHub, and the session says what it read

PR review: 1 round. Last review of each online reviewer: Copilot, commented, on 66749af; CodeRabbit, review completed, on 66749af.
- Round 1 (head 66749af): Copilot 0 findings, CodeRabbit 0 findings; 0 fixed, 0 rejected.

## State
Nothing is left open.

Closes #55

Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>

***

**Comment** by `coderabbitai[bot]`, 2026-12-26T07:00:21Z, https://github.com/tmathura/antigravity-plugin-cc/pull/110#issuecomment-8087134222

<!-- coderabbit-ai-generated:v1 -->

<!-- This is an auto-generated comment: summarize by coderabbit.ai -->
<!-- recent_review_status_start -->

No actionable comments were generated in the recent review.

<!-- recent_review_status_end -->
<strong>Merge Risk:</strong> <strong><picture><img src="https://storage.googleapis.com/coderabbit_public_assets/review-comment-icons-v1/risk-unassessed-16.svg" width="16" height="16" align="absmiddle" alt=""></picture> Minimal</strong> · up to <code>66749</code>

<!-- final_review_risk_start -->
<!-- final_review_risk_label
**Merge Risk:** **⚪ Minimal** · up to `66749`
-->
<!-- final_review_risk_coverage:{"sourceCommitId":"66749afe5179161699a48a142f9e4d6dfabbbf61","coveredCommitId":"66749afe5179161699a48a142f9e4d6dfabbbf61","kind":"reviewed"} -->

Ticket-branch sessions now receive guidance to read the relevant planning files at startup and after summaries. The changes are limited to instructions, hook message text, documentation, and tests, with no concrete merge-blocking issue established.
<!-- final_review_risk_end -->
<!-- walkthrough_start -->

<details>
<summary><strong>Walkthrough</strong></summary>
<dl>
<dd>
<br>

Ticket-branch instructions now direct sessions to read the ticket’s planning folder at session start, on branch entry, and after summaries. The compact hook points to those instructions. The constitution, development documentation, and tests were updated to describe or check the rule.

**Changes: Ticket planning reads**

|Layer / File(s)|Summary|
|:---|:---|
|**Define planning-folder reads** <br> `.specify/memory/constitution.md`, `CLAUDE.md`, `docs/development.md`|`CLAUDE.md` and the constitution specify how sessions find the planning folder, which files to read, and how to handle large or missing files. Development documentation points to the session-start instructions.|
|**Direct the compact hook to session-start instructions** <br> `.claude/settings.json`, `CLAUDE.md`, `tests/shared-settings.test.mjs`|The compact hook points ticket-branch sessions to the planning-folder instructions. Tests check the hook text and order, and verify the instructions in `CLAUDE.md`.|

<!-- change_assessment_start -->


**Estimated code review effort:** 2 (Simple) | ~10 minutes

<!-- change_assessment_commit:"66749afe5179161699a48a142f9e4d6dfabbbf61" -->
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
| ![Passed](https://storage.googleapis.com/coderabbit_public_assets/pre-merge-checks-passed.svg)&nbsp;Title check | The title "[`#55`] Read the planning folder at session start" matches the main change. The PR adds a Session start rule to CLAUDE.md that tells ticket-branch sessions to read the ticket's planning folde… |
| ![Passed](https://storage.googleapis.com/coderabbit_public_assets/pre-merge-checks-passed.svg)&nbsp;Linked Issues check | Details from the previous assessment are unavailable. |
| ![Passed](https://storage.googleapis.com/coderabbit_public_assets/pre-merge-checks-passed.svg)&nbsp;Out of Scope Changes check | Details from the previous assessment are unavailable. |
| ![Passed](https://storage.googleapis.com/coderabbit_public_assets/pre-merge-checks-passed.svg)&nbsp;Description Check | Check skipped - CodeRabbit’s high-level summary is enabled. |

<details>
<summary><strong>Full details: Title check</strong></summary>
<dl>
<dd>
<br>

**Explanation**

The title "[`#55`] Read the planning folder at session start" matches the main change. The PR adds a Session start rule to CLAUDE.md that tells ticket-branch sessions to read the ticket's planning folder on branch entry, at session start, and after each summary. The constitution, the compact hook text, docs, and tests support that same change. The issue number prefix is a useful reference and the wording is specific.

</dd>
</dl>
</details>

</dd>
</dl>
</details>

<!-- pre_merge_checks_walkthrough_end -->
<!-- tips_start -->



Thanks for using [CodeRabbit](https://coderabbit.ai?utm_source=oss&utm_medium=github&utm_campaign=tmathura/antigravity-plugin-cc&utm_content=110)! It's free for OSS, and your support helps us grow. If you like it, consider giving us a shout-out.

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
- **Run ID**: `bad6768d-9790-480b-8b40-dbaadde7e826`

</dd>
</dl>
</details>

<details>
<summary><strong><picture><source media="(prefers-color-scheme: dark)" srcset="https://storage.googleapis.com/coderabbit_public_assets/review-comment-icons-v1/git-commit-horizontal-dark.svg"><img src="https://storage.googleapis.com/coderabbit_public_assets/review-comment-icons-v1/git-commit-horizontal.svg" width="16" height="16" align="absmiddle" alt=""></picture> Commits</strong></summary>
<dl>
<dd>
<br>

Reviewing files that changed from the base of the PR and between fbc44770e52065c34cee024b0f8f1bffb3af1d26 and 66749afe5179161699a48a142f9e4d6dfabbbf61.

</dd>
</dl>
</details>

<details>
<summary><strong><picture><source media="(prefers-color-scheme: dark)" srcset="https://storage.googleapis.com/coderabbit_public_assets/review-comment-icons-v1/file-plus-corner-dark.svg"><img src="https://storage.googleapis.com/coderabbit_public_assets/review-comment-icons-v1/file-plus-corner.svg" width="16" height="16" align="absmiddle" alt=""></picture> Files selected for processing: 5</strong></summary>
<dl>
<dd>
<br>

* `.claude/settings.json`
* `.specify/memory/constitution.md`
* `CLAUDE.md`
* `docs/development.md`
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


<!-- [left out: 10252 characters of encoded text] -->

<!-- internal state end -->

***

**Review (COMMENTED, on commit `66749afe5179161699a48a142f9e4d6dfabbbf61`)** by `copilot-pull-request-reviewer[bot]`, 2026-12-26T07:02:05Z, https://github.com/tmathura/antigravity-plugin-cc/pull/110#pullrequestreview-6513018405

<!-- ccr-overview-v2 -->

### 🟢 Approval recommended

No active review issues were identified for the planning-folder guidance and reminder updates.

**No open issues** 🎉

<details>
<summary><strong>What changed in this PR</strong></summary>

Adds planning-folder reading guidance so ticket sessions consult the plan at startup, on branch entry, and after summaries. This changes workflow instructions, not plugin runtime behavior.

**Changes:**
- Defines folder selection, required files, and limits for reading large files.
- Updates the compact hook and tests its reminder, ordering, and pointers.
- Aligns development guidance and raises the constitution version to 2.4.0.

| File | Description |
| ---- | ----------- |
| `tests/​shared-settings.test.mjs` | Checks guidance, hook ordering, and pointers. |
| `docs/​development.md` | Links to session-start guidance. |
| `CLAUDE.md` | Defines planning-folder reading rules. |
| `.specify/​memory/​constitution.md` | Aligns requirements and updates its version. |
| `.claude/​settings.json` | Adds the planning reminder after summaries. |
</details>

<sub>Review effort: Balanced</sub>
