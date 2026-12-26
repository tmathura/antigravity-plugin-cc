---
kind: "pull"
number: 98
title: "[#46] Record every review finding in one fixed form"
state: "merged"
draft: false
labels: []
author: "tmathura"
created_at: "2026-12-25T23:57:32Z"
closed_at: "2026-12-26T00:02:46Z"
merged_at: "2026-12-26T00:02:46Z"
merge_commit: "b7ad42c398dc517cffe7c1437eeca23fcf88eca8"
head: "feature/46-record-every-review-finding"
base: "main"
url: "https://github.com/tmathura/antigravity-plugin-cc/pull/98"
headings: ["Problem","Change","Testing","Plan comparison","Review rounds"]
version_set: null
release_runs: []
---

# PR #98: [#46] Record every review finding in one fixed form

Raw copy from GitHub. Do not edit: `npm run history -- export` rewrites this file.

***

**Body** by `tmathura`, 2026-12-25T23:57:32Z, https://github.com/tmathura/antigravity-plugin-cc/pull/98

## Problem

- A round commit recorded only rejected findings. A fixed finding had no reviewer in a fixed form, and the reason of a rejection was free text.
- A round that fixed nothing and had no new entry made no commit, so its verdicts were lost.
- One entry in another form made `collect-rejected.mjs` exit 1. Commits are never amended, so each later round of that branch failed too.

## Change

Workflow text and one repo script. Not a release.

- `REVIEW-LOOP.md`, "The record": every code review round makes a commit, with `--allow-empty` when nothing changed. The first line gives the verdict of each reviewer. Then comes one line for each finding: `fixed:`, `rejected:` with one of six classes, `repeat:` or `not applied:`. A verdict that cannot be read is `verdict unknown` and ends no loop. After such a verdict or a `not applied:` line, the next round reviews the whole branch. Each way to end a loop has its own end line. A round that stopped in the middle gets none, so a resume goes on with it.
- `PR-REVIEW-LOOP.md`: a PR review round uses the same form. A round that changes nothing keeps its record in the PR body, before any reply is written, and makes no commit. A push would start CI and every online review again. The issue has a dated scope line for this.
- `collect-rejected.mjs`: reads the old and the new form. An entry in another form is named on stderr with exit 3, and the whole list is still printed. A failed `git` call and bad arguments give exit 2.
- `REFERENCE.md`, `workflow-pr`: **Review rounds** has a line for each round and each rejected finding, and the last review of each online reviewer. A rewrite of the PR body compares three sources, so it drops nothing. For bug triage, **Change** links the bug folder and lists the deviations of `fix.md`. For the spec flow it says what changed against the plan.
- `workflow-commit`: `--allow-empty` stops only on a staged file, so a stop can write its record while an unfinished fix stays in the working tree.
- `workflow-auto`: "Not done" writes the record of an unfinished round first. `workflow-manual` Step 9 also looks for an open `not applied:` line in the PR body.

Translated from tmathura/claude-runway (`main` at e4c91fc), read line by line: `collect-rejected.mjs` (the same file), `tests/collect-rejected.test.mjs` (plus one case that this repo had), and parts of `REVIEW-LOOP.md`, `PR-REVIEW-LOOP.md`, `REFERENCE.md`, `workflow-commit/SKILL.md`, `workflow-pr/SKILL.md` and `workflow-auto/SKILL.md`. copilot-plugin-cc#179 and #180 are open and have no code.

## Testing

