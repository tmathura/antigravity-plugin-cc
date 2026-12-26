---
kind: "pull"
number: 68
title: "[#31] Split workflow-manual into step files"
state: "merged"
draft: false
labels: []
author: "tmathura"
created_at: "2026-12-24T08:41:51Z"
closed_at: "2026-12-24T08:51:52Z"
merged_at: "2026-12-24T08:51:52Z"
merge_commit: "2ec454a7d0cf4b40aea7c9230decd699d9442c11"
head: "feature/31-split-workflow-manual-files"
base: "main"
url: "https://github.com/tmathura/antigravity-plugin-cc/pull/68"
headings: ["Problem","Change","Testing","Plan comparison","Review rounds"]
version_set: null
release_runs: []
---

# PR #68: [#31] Split workflow-manual into step files

Raw copy from GitHub. Do not edit: `npm run history -- export` rewrites this file.

***

**Body** by `tmathura`, 2026-12-24T08:41:51Z, https://github.com/tmathura/antigravity-plugin-cc/pull/68

## Problem

`.claude/skills/workflow-manual/SKILL.md` is one file. A session loads all of it at the start of each run, and again after each summary of the conversation. Most runs do not need the text for a resume, for Spec Kit planning, or for the push and the merge at that point (#31).

## Change

- Three new files in `.claude/skills/workflow-manual/`, each read at the step that needs it:
  - `resume.md`: "Resume", for a ticket that has a branch;
  - `plan.md`: the Spec Kit and bug triage parts of Step 1;
  - `pr-and-merge.md`: Steps 8, 8b and 9, with the rule that both CI jobs must be listed and passed.
- `SKILL.md` keeps the input, the rules for when to ask, the short steps, and a stub for each moved part. The "Resume" stub also holds the search for the ticket's branch, because `resume.md` is read only when there is one.
- The moved text is unchanged apart from pointers. No rule changes.
- The file table in `REFERENCE.md`, `RELEASE.md`, `workflow-auto`, the after-compaction hook in `.claude/settings.json` and `docs/development.md` name the new files.

**Size of `SKILL.md`:** 20,780 bytes before, 11,902 bytes after. A fresh start in Claude plan mode loads only this file of the skill until Step 8.

**From the sister repo:** the layout, the stubs and the hook sentence follow tmathura/copilot-plugin-cc PR #232 (commit `9eb870c`): `.claude/settings.json`, and `SKILL.md`, `resume.md`, `plan.md` and `pr-and-merge.md` of `workflow-manual`, with `workflow-auto/SKILL.md`, `workflow-common/REFERENCE.md` and `workflow-common/RELEASE.md`. Claude read the changed lines of these files line by line. The moved text itself is this repo's own.

Not a release: nothing under `plugins/antigravity/` changes.

## Testing

Run locally on Windows:

- `npm run build`, `npm run check-version` and `claude plugin validate .` pass.
- All 24 test files pass in two parts: `runtime-session.test.mjs` alone, and then the other 23. The full `npm run test:short` failed twice, each time only in SessionEnd tests of `runtime-session.test.mjs`. The same file also fails in a full run on a clean `main` (`84b0ada`). #62 is the ticket for it.
- The hook test (`tests/shared-settings.test.mjs`) has new checks for the three files. Its old checks are unchanged.
- A line-by-line comparison of the old `SKILL.md` with the four files showed only pointers, headings, stubs and the head of each new file.

Not tested: a real resume, or a real Spec Kit ticket, with the split files. No test follows the pointers in the workflow text. CI runs the full suite on Ubuntu and Windows. The first Windows run failed in one test that this PR does not touch (`tests/runtime-review.test.mjs:202`, "Condition not met within 15000 ms"). The one rerun of that job passed.

## Plan comparison

Three plans were made: Claude, Codex and Copilot. Copilot's first run was stopped, because it started the search tool `rg`, which its plugin does not allow in a read-only run. The second run, told not to use that tool, gave a plan.

- **Same in all three plans:** three new files next to `SKILL.md` (`resume.md`, `plan.md`, `pr-and-merge.md`), moved as they are; rows in the `REFERENCE.md` table; pointers in `workflow-auto`; the after-compaction hook with its test; `docs/development.md`.
- **Taken from Codex:** the hook also names the case where Step 9 sends the session to Step 5. The size "before" is that of the file now (20,780 bytes), not the older number in this issue.
- **Not taken from Codex:** the sister repo's fallback for a checkout from before the split. This repo has no branch or PR from before the split.
- **From Copilot:** nothing new. It dropped its simpler option, one file for all long parts, because a run would then load parts it does not need.
- **Differences that need the owner's decision:** none.
- **Plan review:** 1 round. Applied: Codex: the report of `workflow-auto` points to Step 9, point 8 in `pr-and-merge.md`; Copilot: `RELEASE.md` says where the Step 9 report is. Rejected: Codex: keep a fallback for the merge of this ticket itself: until `main` is pulled, its `SKILL.md` still holds the whole text, and the hook reads that file.

loop ended: no finding changed a requirement or a contract


## Review rounds

Review round (`code-review`, Codex, Copilot): 2 rounds, last result: `code-review` no findings, Codex and Copilot one finding (the same one, fixed), ended because no finding changed a requirement or a contract. Rejected findings:

- Codex and `code-review`: a branch from before the split has no `pr-and-merge.md`, and Resume does not bring it in: this repo has no branch or open PR from before the split, so it cannot happen in normal use.

PR review: 1 round, no findings (Copilot, CodeRabbit).

Closes #31

***

**Comment** by `coderabbitai[bot]`, 2026-12-24T08:42:02Z, https://github.com/tmathura/antigravity-plugin-cc/pull/68#issuecomment-8026934392

<!-- coderabbit-ai-generated:v1 -->

<!-- This is an auto-generated comment: summarize by coderabbit.ai -->
<!-- recent_review_status_start -->

No actionable comments were generated in the recent review.

<!-- recent_review_status_end -->
<strong>Merge Risk:</strong> <strong><picture><img src="https://storage.googleapis.com/coderabbit_public_assets/review-comment-icons-v1/risk-unassessed-16.svg" width="16" height="16" align="absmiddle" alt=""></picture> Minimal</strong> · up to <code>4ab6d</code>

<!-- final_review_risk_start -->
<!-- final_review_risk_label
**Merge Risk:** **⚪ Minimal** · up to `4ab6d`
-->
<!-- final_review_risk_coverage:{"sourceCommitId":"4ab6db4aa7961c676c7db07221dee23be5c7088b","coveredCommitId":"4ab6db4aa7961c676c7db07221dee23be5c7088b","kind":"reviewed"} -->

The change separates workflow instructions into step-specific guides and updates their references while retaining merge-readiness safeguards. No concrete regression is established; normal checks remain necessary before merging.
<!-- final_review_risk_end -->
<!-- walkthrough_start -->

<details>
<summary><strong>Walkthrough</strong></summary>
<dl>
<dd>
<br>

The workflow manual now keeps resume, planning, and PR-and-merge procedures in separate files. The skill, workflow references, compact hook, development documentation, and hook test identify the new files and when to read them.

**Changes: Workflow manual split**

|Layer / File(s)|Summary|
|:---|:---|
|**Resume guide** <br> `.claude/skills/workflow-manual/SKILL.md`, `.claude/skills/workflow-manual/resume.md`|The skill directs ticket branches to `resume.md`. The new guide documents worktree lookup, workflow-state identification, and handling older worktrees.|
|**Planning guide** <br> `.claude/skills/workflow-manual/SKILL.md`, `.claude/skills/workflow-manual/plan.md`|The skill directs Spec Kit and bug-triage flows to `plan.md`. The guide documents those flows, planning-folder handling, and issue references.|
|**PR and merge guide** <br> `.claude/skills/workflow-manual/SKILL.md`, `.claude/skills/workflow-manual/pr-and-merge.md`, `.claude/skills/workflow-auto/SKILL.md`|The skill directs Steps 8, 8b, and 9 to `pr-and-merge.md`. The guide documents PR preparation, review, readiness checks, branch updates, merge, and cleanup.|
|**Workflow references and hook** <br> `.claude/settings.json`, `.claude/skills/workflow-auto/SKILL.md`, `.claude/skills/workflow-common/REFERENCE.md`, `.claude/skills/workflow-common/RELEASE.md`, `docs/development.md`, `tests/shared-settings.test.mjs`|The hook, reference table, workflow-auto instructions, release note, and development documentation name the new files. The hook test checks the file mappings.|

<!-- change_assessment_start -->




**Estimated code review effort:** 2 (Simple) | ~12 minutes

<!-- change_assessment_commit:"4ab6db4aa7961c676c7db07221dee23be5c7088b" -->
<!-- change_assessment_priority:{"version":1,"urgency":"p3","manual":false} -->
**Change:** Refactor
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
| ![Passed](https://storage.googleapis.com/coderabbit_public_assets/pre-merge-checks-passed.svg)&nbsp;Title check | The title "[`#31`] Split workflow-manual into step files" names the primary change. The PR splits .claude/skills/workflow-manual/SKILL.md into resume.md, plan.md, and pr-and-merge.md, which matches the … |
| ![Passed](https://storage.googleapis.com/coderabbit_public_assets/pre-merge-checks-passed.svg)&nbsp;Linked Issues check | Details from the previous assessment are unavailable. |
| ![Passed](https://storage.googleapis.com/coderabbit_public_assets/pre-merge-checks-passed.svg)&nbsp;Out of Scope Changes check | Details from the previous assessment are unavailable. |
| ![Passed](https://storage.googleapis.com/coderabbit_public_assets/pre-merge-checks-passed.svg)&nbsp;Description Check | Check skipped - CodeRabbit’s high-level summary is enabled. |

<details>
<summary><strong>Full details: Title check</strong></summary>
<dl>
<dd>
<br>

**Explanation**

The title "[`#31`] Split workflow-manual into step files" names the primary change. The PR splits .claude/skills/workflow-manual/SKILL.md into resume.md, plan.md, and pr-and-merge.md, which matches the title. The issue reference is included, and the title is short and specific. The change set also updates related files (REFERENCE.md, workflow-auto, the compaction hook and its test, and docs/development.md), which the title does not need to cover.

</dd>
</dl>
</details>

</dd>
</dl>
</details>

<!-- pre_merge_checks_walkthrough_end -->
<!-- tips_start -->



Thanks for using [CodeRabbit](https://coderabbit.ai?utm_source=oss&utm_medium=github&utm_campaign=tmathura/antigravity-plugin-cc&utm_content=68)! It's free for OSS, and your support helps us grow. If you like it, consider giving us a shout-out.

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
- **Run ID**: `369c4fe4-502b-4ba6-ae80-2c65bdab228a`

</dd>
</dl>
</details>

<details>
<summary><strong><picture><source media="(prefers-color-scheme: dark)" srcset="https://storage.googleapis.com/coderabbit_public_assets/review-comment-icons-v1/git-commit-horizontal-dark.svg"><img src="https://storage.googleapis.com/coderabbit_public_assets/review-comment-icons-v1/git-commit-horizontal.svg" width="16" height="16" align="absmiddle" alt=""></picture> Commits</strong></summary>
<dl>
<dd>
<br>

Reviewing files that changed from the base of the PR and between 84b0ada8647192dc18b4923046f4551c24aa41ae and 4ab6db4aa7961c676c7db07221dee23be5c7088b.

</dd>
</dl>
</details>

<details>
<summary><strong><picture><source media="(prefers-color-scheme: dark)" srcset="https://storage.googleapis.com/coderabbit_public_assets/review-comment-icons-v1/file-plus-corner-dark.svg"><img src="https://storage.googleapis.com/coderabbit_public_assets/review-comment-icons-v1/file-plus-corner.svg" width="16" height="16" align="absmiddle" alt=""></picture> Files selected for processing: 10</strong></summary>
<dl>
<dd>
<br>

* `.claude/settings.json`
* `.claude/skills/workflow-auto/SKILL.md`
* `.claude/skills/workflow-common/REFERENCE.md`
* `.claude/skills/workflow-common/RELEASE.md`
* `.claude/skills/workflow-manual/SKILL.md`
* `.claude/skills/workflow-manual/plan.md`
* `.claude/skills/workflow-manual/pr-and-merge.md`
* `.claude/skills/workflow-manual/resume.md`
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


<!-- [left out: 14472 characters of encoded text] -->

<!-- internal state end -->

***

**Review (COMMENTED, on commit `4ab6db4aa7961c676c7db07221dee23be5c7088b`)** by `copilot-pull-request-reviewer[bot]`, 2026-12-24T08:43:37Z, https://github.com/tmathura/antigravity-plugin-cc/pull/68#pullrequestreview-6493589132

<!-- ccr-overview-v2 -->

### 🟢 Approval recommended

No active review issues remain for the workflow documentation split.

**No open issues** 🎉

<details>
<summary><strong>What changed in this PR</strong></summary>

Splits the ticket workflow into files read only when needed, reducing initial context loading without changing workflow rules or plugin runtime code.

**Changes:**
- Extracts resume, Spec Kit planning, and PR/merge instructions.
- Updates workflow pointers, shared references, and after-compaction guidance.
- Extends hook tests to check the new file references.

| File | Description |
| ---- | ----------- |
| `tests/​shared-settings.test.mjs` | Checks new hook guidance and file paths. |
| `docs/​development.md` | Documents the split and updates merge-step references. |
| `.claude/​skills/​workflow-manual/​SKILL.md` | Replaces moved sections with on-demand reading stubs. |
| `.claude/​skills/​workflow-manual/​resume.md` | Holds ticket-resume instructions. |
| `.claude/​skills/​workflow-manual/​pr-and-merge.md` | Holds PR and merge steps, preserving CI requirements. |
| `.claude/​skills/​workflow-manual/​plan.md` | Holds Spec Kit planning and bug-triage instructions. |
| `.claude/​skills/​workflow-common/​RELEASE.md` | Points to the relocated final report instructions. |
| `.claude/​skills/​workflow-common/​REFERENCE.md` | Indexes extracted files and when to read them. |
| `.claude/​skills/​workflow-auto/​SKILL.md` | Updates deferred-reading guidance and report pointer. |
| `.claude/​settings.json` | Names step-specific files for after-compaction rereading. |
</details>

<sub>Review effort: Balanced</sub>
