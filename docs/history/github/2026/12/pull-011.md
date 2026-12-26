---
kind: "pull"
number: 11
title: "[#1] Bring in the project rules and ticket workflow"
state: "merged"
draft: false
labels: ["enhancement"]
author: "tmathura"
created_at: "2026-12-17T14:21:09Z"
closed_at: "2026-12-17T14:30:09Z"
merged_at: "2026-12-17T14:30:09Z"
merge_commit: "be751a554351a49b7e31acd530b6a17b0f8c96db"
head: "feature/1-project-rules-ticket-workflow"
base: "main"
url: "https://github.com/tmathura/antigravity-plugin-cc/pull/11"
headings: ["Problem","Change","Testing","Review rounds"]
version_set: "0.0.0"
release_runs: []
---

# PR #11: [#1] Bring in the project rules and ticket workflow

Raw copy from GitHub. Do not edit: `npm run history -- export` rewrites this file.

***

**Body** by `tmathura`, 2026-12-17T14:21:09Z, https://github.com/tmathura/antigravity-plugin-cc/pull/11

Replaces #10. GitHub closed #10 when `main` was rewritten, and it cannot be reopened. The review
history is in #10 and in the commit bodies.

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
- Copilot bot (#11): `speckit-taskstoissues` dedupes task issues by ID across features: the Spec
  Kit file is the same as in copilot-plugin-cc; fix it there first, then port it here.

PR review on #11 head `75124ba`: CodeRabbit reviewed with no findings. Copilot bot left one thread,
rejected above, replied to and resolved. Open threads: 0. (On #10, CodeRabbit was not available on
the README heads; its subscription limit was reached.)

Closes #1

🤖 Generated with [Claude Code](https://claude.com/claude-code)

***

**Comment** by `coderabbitai[bot]`, 2026-12-17T14:21:36Z, https://github.com/tmathura/antigravity-plugin-cc/pull/11#issuecomment-7808954646

<!-- coderabbit-ai-generated:v1 -->

<!-- This is an auto-generated comment: summarize by coderabbit.ai -->
<!-- walkthrough_start -->

## Walkthrough

> [!WARNING]
> Review details and warnings were omitted to fit the comment limit.

<!-- walkthrough_end -->


<!-- internal state start -->


<!-- [left out: 26544 characters of encoded text] -->

<!-- internal state end -->

***

**Review (COMMENTED, on commit `75124babe7777aa90b9e48141075fc5255f18b3d`)** by `copilot-pull-request-reviewer[bot]`, 2026-12-17T14:29:26Z, https://github.com/tmathura/antigravity-plugin-cc/pull/11#pullrequestreview-6393266213

<!-- ccr-overview-v2 -->

### 🟡 Changes recommended

Repository-wide deduplication by task ID can incorrectly skip tasks in other features because IDs restart at T001 and are not scoped to feature identity.

<details open>
<summary><strong>1 open issue</strong></summary>

- <picture><source media="(prefers-color-scheme: dark)" srcset="https://github.githubassets.com/static/images/icons/copilot-code-review/medium-v2-dark.svg"><source media="(prefers-color-scheme: light)" srcset="https://github.githubassets.com/static/images/icons/copilot-code-review/medium-v2-light.svg"><img src="https://github.githubassets.com/static/images/icons/copilot-code-review/medium-v2-light.png" alt="Medium severity" width="62" height="18" align="texttop"></picture> [Scope task deduplication to the feature directory](https://github.com/tmathura/antigravity-plugin-cc/pull/11#discussion_r4963705996) · New
</details>

<details>
<summary><strong>What changed in this PR</strong></summary>

Establishes the rules and development tooling needed to begin the Antigravity plugin port, addressing #1. Plugin implementation, CI and release work remain separate.

**Changes:**
- Imports Spec Kit, bug triage and ticket-review workflows from the sister repository.
- Defines Antigravity security requirements, contributor conventions and planned plugin behavior.
- Adds tooling tests, shared settings and attribution notices.

| File | Description |
| ---- | ----------- |
| tests/​shared-settings.test.mjs | Checks compaction settings and recovery instructions. |
| tests/​helpers.mjs | Adds process and temporary-repository helpers. |
| tests/​collect-rejected.test.mjs | Tests rejected-finding collection. |
| SECURITY.md | Documents private vulnerability reporting. |
| README.md | Describes the planned plugin and differences. |
| package.json | Adds the Node test command. |
| package-lock.json | Records the dependency-free package. |
| NOTICE | Attributes imported tooling and upstream files. |
| docs/​conventions.md | Defines code, test and documentation conventions. |
| CLAUDE.md | Maps project rules, layout and commands. |
| .specify/​templates/​tasks-template.md | Provides the implementation-task scaffold. |
| .specify/​templates/​spec-template.md | Provides the feature-specification scaffold. |
| .specify/​templates/​plan-template.md | Provides the implementation-plan scaffold. |
| .specify/​templates/​constitution-template.md | Provides the governance scaffold. |
| .specify/​templates/​checklist-template.md | Defines requirements-review checklists. |
| .specify/​scripts/​bash/​setup-tasks.sh | Resolves task-generation inputs and templates. |
| .specify/​scripts/​bash/​setup-plan.sh | Initializes implementation plans. |
| .specify/​scripts/​bash/​resolve-template.sh | Exposes template resolution. |
| .specify/​scripts/​bash/​check-prerequisites.sh | Validates planning artifacts and reports paths. |
| .specify/​memory/​constitution.md | Establishes project principles and security requirements. |
| .specify/​memory/​.constitution-template.json | Records constitution-template provenance. |
| .specify/​integrations/​speckit.manifest.json | Tracks installed Spec Kit files. |
| .specify/​integrations/​claude.manifest.json | Tracks installed Claude skills. |
| .specify/​integration.json | Configures the Claude integration. |
| .specify/​init-options.json | Records Spec Kit initialization options. |
| .specify/​extensions/​bug/​README.md | Explains the bug-triage workflow. |
| .specify/​extensions/​bug/​extension.yml | Declares bug-extension commands. |
| .specify/​extensions/​bug/​commands/​speckit.bug.test.md | Defines bug-verification reporting. |
| .specify/​extensions/​bug/​commands/​speckit.bug.fix.md | Defines assessed bug remediation. |
| .specify/​extensions/​.registry | Registers the installed bug extension. |
| .specify/​extensions.yml | Enables the bug extension. |
| .specify/​.gitignore | Excludes machine-local Spec Kit state. |
| .github/​ISSUE_TEMPLATE/​bug_report.yml | Collects structured bug reports. |
| .github/​dependabot.yml | Schedules dependency and action updates. |
| .claude/​skills/​workflow-ticket/​SKILL.md | Defines issue creation and planning-folder naming. |
| .claude/​skills/​workflow-pr/​SKILL.md | Defines PR creation and updates. |
| .claude/​skills/​workflow-common/​REVIEW-LOOP.md | Defines local review rounds. |
| .claude/​skills/​workflow-common/​PR-REVIEW-LOOP.md | Defines bot-review handling. |
| .claude/​skills/​workflow-common/​poll-reviews.mjs | Polls reviewer completion and dropped requests. |
| .claude/​skills/​workflow-common/​collect-rejected.mjs | Collects recorded rejected findings. |
| .claude/​skills/​workflow-common/​BUG-TRIAGE.md | Connects bug triage to ticket steps. |
| .claude/​skills/​workflow-commit/​SKILL.md | Defines ticket-scoped commits. |
| .claude/​skills/​workflow-branch/​SKILL.md | Defines worktree creation and cleanup. |
| .claude/​skills/​speckit-taskstoissues/​SKILL.md | Imports deprecated task-to-issue conversion. |
| .claude/​skills/​speckit-tasks/​SKILL.md | Defines task generation. |
| .claude/​skills/​speckit-plan/​SKILL.md | Defines implementation planning. |
| .claude/​skills/​speckit-implement/​SKILL.md | Defines task execution and validation. |
| .claude/​skills/​speckit-constitution/​SKILL.md | Defines governance updates. |
| .claude/​skills/​speckit-bug-test/​SKILL.md | Exposes bug verification to Claude. |
| .claude/​skills/​speckit-bug-fix/​SKILL.md | Exposes assessed remediation to Claude. |
| .claude/​skills/​speckit-analyze/​SKILL.md | Defines cross-artifact consistency checks. |
| .claude/​skills/​spec-review-page/​SKILL.md | Defines cited HTML reading companions. |
| .claude/​settings.json | Adds compaction settings and recovery hooks. |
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

**Review (COMMENTED, on commit `75124babe7777aa90b9e48141075fc5255f18b3d`)** by `tmathura`, 2026-12-17T14:29:57Z, https://github.com/tmathura/antigravity-plugin-cc/pull/11#pullrequestreview-6393275240

_(empty)_

***

**Review thread on `.claude/skills/speckit-taskstoissues/SKILL.md` line 83 (resolved)** by `copilot-pull-request-reviewer`, 2026-12-17T14:29:26Z, https://github.com/tmathura/antigravity-plugin-cc/pull/11#discussion_r4963705996

Task IDs are local to each feature (`speckit-tasks/SKILL.md:158` starts them at T001), but this searches all repository issues by ID alone, including closed issues. After converting one feature, converting another will incorrectly skip its T001, T002, etc. Scope deduplication to both the feature directory and task ID, and record that feature identity in newly created issues.

***

**Reply in the thread** by `tmathura`, 2026-12-17T14:29:57Z, https://github.com/tmathura/antigravity-plugin-cc/pull/11#discussion_r4963713415

Rejected for this PR: `speckit-taskstoissues/SKILL.md` is the Spec Kit 1.1.3 file, the same byte for byte as in copilot-plugin-cc at `5fef77a`. This ticket brings the tooling in unchanged, so the fix goes to copilot-plugin-cc first and is then ported here (docs/development.md "Sister repo").