- `npm ci --include=dev`, `npm run build`, `npm run test:short`, `npm run check-version` and `claude plugin validate .`: exit 0.
- `tests/collect-rejected.test.mjs`: both forms in one branch, each malformed form with exit 3 and the full list, a long list, and exit 2 when `git` fails. The tests of exit 1 were changed to exit 3 on purpose, as the issue asks. One more test changed: `Rejected:` with a capital letter was ignored before, and is now printed and named.
- The old and the new script were run on the round commits of five merged branches (#37, #39, #40, #41, #43). Both gave the same list. On three of them the new one exits 3, because the old records wrote `Fixed:` with a capital letter.
- The review rounds of this PR use the new form.
- Not checked: a real stop in the middle of a round.

## Plan comparison

- All three (Codex, Copilot, Claude) agree: one fixed form for each round, a commit for each code review round also when nothing changed, `verdict unknown`, the whole branch after an open finding, the sister repo's collector with exit 3, and its tests.
- From Codex: `workflow-commit` must be able to write a record while unfinished fixes stay in the working tree.
- From Codex and Copilot: `workflow-pr` builds **Review rounds** from the commits of both loops and from the present PR body, so a rewrite drops nothing.
- Different: Codex commits and pushes the record of the last PR review round too, and checks the new head. Not taken: each push starts CI and every online review again, and it can bring new findings on a head that was ready. As in claude-runway, a PR review round that changes nothing keeps its record in the PR body, which is the body that `main` gets with #47.
- Codex would split the work into three tickets because of the 3-file limit. Not taken: `workflow-auto` has no such limit, and the parts are one form.
- Plan review: 1 round, last result Codex needs-attention, Copilot needs-attention. Applied from Codex: write the PR body before the replies, do not wrap the lines of a record, name the docs check in the first line of a PR round, name the translated files in the PR. Rejected: Codex and Copilot: a PR review round that changes nothing must commit: the owner lets this run decide, and the scope line below says why. Codex: a failed commit leaves files staged and blocks the record: a rare case, and the failed step already stops. Codex: a space before the colon hides an entry: a rare case, no record of this repo has it. loop ended: no finding changed a requirement or a contract

## Review rounds
Review round (`code-review`, Codex, Copilot): 4 rounds, last result Codex needs-attention, Copilot needs-attention, `code-review` approve, docs check approve, ended because no finding changed a requirement or a contract.
- Round 1: Codex, Copilot and `code-review` needs-attention, docs check approve; 5 fixed, 2 rejected.
- Round 2: Codex, Copilot and `code-review` needs-attention, docs check approve; 4 fixed, 2 rejected.
- Round 3: Codex, Copilot and `code-review` needs-attention, docs check approve; 1 fixed, 3 rejected.
- Round 4: Codex and Copilot needs-attention, `code-review` and docs check approve; 0 fixed, 3 rejected.
- Rejected: code-review: "Stop the loop" gets no end line, so a resume starts the reviewers again: by design: it is a pause with an open finding, and the text says that a resume goes on with the loop
- Rejected: Codex: the record rule does not name the answer Abort: wording only: the rule covers every stop in the middle of a round, and the next round still reviews all commits since the last record
- Rejected: Copilot: a PR review round after a not applied line does not review the whole branch: by design: the issue asks this for the code review round, and the online reviewers read the whole PR after each push
- Rejected: code-review: a plan-mode ticket that stops in its plan review keeps its merged plan only in the scratchpad: out of scope: main does the same, and #42 makes the resume row for a plan review that has not ended
- Rejected: Codex: a PR body that cannot be read after the push leaves a round out of the PR: rare case: the failed step is run again, and a second failure stops the ticket
- Rejected: Copilot: the collector does not see an entry behind a Markdown quote mark: rare case: the session writes each entry itself, at the start of a line
- Rejected: Codex: a code-review that fails in step 6 of the PR review loop does not block the push: wrong: step 6 follows "Code review round", which handles a failed code-review as a step skill that fails, so the ticket stops before the push
- Rejected: Copilot: the collector does not read the rejected findings of the PR review rounds: out of scope: main does the same, and a finding that comes back is rejected again with its earlier reason
- Rejected: Codex: a reply that fails after the edit of the PR body can lead to a second record of the same round: rare case: the record is in the body that the session reads, and a double line loses nothing
- Rejected: Copilot: the round number also counts a commit that quotes the subject of a round in its body: rare case: main counts it so today, and only a number would be skipped

PR review: 1 round. Last review of each online reviewer: Copilot, clean, on d0833df. CodeRabbit: not available (rate limited).
- Round 1: PR review round 1 (2026-12-26, head d0833df): Copilot (GitHub) clean; CodeRabbit not available (rate limited); 0 fixed, 0 rejected.

Closes #46

***

**Comment** by `coderabbitai[bot]`, 2026-12-25T23:57:38Z, https://github.com/tmathura/antigravity-plugin-cc/pull/98#issuecomment-8079558317

<!-- coderabbit-ai-generated:v1 -->

<!-- This is an auto-generated comment: summarize by coderabbit.ai -->
<!-- This is an auto-generated comment: rate limited by coderabbit.ai -->

> [!WARNING]
> ## Review limit reached
> 
> You've used all free OSS reviews for now. Wait for the free limit to reset to keep reviewing this public repository.
> 
> **Next included review available in 21 minutes.**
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
> - **Run ID**: `457579da-8498-48b2-8bb4-12a6890f8618`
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
> Reviewing files that changed from the base of the PR and between 5cac1ff8744c5e14c31c3e49f55658aee5d525f6 and d0833df0f7fdac711d1da8ab6f123bdba17a4462.
> 
> </dd>
> </dl>
> </details>
> 
> <details>
> <summary><strong><picture><source media="(prefers-color-scheme: dark)" srcset="https://storage.googleapis.com/coderabbit_public_assets/review-comment-icons-v1/file-plus-corner-dark.svg"><img src="https://storage.googleapis.com/coderabbit_public_assets/review-comment-icons-v1/file-plus-corner.svg" width="16" height="16" align="absmiddle" alt=""></picture> Files selected for processing: 10</strong></summary>
> <dl>
> <dd>
> <br>
> 
> * `.claude/skills/workflow-auto/SKILL.md`
> * `.claude/skills/workflow-commit/SKILL.md`
> * `.claude/skills/workflow-common/PR-REVIEW-LOOP.md`
> * `.claude/skills/workflow-common/REFERENCE.md`
> * `.claude/skills/workflow-common/REVIEW-LOOP.md`
> * `.claude/skills/workflow-common/collect-rejected.mjs`
> * `.claude/skills/workflow-manual/SKILL.md`
> * `.claude/skills/workflow-manual/pr-and-merge.md`
> * `.claude/skills/workflow-pr/SKILL.md`
> * `tests/collect-rejected.test.mjs`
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



Thanks for using [CodeRabbit](https://coderabbit.ai?utm_source=oss&utm_medium=github&utm_campaign=tmathura/antigravity-plugin-cc&utm_content=98)! It's free for OSS, and your support helps us grow. If you like it, consider giving us a shout-out.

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

**Review (COMMENTED, on commit `d0833df0f7fdac711d1da8ab6f123bdba17a4462`)** by `copilot-pull-request-reviewer[bot]`, 2026-12-26T00:02:09Z, https://github.com/tmathura/antigravity-plugin-cc/pull/98#pullrequestreview-6511104581

<!-- ccr-overview-v2 -->

### 🔵 Needs a closer look

Human end-to-end stop/resume verification is needed because the unvalidated interrupted-round path spans empty Git commits, unfinished working-tree fixes, and PR-body persistence.

**No open issues** 🎉

<details>
<summary><strong>What changed in this PR</strong></summary>

Standardizes review records across the ticket workflow so verdicts, finding outcomes, and interrupted rounds remain available when work resumes. This changes workflow guidance and a repository script, not the plugin release.

**Changes:**
- Defines consistent round records, rejection classes, and loop-ending markers.
- Preserves review history in commits and the PR body, including unchanged or unfinished rounds.
- Makes the collector report malformed entries with exit 3 while retaining complete output, with expanded tests.

| File | Description |
| ---- | ----------- |
| `tests/​collect-rejected.test.mjs` | Tests mixed formats, diagnostics, and complete output. |
| `.claude/​skills/​workflow-pr/​SKILL.md` | Reconciles review history from three sources. |
| `.claude/​skills/​workflow-manual/​SKILL.md` | Uses standardized round records. |
| `.claude/​skills/​workflow-manual/​pr-and-merge.md` | Checks unresolved findings in the PR body. |
| `.claude/​skills/​workflow-common/​REVIEW-LOOP.md` | Defines records, end markers, and interruption handling. |
| `.claude/​skills/​workflow-common/​REFERENCE.md` | Expands PR history and plan-comparison requirements. |
| `.claude/​skills/​workflow-common/​PR-REVIEW-LOOP.md` | Records unchanged rounds before replies. |
| `.claude/​skills/​workflow-common/​collect-rejected.mjs` | Preserves output while reporting malformed entries. |
| `.claude/​skills/​workflow-commit/​SKILL.md` | Permits empty records alongside unstaged work. |
| `.claude/​skills/​workflow-auto/​SKILL.md` | Records unfinished rounds before stopping. |
</details>

<sub>Review effort: Balanced</sub>
