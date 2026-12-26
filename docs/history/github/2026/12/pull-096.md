---
kind: "pull"
number: 96
title: "[#43] Deny pushes to main, force pushes and Spec Kit edits"
state: "merged"
draft: false
labels: []
author: "tmathura"
created_at: "2026-12-25T22:36:54Z"
closed_at: "2026-12-25T22:42:21Z"
merged_at: "2026-12-25T22:42:20Z"
merge_commit: "9368bb5bcf10099618a92a1c93ebbaef9d9931f1"
head: "feature/43-deny-pushes-and-spec-edits"
base: "main"
url: "https://github.com/tmathura/antigravity-plugin-cc/pull/96"
headings: ["Problem","Change","Testing","Plan comparison","Review rounds"]
version_set: null
release_runs: []
---

# PR #96: [#43] Deny pushes to main, force pushes and Spec Kit edits

Raw copy from GitHub. Do not edit: `npm run history -- export` rewrites this file.

***

**Body** by `tmathura`, 2026-12-25T22:36:54Z, https://github.com/tmathura/antigravity-plugin-cc/pull/96

## Problem

"Never push on `main`", "never force-push" and "Spec Kit files are managed, do not edit" were only text. A long session whose context was summarized can lose that text. `.claude/settings.json` had no `permissions` block.

## Change

Not a release: no plugin file changes. copilot-plugin-cc#195 has a plan and no code, and claude-runway has no such block, so nothing is translated.

- `.claude/settings.json`, `deny`: a push to `main` (`main`, `HEAD:main`, `HEAD:refs/heads/main`), a force push (`--force`, `--force-with-lease`, `-f`, `-uf`, `+HEAD`, `--mirror`), `--all`, also with `git -C` and `git -c`. Each rule is there for Bash and for PowerShell: with only Bash rules, Claude Code turns its PowerShell tool off on Windows. And edits of `.specify/templates`, `.specify/scripts`, `.specify/extensions` and `.claude/skills/speckit-*`. An `Edit` rule also covers the Write tool; Claude Code never matches a `Write` rule with a path, so there is none.
- `allow`: read-only calls: `gh pr view/list/checks/diff`, `gh issue view/list`, `gh run view/list`, `gh release view/list`, `git status`, and three exact `git log` and `git diff` calls. There is no `git log *` or `git diff *`, because `--output=<file>` writes a file.
- `workflow-auto` never changes the `permissions` block, unless the ticket itself asks for it.
- `docs/development.md` says how an upgrade of Spec Kit still works. `CLAUDE.md` says what the lists hold.

**Limits.** The rules see only the text of a command. A plain `git push`, or `git push -u origin HEAD`, on `main` is not refused, nor is a rare spelling such as `-qf`. `workflow-pr` checks the branch first, and the ruleset on GitHub refuses a push to `main`.

## Testing

Tried with the real Claude Code 2.1.358 on Windows, in throwaway clones with a local folder as the remote:

- Refused: each push form above, also with quotes and with `env X=1` or `exec` in front, and in PowerShell; Write and Edit in the managed folders; `echo x > .specify/templates/new2.md`.
- An allow rule for `git status *` does not let a redirect, a nested command, a chained `touch` or `tee` through.
- The trial showed that `git push * main *` does not match a command that ends in `main`, so both forms are in the list. The matcher in the test follows this.
- The allow list itself was not loaded in the clones, because Claude Code ignores it until the folder is trusted.

Workflow commands checked against the deny list:

| Command | How |
| --- | --- |
| `git push -u origin HEAD` (`workflow-pr`) | tried and test |
| `git -C "$MAIN" push --no-follow-tags origin "<merge commit>:refs/tags/vX.Y.Z"` (release tag) | tried with `git -C .` and test |
| `git reset --hard <first commit>`, `git clean -fd` (release step 10) | tried and test |
| `git restore --source=<HEAD> --staged --worktree -- <folder>/review.html` (page retry) | tried on another file and test |
| `specify integration upgrade claude` | tried: it wrote two deleted managed files again |
| `specify extension update bug` | tried: it ran, but this Spec Kit version had no newer extension |
| `git add --chmod=+x .specify/scripts/bash/*.sh` | test |
| `git pull --ff-only origin main`, `git fetch origin`, `git worktree add … origin/main` | test |
| `gh api … --jq .permissions.push`, `gh run list … --event push …` | test |

`npm ci --include=dev`, `npm run build`, `npm run test:short`, `npm run check-version` and `claude plugin validate .`: exit 0. Each of the 26 push rules, removed together with its PowerShell copy, makes a test fail. CI runs the tests on Ubuntu and Windows.

## Plan comparison

