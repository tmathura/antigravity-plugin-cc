---
kind: "pull"
number: 18
title: "[#15] Keep Windows paths and apostrophes in command arguments"
state: "merged"
draft: false
labels: []
author: "tmathura"
created_at: "2026-12-22T23:42:31Z"
closed_at: "2026-12-22T23:46:47Z"
merged_at: "2026-12-22T23:46:47Z"
merge_commit: "84d75447b4bebc331e368fce3dc50a44aac5f73b"
head: "bugfix/15-windows-paths-apostrophes-arguments"
base: "main"
url: "https://github.com/tmathura/antigravity-plugin-cc/pull/18"
headings: ["Problem","Change","Testing","Plan comparison","Review rounds"]
version_set: null
release_runs: []
---

# PR #18: [#15] Keep Windows paths and apostrophes in command arguments

Raw copy from GitHub. Do not edit: `npm run history -- export` rewrites this file.

***

**Body** by `tmathura`, 2026-12-22T23:42:31Z, https://github.com/tmathura/antigravity-plugin-cc/pull/18

## Problem

`splitRawArgumentString` splits the text after a slash command into arguments, and it damaged three kinds of input:

| Input | Result before |
| --- | --- |
| `--cwd C:\Users\me\repo --json` | `--cwd`, `C:Usersmerepo`, `--json` |
| `fix the user's login --background` | `fix`, `the`, `users login --background` |
| `--model "" --json` | `--model`, `--json` |

The code came from codex-plugin-cc. copilot-plugin-cc has the same open defect (its issue 111).

## Change

The three inputs now give the arguments as typed. The loop in `plugins/antigravity/scripts/lib/args.mjs` was changed in place:

- A backslash escapes only a quote after it. Every other backslash stays.
- A quote opens quoted text only at the start of a word or after `=`, and only when the same quote comes again later.
- An empty value in quotes stays an empty argument.

**Change in behaviour:** a backslash no longer keeps a space in a word (`My\ Repo`), and a quote inside a word no longer joins words (`a"b c"`). Put the whole value in quotes. A Windows folder path can end in a backslash, so that backslash must stay.

The difference from upstream is in the README, the header of `args.mjs`, `UPSTREAM.md` and the port spec (research.md section 7). The bug notes are in `.specify/bugs/015-windows-paths-apostrophes-arguments/`. No code was copied. Upstream's open PR for the same defect was read for ideas only.

Not a release: the version is below 1.0.0.

## Testing

- `npm run build`, `npm run check-version` and `claude plugin validate .`: pass.
- `npm test`: Windows 705 pass, 0 fail, 59 skipped. Linux (Docker, Node 22) 738 pass, 0 fail, 20 skipped.
- Eight new tests in `tests/args.test.mjs`: the three inputs, quoted text with spaces, a quoted value after `=`, a quoted path that ends in a backslash, an escaped quote, and a quote that never closes.
- By hand on Windows: the companion's `setup`, with all its text in one argument and a quoted folder path that has a space and ends in a backslash, set the review gate for the right folder.
- Not tested: a slash command that passes its text as one argument. None exists yet; #6 and #7 add them.

## Plan comparison

- **Agreed (Claude, Codex, Copilot):** the splitter escapes with each backslash, opens quoted text at each quote, and drops empty words. Fix these three rules, add tests to `tests/args.test.mjs`, and record the difference in the README, the header of `args.mjs` and research.md section 7.
- **Different:** Claude first planned one regular expression. Codex and Copilot change the existing loop in place.
- **Taken from them:** the change in place. It is easier to read and stays closer to upstream.
- **Added by Claude:** a quote that never closes is a normal character, so it cannot hide the options after it.
- Codex could not read the code in this run, so its plan is based on the issue text only.

## Review rounds

Plan review (Codex, Copilot): 1 round. Both found that a quoted path that ends in a backslash broke: fixed.

Code review (`code-review`, Codex, Copilot): 1 round, nothing to fix. `code-review` had no findings. Copilot's first run failed (it used a tool that its plugin refuses), and the second run worked.

PR review: 1 round, on `d991f75`. Copilot recommends approval, with no open issues. **CodeRabbit was not available** (review limit reached). CI passed on Ubuntu, macOS and Windows, and CodeQL passed.

Rejected:

- Codex: `My\ Repo` and `a"b c"` no longer stay one word: see "Change in behaviour".
- Codex: a word that starts with an apostrophe (`'90s`) hides an option when a later word has an apostrophe too: a rare case.
- Copilot: `setup` passes its arguments without quotes, so they do not reach the splitter: it takes only the two gate switches, and its command file is as upstream.
- Found while the review page was built: `--cwd "C:\my repo\" --model "x"` still splits wrongly: a rare case.

