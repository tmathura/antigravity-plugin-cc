---
kind: "pull"
number: 10
title: "[#1] Bring in the project rules and ticket workflow"
state: "closed"
draft: false
labels: []
author: "tmathura"
created_at: "2026-12-17T10:13:16Z"
closed_at: "2026-12-17T13:09:54Z"
merged_at: null
merge_commit: null
head: "feature/1-project-rules-ticket-workflow"
base: "main"
url: "https://github.com/tmathura/antigravity-plugin-cc/pull/10"
headings: ["Problem","Change","Testing","Review rounds"]
version_set: null
release_runs: []
---

# PR #10: [#1] Bring in the project rules and ticket workflow

Raw copy from GitHub. Do not edit: `npm run history -- export` rewrites this file.

***

**Body** by `tmathura`, 2026-12-17T10:13:16Z, https://github.com/tmathura/antigravity-plugin-cc/pull/10

## Problem

The new repo had only a LICENSE and a short README. It had no project rules, no Spec Kit, no ticket
workflow and no review tooling, so the port of codex-plugin-cc could not start in the way the owner
works in copilot-plugin-cc (#1).

## Change

Brings in the repo tooling from the sister repo
[tmathura/copilot-plugin-cc](https://github.com/tmathura/copilot-plugin-cc) at `5fef77a`, changed
to name this repo. The files were read line by line.

- Spec Kit 1.1.3: `.specify/` (templates, bash scripts with mode `100755`, the `bug` extension) and
  `.claude/skills/speckit-*`. No spec or bug folders from copilot.
- The ticket workflow: `.claude/skills/workflow-*`, `spec-review-page`, `.claude/settings.json`.
  Codex and Copilot stay as the workflow reviewers. Only names of this repo, its plugin folder
  (`plugins/antigravity/`), its commands (`/antigravity:*`) and its CLI (`agy`) changed.
- Docs: `CLAUDE.md`, `SECURITY.md`, `docs/conventions.md`, `docs/development.md` (new section
  "Sister repo"), `.github/ISSUE_TEMPLATE/bug_report.yml`, `.github/dependabot.yml`.
- Constitution 1.0.0 for `agy`. Principle IV is new for `agy`: rules for every read-only run, the
  mode and permission rules set on every call (`agy -p` defaults to `auto`), untrusted repo
  settings and hooks, a pre-prompt check, a stop at once on an unsafe mode or tool, fail-closed
  approvals for ACP, a workspace limit on every call. Principle VI adds a release run step where
  a review tries a write under permissive settings.
- Two bootstrap rules in `REFERENCE.md` "Commands": "Before the plugin exists" (until #3: only
  `npm ci` and `npm test`, no CI, no ruleset) and "Before the first release" (until #9: no release
  run, no version check).
- Tests of the tooling, and `tests/helpers.mjs` with the four helpers they use (changed from
  upstream codex-plugin-cc at `db52e28`, through copilot-plugin-cc).
- `NOTICE` lists the sister-repo files, the upstream-derived files and Spec Kit.
- `README.md` in the planned-plugin shape that copilot-plugin-cc had before its plugin existed:
  planned commands, requirements, install, and "Differences from the Codex plugin".

History: the first commits used the wrong git identity. `main`'s initial commit and this branch
were rewritten to `tmathura`, the identity copilot-plugin-cc uses, with the same file contents.
Repo settings now match copilot-plugin-cc where a private repo allows it (topics, labels, no
Projects, Dependabot alerts and security updates).

Files from copilot-plugin-cc `5fef77a`: `.claude/settings.json`, `.claude/skills/**`,
`.specify/**` (except specs and bugs), `.github/ISSUE_TEMPLATE/bug_report.yml`,
`.github/dependabot.yml`, `CLAUDE.md`, `SECURITY.md`, `docs/conventions.md`, `docs/development.md`,
`tests/collect-rejected.test.mjs`, `tests/poll-reviews.test.mjs`,
`tests/shared-settings.test.mjs`, `tests/spec-review-page.test.mjs`, `tests/helpers.mjs` (cut down).

## Testing

- `npm ci --include=dev` and `npm test` on Windows: 159 tests, 149 pass, 10 skipped, 0 fail.
- `npm run build`, `npm run check-version` and `claude plugin validate .` were not run: they do not
  exist before the plugin ("Before the plugin exists").
- No CI yet; #3 adds it.

## Review rounds

Review round (Codex, Copilot): 10 rounds. Copilot approved in rounds 4 and 8. Every Codex finding
was fixed, except the rejected ones below. Rounds 7 to 9 reviewed the README. The `code-review`
skill was not run; Claude checked the adaptation by grep against the copilot copy.
Rejected findings (also in the commit bodies, `collect-rejected.mjs 1`):
- Codex: the CodeRabbit poll accepts a summary not tied to the head: in copilot-plugin-cc
  `poll-reviews.mjs` too; fix it there first, then port it here.
- Codex: a stale `origin/main` can let a PR skip CI just after #3 merges: the window lasts only
  until the owner adds the ruleset after #3, and the workflow runs one ticket at a time.
- Codex and Copilot bot: the PR review queries in `PR-REVIEW-LOOP.md` do not paginate: in
  copilot-plugin-cc too; fix it there first, then port it here.
- Codex: release recovery from a fresh clone can rerun a failed version: in copilot-plugin-cc
  `workflow-auto` too; fix it there first. No release runs here before #9.

PR review: Copilot bot approved the content up to round 6 (`425476f`). Copilot: not available
(request dropped twice) on the README heads. CodeRabbit: not available (its subscription for this
account is cancelled; "Review limit reached"). Open threads: 0.

Closes #1

***

**Comment** by `tmathura`, 2026-12-17T10:40:45Z, https://github.com/tmathura/antigravity-plugin-cc/pull/10#issuecomment-7803271376

@coderabbitai review

***

**Comment** by `coderabbitai[bot]`, 2026-12-17T10:41:14Z, https://github.com/tmathura/antigravity-plugin-cc/pull/10#issuecomment-7803283551

<!-- coderabbit-ai-generated:v1 -->

<!-- This is an auto-generated comment: summarize by coderabbit.ai -->
<!-- This is an auto-generated comment: rate limited by coderabbit.ai -->

> [!WARNING]
> ## Review limit reached
> 
> This organization's CodeRabbit subscription is cancelled. Resubscribe in [Billing](https://app.coderabbit.ai/settings/billing?orgId=0b20bd7d-0a87-4a0b-9360-a3dc3b53d982) to continue reviews beyond the free-tier limit.
> 
> **Next included review available in 35 minutes.**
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
> - **Plan**: Free
> - **Run ID**: `dec29ce0-fe95-4728-a4ff-6518ada00376`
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
> Reviewing files that changed from the base of the PR and between 566698f510d65cacad51ece5d3e3db040234d287 and 425476f8aeec64a05a200c20fdf22929592aef74.
> 
> </dd>
> </dl>
> </details>
> 
> <details>
> <summary><strong><picture><source media="(prefers-color-scheme: dark)" srcset="https://storage.googleapis.com/coderabbit_public_assets/review-comment-icons-v1/file-plus-corner-dark.svg"><img src="https://storage.googleapis.com/coderabbit_public_assets/review-comment-icons-v1/file-plus-corner.svg" width="16" height="16" align="absmiddle" alt=""></picture> Files selected for processing: 1</strong></summary>
> <dl>
> <dd>
> <br>
> 
> * `.claude/skills/workflow-manual/SKILL.md`
> 
> </dd>
> </dl>
> </details>
> 
> </dd>
> </dl>
> </details>

<!-- end of auto-generated comment: rate limited by coderabbit.ai -->

<!-- walkthrough_start -->

<details>
<summary><strong>Walkthrough</strong></summary>
<dl>
<dd>
<br>

> [!WARNING]
> Review details and warnings were omitted to fit the comment limit.

</dd>
</dl>
</details>

<!-- walkthrough_end -->
<!-- tips_start -->



> [!NOTE]
> <details>
> <summary><strong>Summarized by CodeRabbit Free</strong></summary>
> <dl>
> <dd>
> <br>
> 
> Your organization is on the Free plan. CodeRabbit will generate a high-level summary and a walkthrough for each pull request. For a comprehensive line-by-line review, please upgrade your subscription to CodeRabbit Essentials by visiting <https://app.coderabbit.ai/settings/billing>.
> 
> </dd>
> </dl>
> </details>

<!-- tips_end -->

<!-- verify_invitation_start -->
### CodeRabbit Verify

<!-- verify-organization-approval -->
<!-- verify-funding-notice:start -->
Verify is unavailable. [View billing](<https://app.coderabbit.ai/settings/billing/usage?orgId=0b20bd7d-0a87-4a0b-9360-a3dc3b53d982&orgProvider=github>)
<!-- verify-funding-notice:end -->
<!-- verify_invitation_end -->


<!-- internal state start -->


<!-- [left out: 26988 characters of encoded text] -->

<!-- internal state end -->

***

**Comment** by `tmathura`, 2026-12-17T13:45:55Z, https://github.com/tmathura/antigravity-plugin-cc/pull/10#issuecomment-7807945929

@coderabbitai review

***

**Comment** by `tmathura`, 2026-12-17T14:06:02Z, https://github.com/tmathura/antigravity-plugin-cc/pull/10#issuecomment-7808507856

@coderabbitai review

***

**Comment** by `tmathura`, 2026-12-17T14:21:18Z, https://github.com/tmathura/antigravity-plugin-cc/pull/10#issuecomment-7808945663

Replaced by #11: this PR closed when main was rewritten to the right git identity, and GitHub cannot reopen it.

***

**Review (COMMENTED, on commit `5859db287a5a1f57e0356107729201d2a394a76d`)** by `copilot-pull-request-reviewer[bot]`, 2026-12-17T10:29:29Z, https://github.com/tmathura/antigravity-plugin-cc/pull/10#pullrequestreview-6389385202

<!-- ccr-overview-v2 -->

### 🟡 Changes recommended

Unpaginated review, thread, and issue-comment queries can omit findings, allowing the review loop to finish while issues remain unread and unresolved.

<details open>
<summary><strong>2 open issues</strong></summary>

- <picture><source media="(prefers-color-scheme: dark)" srcset="https://github.githubassets.com/static/images/icons/copilot-code-review/high-v2-dark.svg"><source media="(prefers-color-scheme: light)" srcset="https://github.githubassets.com/static/images/icons/copilot-code-review/high-v2-light.svg"><img src="https://github.githubassets.com/static/images/icons/copilot-code-review/high-v2-light.png" alt="High severity" width="62" height="18" align="texttop"></picture> [Paginate reviews and threads to read all findings](https://github.com/tmathura/antigravity-plugin-cc/pull/10#discussion_r4960697995) · New
- <picture><source media="(prefers-color-scheme: dark)" srcset="https://github.githubassets.com/static/images/icons/copilot-code-review/high-v2-dark.svg"><source media="(prefers-color-scheme: light)" srcset="https://github.githubassets.com/static/images/icons/copilot-code-review/high-v2-light.svg"><img src="https://github.githubassets.com/static/images/icons/copilot-code-review/high-v2-light.png" alt="High severity" width="62" height="18" align="texttop"></picture> [Paginate issue comments to include later-page summaries](https://github.com/tmathura/antigravity-plugin-cc/pull/10#discussion_r4960698063) · New
</details>

<details>
<summary><strong>What changed in this PR</strong></summary>

Bootstraps the development tooling for the Antigravity plugin port, adapting the sister repository’s rules and ticket workflow without adding plugin runtime code.

**Changes:**
- Adds project governance, security guidance, and contribution conventions.
- Imports Spec Kit planning, bug triage, and ticket-review workflows.
- Adds tooling tests, shared Claude settings, and source attribution.

| File | Description |
| ---- | ----------- |
| `tests/​shared-settings.test.mjs` | Tests compaction settings and recovery instructions. |
| `tests/​helpers.mjs` | Adds process and temporary-repository helpers. |
| `tests/​collect-rejected.test.mjs` | Tests rejected-finding collection. |
| `SECURITY.md` | Defines private vulnerability reporting. |
| `package.json` | Adds the dependency-free test command. |
| `package-lock.json` | Records the bootstrap package metadata. |
| `NOTICE` | Attributes imported tooling and licenses. |
| `docs/​conventions.md` | Defines coding, testing, and documentation conventions. |
| `CLAUDE.md` | Introduces repository guidance and layout. |
| `.specify/​templates/​tasks-template.md` | Provides task-list scaffolding. |
| `.specify/​templates/​spec-template.md` | Provides feature-specification scaffolding. |
| `.specify/​templates/​plan-template.md` | Provides implementation-plan scaffolding. |
| `.specify/​templates/​constitution-template.md` | Provides governance scaffolding. |
| `.specify/​templates/​checklist-template.md` | Defines requirements-review checklists. |
| `.specify/​scripts/​bash/​setup-tasks.sh` | Resolves task-generation inputs. |
| `.specify/​scripts/​bash/​setup-plan.sh` | Initializes implementation plans. |
| `.specify/​scripts/​bash/​resolve-template.sh` | Exposes template resolution. |
| `.specify/​scripts/​bash/​check-prerequisites.sh` | Checks planning artifacts and reports paths. |
| `.specify/​memory/​constitution.md` | Establishes project principles and safety requirements. |
| `.specify/​memory/​.constitution-template.json` | Records constitution-template provenance. |
| `.specify/​integrations/​speckit.manifest.json` | Tracks managed Spec Kit files. |
| `.specify/​integrations/​claude.manifest.json` | Tracks managed Claude skills. |
| `.specify/​integration.json` | Configures the Claude integration. |
| `.specify/​init-options.json` | Records Spec Kit initialization options. |
| `.specify/​extensions/​bug/​README.md` | Documents the bug-triage extension. |
| `.specify/​extensions/​bug/​extension.yml` | Declares bug-triage commands. |
| `.specify/​extensions/​bug/​commands/​speckit.bug.test.md` | Defines fix-verification reporting. |
| `.specify/​extensions/​bug/​commands/​speckit.bug.fix.md` | Defines assessment-driven remediation. |
| `.specify/​extensions/​.registry` | Registers the bundled bug extension. |
| `.specify/​extensions.yml` | Enables the bug extension. |
| `.specify/​.gitignore` | Excludes machine-local Spec Kit state. |
| `.github/​ISSUE_TEMPLATE/​bug_report.yml` | Adds structured bug reporting. |
| `.github/​dependabot.yml` | Schedules dependency and action updates. |
| `.claude/​skills/​workflow-ticket/​SKILL.md` | Defines issue creation and planning-folder numbering. |
| `.claude/​skills/​workflow-pr/​SKILL.md` | Defines branch pushes and PR maintenance. |
| `.claude/​skills/​workflow-common/​REVIEW-LOOP.md` | Defines local review rounds and rejection records. |
| `.claude/​skills/​workflow-common/​PR-REVIEW-LOOP.md` | Defines bot-review handling before merge. |
| `.claude/​skills/​workflow-common/​poll-reviews.mjs` | Polls bot-review completion. |
| `.claude/​skills/​workflow-common/​collect-rejected.mjs` | Collects rejected findings from commit messages. |
| `.claude/​skills/​workflow-common/​BUG-TRIAGE.md` | Integrates bug triage into ticket work. |
| `.claude/​skills/​workflow-commit/​SKILL.md` | Defines ticket-scoped commits. |
| `.claude/​skills/​workflow-branch/​SKILL.md` | Defines worktree creation, resumption, and cleanup. |
| `.claude/​skills/​speckit-taskstoissues/​SKILL.md` | Imports deprecated task-to-issue conversion. |
| `.claude/​skills/​speckit-tasks/​SKILL.md` | Defines dependency-ordered task generation. |
| `.claude/​skills/​speckit-plan/​SKILL.md` | Defines implementation planning. |
| `.claude/​skills/​speckit-implement/​SKILL.md` | Defines task execution and validation. |
| `.claude/​skills/​speckit-constitution/​SKILL.md` | Defines constitution maintenance. |
| `.claude/​skills/​speckit-bug-test/​SKILL.md` | Exposes bug-fix verification. |
| `.claude/​skills/​speckit-bug-fix/​SKILL.md` | Exposes assessment-driven bug fixing. |
| `.claude/​skills/​speckit-analyze/​SKILL.md` | Defines cross-artifact consistency analysis. |
| `.claude/​skills/​spec-review-page/​SKILL.md` | Defines source-cited HTML review companions. |
| `.claude/​settings.json` | Adds compaction settings and workflow recovery guidance. |
| `tests/​spec-review-page.test.mjs` | This file's changes may not have been reviewed. |
| `tests/​poll-reviews.test.mjs` | This file's changes may not have been reviewed. |
| `docs/​development.md` | This file's changes may not have been reviewed. |
| `.specify/​scripts/​bash/​create-new-feature.sh` | This file's changes may not have been reviewed. |
| `.specify/​scripts/​bash/​common.sh` | This file's changes may not have been reviewed. |
| `.specify/​extensions/​bug/​commands/​speckit.bug.assess.md` | This file's changes may not have been reviewed. |
| `.claude/​skills/​workflow-manual/​SKILL.md` | This file's changes may not have been reviewed. |
| `.claude/​skills/​workflow-common/​RELEASE.md` | This file's changes may not have been reviewed. |
| `.claude/​skills/​workflow-common/​REFERENCE.md` | This file's changes may not have been reviewed. |
| `.claude/​skills/​workflow-auto/​SKILL.md` | This file's changes may not have been reviewed. |
| `.claude/​skills/​speckit-specify/​SKILL.md` | This file's changes may not have been reviewed. |
| `.claude/​skills/​speckit-converge/​SKILL.md` | This file's changes may not have been reviewed. |
| `.claude/​skills/​speckit-clarify/​SKILL.md` | This file's changes may not have been reviewed. |
| `.claude/​skills/​speckit-checklist/​SKILL.md` | This file's changes may not have been reviewed. |
| `.claude/​skills/​speckit-bug-assess/​SKILL.md` | This file's changes may not have been reviewed. |
| `.claude/​skills/​spec-review-page/​template.html` | This file's changes may not have been reviewed. |
| `.claude/​skills/​spec-review-page/​build.py` | This file's changes may not have been reviewed. |
</details>

<sub>Review effort: Balanced</sub>

***

**Review (COMMENTED, on commit `566698f510d65cacad51ece5d3e3db040234d287`)** by `tmathura`, 2026-12-17T10:41:01Z, https://github.com/tmathura/antigravity-plugin-cc/pull/10#pullrequestreview-6389551257

_(empty)_

***

**Review (COMMENTED, on commit `566698f510d65cacad51ece5d3e3db040234d287`)** by `tmathura`, 2026-12-17T10:41:03Z, https://github.com/tmathura/antigravity-plugin-cc/pull/10#pullrequestreview-6389551813

_(empty)_

***

**Review (COMMENTED, on commit `566698f510d65cacad51ece5d3e3db040234d287`)** by `copilot-pull-request-reviewer[bot]`, 2026-12-17T10:47:45Z, https://github.com/tmathura/antigravity-plugin-cc/pull/10#pullrequestreview-6389653227

<!-- ccr-overview-v2 -->

### 🟢 Approval recommended

There are no active review issues blocking approval.

**No open issues** 🎉

<details>
<summary><strong>2 resolved since last review</strong></summary>

- <picture><source media="(prefers-color-scheme: dark)" srcset="https://github.githubassets.com/static/images/icons/copilot-code-review/high-v2-dark.svg"><source media="(prefers-color-scheme: light)" srcset="https://github.githubassets.com/static/images/icons/copilot-code-review/high-v2-light.svg"><img src="https://github.githubassets.com/static/images/icons/copilot-code-review/high-v2-light.png" alt="High severity" width="62" height="18" align="texttop"></picture> [Paginate issue comments to include later-page summaries](https://github.com/tmathura/antigravity-plugin-cc/pull/10#discussion_r4960698063)
- <picture><source media="(prefers-color-scheme: dark)" srcset="https://github.githubassets.com/static/images/icons/copilot-code-review/high-v2-dark.svg"><source media="(prefers-color-scheme: light)" srcset="https://github.githubassets.com/static/images/icons/copilot-code-review/high-v2-light.svg"><img src="https://github.githubassets.com/static/images/icons/copilot-code-review/high-v2-light.png" alt="High severity" width="62" height="18" align="texttop"></picture> [Paginate reviews and threads to read all findings](https://github.com/tmathura/antigravity-plugin-cc/pull/10#discussion_r4960697995)
</details>

<sub>Review effort: Balanced</sub>

***

**Review (COMMENTED, on commit `425476f8aeec64a05a200c20fdf22929592aef74`)** by `copilot-pull-request-reviewer[bot]`, 2026-12-17T11:12:30Z, https://github.com/tmathura/antigravity-plugin-cc/pull/10#pullrequestreview-6390031793

<!-- ccr-overview-v2 -->

### 🟢 Approval recommended

No active review issues are recorded for the project rules and development-tooling bootstrap.

**No open issues** 🎉

<sub>Review effort: Balanced</sub>

***

**Review thread on `.claude/skills/workflow-common/PR-REVIEW-LOOP.md` line 51 (resolved)** by `copilot-pull-request-reviewer`, 2026-12-17T10:29:28Z, https://github.com/tmathura/antigravity-plugin-cc/pull/10#discussion_r4960697995

This query cannot read every review and thread as step 2 requires. After a PR accumulates more than 100 threads (including resolved ones), every invocation returns the same first 100, leaving later findings unread and unresolved; `reviews(last:20)` can also omit findings that exist only in older review bodies. Add cursor pagination with `pageInfo` for these connections and thread comments, and consume all pages before evaluating the loop's end rule.

***

**Reply in the thread** by `tmathura`, 2026-12-17T10:41:01Z, https://github.com/tmathura/antigravity-plugin-cc/pull/10#discussion_r4960834567

Rejected for this PR: the finding is real, but the defect is already in copilot-plugin-cc at `5fef77a`, the copy this PR takes. This PR changes only what names this repo. As `docs/development.md` "Sister repo" says, the fix goes into copilot-plugin-cc first and is then ported here by its own ticket.

***

**Review thread on `.claude/skills/workflow-common/PR-REVIEW-LOOP.md` line 52 (resolved)** by `copilot-pull-request-reviewer`, 2026-12-17T10:29:28Z, https://github.com/tmathura/antigravity-plugin-cc/pull/10#discussion_r4960698063

This REST call reads only the first page of issue comments (30 by default). On a PR with more comments, bot summaries posted on later pages are never seen, so findings without review threads can be missed. Add `--paginate` to read every page, as the poll already does.

***

**Reply in the thread** by `tmathura`, 2026-12-17T10:41:03Z, https://github.com/tmathura/antigravity-plugin-cc/pull/10#discussion_r4960834986

Rejected for this PR: the finding is real, but the defect is already in copilot-plugin-cc at `5fef77a`, the copy this PR takes. This PR changes only what names this repo. As `docs/development.md` "Sister repo" says, the fix goes into copilot-plugin-cc first and is then ported here by its own ticket.