- All three (Codex, Copilot, Claude) agree: deny the forms of a push to `main` and of a force push, deny edits of the four managed folders, keep the allow list small and read-only, and try or test the commands of the workflow against the rules.
- From Codex: the plan in copilot-plugin-cc#195 (no code there yet), rules for `git -C` and `git -c`, the same push rules for PowerShell, no broad git allow rule because of `--output`, and a trial with the real Claude Code. The trial was done.
- Codex and Copilot allow exact git calls such as `git diff --staged`. Not taken: Claude Code runs the read-only forms of git without a question already.
- Codex anchors the `Edit` rules at the root. The plan uses `**/`, so that a session in the main checkout cannot edit these files in a worktree below it.
- Copilot adds `Write` rules. Not taken: Claude Code never matches them, and `Edit` covers the Write tool (tried).
- Plan review round 1: both `needs-attention`. Applied: the forms `--mirror`, `-uf` and `--all` (Codex); git calls in the allow list, and a test of the exact list (both); a real `specify` upgrade in a throwaway clone (Codex); the checked commands in the PR body (both); the Constitution Check (Codex). Rejected: both: a plain `git push` or `git push -u origin HEAD` on `main` is not refused: a rule sees only the text of the command, and refusing it would also stop the push of each ticket branch; the limit is in CLAUDE.md. Codex: `git push origin tag main` is refused too: very rare. Codex: run `npm test` and not `npm run test:short`: the same tests.
- Plan review round 2, the last: both `needs-attention`. Applied: the upgrade trial must write a managed file (Codex). Rejected: both: other joined short options, such as `-qf` and `-vf`: very rare, and a pattern for all of them would also stop `git push -u origin feature/...`. Codex: `--branches`: very rare. Codex: `git status` refreshes the index: that changes no content, and Claude Code itself runs it as read-only. Copilot: `exec git push origin main` is not refused: not true, the later trial shows that Claude Code refuses it. loop ended: no finding changed a requirement or a contract

## Review rounds
Review round (`code-review`, Codex, Copilot): 1 round, last result Codex needs-attention, Copilot needs-attention, code-review 2 findings, ended because no finding changed a requirement or a contract. Rejected findings:

- Codex and code-review: `-uf` later in the command, `-vf` and `-qf` are not refused: rare spellings, and `CLAUDE.md` names the limit.
- code-review: a quoted `"main"` or `HEAD:main`, and `HEAD:heads/main`, are not refused: the quoted forms were tried and refused; `heads/main` is a rare spelling.
- Copilot: an allow rule lets a redirect or a nested command through: not true, tried with the real Claude Code.

PR review: 1 round. Copilot: no finding. CodeRabbit: not available (rate limited).

Closes #43

***

**Comment** by `coderabbitai[bot]`, 2026-12-25T22:37:03Z, https://github.com/tmathura/antigravity-plugin-cc/pull/96#issuecomment-8078101600

<!-- coderabbit-ai-generated:v1 -->

<!-- This is an auto-generated comment: summarize by coderabbit.ai -->
<!-- This is an auto-generated comment: rate limited by coderabbit.ai -->

> [!WARNING]
> ## Review limit reached
> 
> You've used all free OSS reviews for now. Wait for the free limit to reset to keep reviewing this public repository.
> 
> **Next included review available in 27 minutes.**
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
> - **Run ID**: `0380150e-5e58-4956-9843-55f2ccbf25ff`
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
> Reviewing files that changed from the base of the PR and between e358d781786659a5c76da07ed6bca655166f4099 and 7dbb97bfbb58fc9ce352b961fe5bdadbb1642a56.
> 
> </dd>
> </dl>
> </details>
> 
> <details>
> <summary><strong><picture><source media="(prefers-color-scheme: dark)" srcset="https://storage.googleapis.com/coderabbit_public_assets/review-comment-icons-v1/file-plus-corner-dark.svg"><img src="https://storage.googleapis.com/coderabbit_public_assets/review-comment-icons-v1/file-plus-corner.svg" width="16" height="16" align="absmiddle" alt=""></picture> Files selected for processing: 5</strong></summary>
> <dl>
> <dd>
> <br>
> 
> * `.claude/settings.json`
> * `.claude/skills/workflow-auto/SKILL.md`
> * `CLAUDE.md`
> * `docs/development.md`
> * `tests/shared-settings.test.mjs`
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



Thanks for using [CodeRabbit](https://coderabbit.ai?utm_source=oss&utm_medium=github&utm_campaign=tmathura/antigravity-plugin-cc&utm_content=96)! It's free for OSS, and your support helps us grow. If you like it, consider giving us a shout-out.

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

**Review (COMMENTED, on commit `7dbb97bfbb58fc9ce352b961fe5bdadbb1642a56`)** by `copilot-pull-request-reviewer[bot]`, 2026-12-25T22:39:02Z, https://github.com/tmathura/antigravity-plugin-cc/pull/96#pullrequestreview-6510756069

<!-- ccr-overview-v2 -->

### 🟢 Approval recommended

No active review issues are identified for the shared Claude Code permission safeguards.

**No open issues** 🎉

<details>
<summary><strong>What changed in this PR</strong></summary>

Adds shared Claude Code permission safeguards for #43 without changing plugin runtime files or requiring a release.

**Changes:**
- Denies common pushes to `main`, force pushes, and edits to managed Spec Kit files.
- Allows selected read-only workflow commands and protects permissions from unrelated workflow changes.
- Adds regression checks and documents safeguards, limitations, and upgrade procedures.

| File | Description |
| ---- | ----------- |
| `tests/​shared-settings.test.mjs` | Checks permission rules and workflow compatibility. |
| `docs/​development.md` | Documents managed-file upgrade procedures. |
| `CLAUDE.md` | Explains shared permissions and their limits. |
| `.claude/​skills/​workflow-auto/​SKILL.md` | Restricts unrelated changes to permissions. |
| `.claude/​settings.json` | Adds permission deny and allow lists. |
</details>

<sub>Review effort: Balanced</sub>