Closes #15

***

**Comment** by `coderabbitai[bot]`, 2026-12-22T23:42:40Z, https://github.com/tmathura/antigravity-plugin-cc/pull/18#issuecomment-7972185715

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
> - **Run ID**: `a86747de-1eae-4ce4-9723-418a60132eb9`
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
> Reviewing files that changed from the base of the PR and between e451a604d27b6ead31f74330faa5c8959d96ab45 and d991f75afebba0ca3c37c6a7f040ff5597ce842d.
> 
> </dd>
> </dl>
> </details>
> 
> <details>
> <summary><strong><picture><source media="(prefers-color-scheme: dark)" srcset="https://storage.googleapis.com/coderabbit_public_assets/review-comment-icons-v1/file-plus-corner-dark.svg"><img src="https://storage.googleapis.com/coderabbit_public_assets/review-comment-icons-v1/file-plus-corner.svg" width="16" height="16" align="absmiddle" alt=""></picture> Files selected for processing: 13</strong></summary>
> <dl>
> <dd>
> <br>
> 
> * `.specify/bugs/015-windows-paths-apostrophes-arguments/assessment.md`
> * `.specify/bugs/015-windows-paths-apostrophes-arguments/fix.md`
> * `.specify/bugs/015-windows-paths-apostrophes-arguments/review.html`
> * `.specify/bugs/015-windows-paths-apostrophes-arguments/test.md`
> * `.specify/specs/002-antigravity-plugin-port/call-site-map.md`
> * `.specify/specs/002-antigravity-plugin-port/research.md`
> * `.specify/specs/002-antigravity-plugin-port/review.html`
> * `.specify/specs/002-antigravity-plugin-port/spec.md`
> * `.specify/specs/002-antigravity-plugin-port/tasks.md`
> * `README.md`
> * `UPSTREAM.md`
> * `plugins/antigravity/scripts/lib/args.mjs`
> * `tests/args.test.mjs`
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



Thanks for using [CodeRabbit](https://coderabbit.ai?utm_source=oss&utm_medium=github&utm_campaign=tmathura/antigravity-plugin-cc&utm_content=18)! It's free for OSS, and your support helps us grow. If you like it, consider giving us a shout-out.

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

**Review (COMMENTED, on commit `d991f75afebba0ca3c37c6a7f040ff5597ce842d`)** by `copilot-pull-request-reviewer[bot]`, 2026-12-22T23:45:17Z, https://github.com/tmathura/antigravity-plugin-cc/pull/18#pullrequestreview-6470601259

<!-- ccr-overview-v2 -->

### 🟢 Approval recommended

No active review issues are reported for the argument-splitting changes.

**No open issues** 🎉

<details>
<summary><strong>2 files not reviewed</strong></summary>

<ul>
<li><strong><code>.specify/bugs/015-windows-paths-apostrophes-arguments/review.html</code></strong>: Generated file</li>
<li><strong><code>.specify/specs/002-antigravity-plugin-port/review.html</code></strong>: Generated file</li>
</ul>
</details>

<details>
<summary><strong>What changed in this PR</strong></summary>

Updates the Antigravity plugin’s argument splitter to preserve Windows paths, apostrophes inside words, and empty quoted values, addressing #15 ahead of upcoming slash commands.

**Changes:**
- Adjusts backslash, quote, and empty-argument handling.
- Adds eight regression tests.
- Documents behavior changes, upstream differences, and verification results.

| File | Description |
| ---- | ----------- |
| `UPSTREAM.md` | Records the parser’s upstream divergence. |
| `tests/​args.test.mjs` | Adds eight argument-splitting tests. |
| `README.md` | Explains user-visible parsing differences. |
| `plugins/​antigravity/​scripts/​lib/​args.mjs` | Updates argument tokenization rules. |
| `.specify/​specs/​002-antigravity-plugin-port/​tasks.md` | Records completed tokenizer work. |
| `.specify/​specs/​002-antigravity-plugin-port/​spec.md` | Clarifies argument preservation requirements. |
| `.specify/​specs/​002-antigravity-plugin-port/​research.md` | Documents parsing decisions and limitations. |
| `.specify/​specs/​002-antigravity-plugin-port/​call-site-map.md` | Updates the parser’s port mapping. |
| `.specify/​bugs/​015-windows-paths-apostrophes-arguments/​test.md` | Records verification and residual risks. |
| `.specify/​bugs/​015-windows-paths-apostrophes-arguments/​fix.md` | Documents implementation and accepted deviations. |
| `.specify/​bugs/​015-windows-paths-apostrophes-arguments/​assessment.md` | Records diagnosis and planned remediation. |
</details>

<sub>Review effort: Balanced</sub>
