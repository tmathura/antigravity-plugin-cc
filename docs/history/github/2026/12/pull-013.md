---
kind: "pull"
number: 13
title: "[#3] Add the base layout, version check, CI and test setup"
state: "merged"
draft: false
labels: []
author: "tmathura"
created_at: "2026-12-19T00:10:29Z"
closed_at: "2026-12-19T00:13:48Z"
merged_at: "2026-12-19T00:13:48Z"
merge_commit: "fa336693f3cc1a3de23fac6f6dfd8c91dd9e2326"
head: "feature/3-base-layout-ci-tests"
base: "main"
url: "https://github.com/tmathura/antigravity-plugin-cc/pull/13"
headings: ["Problem","Change","Testing","Plan comparison","Review rounds"]
version_set: "0.1.0"
release_runs: []
---

# PR #13: [#3] Add the base layout, version check, CI and test setup

Raw copy from GitHub. Do not edit: `npm run history -- export` rewrites this file.

***

**Body** by `tmathura`, 2026-12-19T00:10:29Z, https://github.com/tmathura/antigravity-plugin-cc/pull/13

## Problem

The repo had no plugin yet: no marketplace, no plugin manifest, no version check, no CI and no fake `agy` for tests. Every later port ticket (#4 to #9) builds on these. Issue #3, tasks.md Phase 2 (T007 to T020).

## Change

- `.claude-plugin/marketplace.json` (marketplace `tmathura-antigravity`) and `plugins/antigravity/.claude-plugin/plugin.json`: an empty `antigravity` plugin at `0.1.0`, with its `LICENSE`, `NOTICE` and `CHANGELOG.md`. The root `NOTICE` "Changes" section now lists the changed root files.
- `package.json`: version `0.1.0`, scripts `bump-version` and `check-version`. No `build` yet (#5, T039).
- `scripts/bump-version.mjs` as copilot, with `plugins/antigravity` paths. `tests/bump-version.test.mjs` adds check-mode tests for each checked field, bad arguments and broken manifests.
- `tests/helpers.mjs` gets copilot's other helpers; `tests/helpers.test.mjs` is ported.
- `tests/fake-agy-fixture.mjs`: a fake `agy` that answers `--version` and `login --status`, with a `not-signed-in` behaviour, an npm-style `agy.cmd` wrapper on Windows, and a `buildEnv` that drops the machine's sign-in and plugin variables. An unknown or empty behaviour fails. `tests/fake-agy-fixture.test.mjs` tests it.
- `.github/workflows/pull-request-ci.yml` as copilot: Ubuntu, macOS and Windows, on each PR and each push to `main`, with `npm ci`, `npm test` and `npm run check-version`. No build step yet (T039).
- `UPSTREAM.md`: one row for each upstream file at `db52e28`, an empty table of later changes, and a separate section for the copilot fixes of research.md §8.
- README: the status line, and the new differences (CI matrix with no CLI install, CI on `main`, `persist-credentials: false`, no type generation, the version check, tests with no shell).
- Workflow rules (infrastructure): the "Before the plugin exists" rule in `REFERENCE.md` becomes "Before the build exists". Only `npm run build` waits for #5. CI and its three jobs apply from this PR on. The CI skip is removed from `workflow-auto/SKILL.md` and from step 10 of `docs/development.md`; step 5 and the `CLAUDE.md` note are narrowed to the build.
- Spec: tasks.md Phase 2 and the matching rows of plan.md, call-site-map.md, spec.md and research.md, from the plan review. The spec review page is rebuilt.

Not a release: the version stays below `1.0.0` ("Before the first release").

## Testing

- `npm ci --include=dev`: passed.
- `npm test`: 195 passed, 0 failed, 11 skipped on Windows (POSIX-only tests; CI runs them on macOS and Linux).
- `npm run check-version`: "All version metadata matches 0.1.0."
- `claude plugin validate .`: passed.
- `npm run build`: skipped, there is no build until #5 ("Before the build exists").
- Checkpoint on 45f4dce: with a throwaway `CLAUDE_CONFIG_DIR`, `claude plugin marketplace add` of a clean clone of the branch and `claude plugin install antigravity@tmathura-antigravity` worked. The installed plugin is `0.1.0` and has no commands (only `CHANGELOG.md`, `LICENSE`, `NOTICE` and the manifest).
- CI runs the three jobs on this PR.

## Plan comparison

Claude's plan is `tasks.md` Phase 2 (T007 to T020) of the port spec, reviewed with the spec in #2.
Codex and Copilot each wrote a blind plan from this issue alone.

**Where all three agree:** the marketplace `tmathura-antigravity` and the empty `antigravity`
plugin at `0.1.0`; `bump-version.mjs` and its test as copilot, with a test that `--check` fails on
one stale manifest; no `build` script until #5; copilot's `helpers.mjs` merged into the existing one
(`run()` with no shell) and `helpers.test.mjs`; a fake `agy` with `--version` and `login --status`
only, its behaviour set by an environment variable (both followed `tasks.md`, not this issue's
"version and help"); copilot's CI workflow with the three-OS matrix, pinned actions,
`persist-credentials: false` and no `agy` install; `.gitignore` needs no change; `UPSTREAM.md` at
`db52e28`; the README differences; T019's change to the "Before the plugin exists" rule.

**Where they differ, and what Claude took:**

- Copilot added `tests/fake-agy-fixture.test.mjs`, which runs the fake and checks each answer.
  Taken: the fake has no other user until #4 (T030), so without it a broken fake would pass CI. T014 now
  says so.
- Copilot saw that T017 puts the copilot PRs of research.md §8 in `UPSTREAM.md`, while
  `docs/development.md` "Sister repo" says `UPSTREAM.md` tracks only codex-plugin-cc. Taken: the
  copilot list is its own section, outside the upstream sync, and that doc sentence says so. T017
  now says so.
- Copilot suggested `npm install --package-lock-only`, which updates the lockfile without making
  `node_modules/`. Taken; T010 only asks for the lockfile to be updated.
- Codex noted that the existing `spec-review-page` tests need a Python in CI (one test fails in CI
  when there is none). The GitHub runners have Python 3 on all three systems, and copilot-plugin-cc
  runs the same test there, so no CI step is added. CI on this PR is the proof.
- Codex asked to check that the branch can be added as a marketplace (the Phase 2 checkpoint).
  Claude runs `claude plugin marketplace add` with a throwaway `CLAUDE_CONFIG_DIR`, so the owner's
  own Claude settings do not change.
- Claude also takes copilot's later fixture fixes at `5fef77a`: the npm-style `.cmd` wrapper on
  Windows that copilot's `resolveLauncher` reads (#4 ports it), and a `buildEnv` that drops the
  machine's sign-in variables, so a test never uses a real login.

**Plan review:** Codex and Copilot reviewed the merged plan in 18 rounds, until both approved. The confirmed findings are in `tasks.md` Phase 2 (T007 to T020), the matching rows of `plan.md` and `call-site-map.md`, and the dated entries in `spec.md` and `research.md` §8. Rejected: a stricter SemVer check and a bump that checks every file first (both change upstream behaviour), tests of a read-only manifest (not reliable on Windows or as root), and more inputs for rules that a test already covers.

## Review rounds

Review round (`code-review`, Codex, Copilot): 3 rounds, last result approve per reviewer. Rejected findings:
- code-review: a bump that fails partway leaves the manifests half updated: checking every file before the first write changes upstream's write order (Principle I), as the plan review decided.
- Codex: a `plugin.json` whose root is an array lets the bump exit 0: the fix changes upstream's script (Principle I), and `npm run check-version` in CI catches the mismatch.
- Copilot: `buildEnv` with no `PATH`, or with a `Path` key in `extra`, can make a bad `PATH`: it works as copilot does, the override part was rejected in the plan review, and the test runner always has a `PATH`.

PR review: 1 round, done (Copilot: no findings; CodeRabbit: summary only, no findings).

Closes #3

***

**Comment** by `coderabbitai[bot]`, 2026-12-19T00:10:44Z, https://github.com/tmathura/antigravity-plugin-cc/pull/13#issuecomment-7857045400

<!-- coderabbit-ai-generated:v1 -->

<!-- This is an auto-generated comment: summarize by coderabbit.ai -->
<!-- walkthrough_start -->

<details>
<summary><strong>Walkthrough</strong></summary>
<dl>
<dd>
<br>

The repository adds a version 0.1.0 Antigravity marketplace plugin, version-management commands, test utilities, and cross-platform CI. Workflow guidance and port-tracking documents are updated to describe the new repository state and ticket scope.

**Changes: Antigravity plugin foundation**

|Layer / File(s)|Summary|
|:---|:---|
|**Marketplace and plugin baseline** <br> `.claude-plugin/marketplace.json`, `plugins/antigravity/*`, `package.json`, `README.md`, `NOTICE`|Adds marketplace and plugin metadata for version 0.1.0, release notes, license notices, and a repository status update.|
|**Version management and validation** <br> `scripts/bump-version.mjs`, `package.json`, `tests/bump-version.test.mjs`|Adds commands to update or check version fields across four manifests. Tests cover updates, mismatches, invalid arguments, and malformed or missing manifest data.|
|**Fake CLI and test helpers** <br> `tests/fake-agy-fixture.mjs`, `tests/fake-agy-fixture.test.mjs`, `tests/helpers.mjs`, `tests/helpers.test.mjs`|Adds a fake `agy` executable, environment setup, helper functions, and tests for CLI responses, platform launch behavior, and argument handling.|
|**CI and repository workflow guidance** <br> `.github/workflows/pull-request-ci.yml`, `.claude/skills/*`, `CLAUDE.md`, `README.md`, `docs/development.md`|Adds CI for pull requests and pushes to `main` on Ubuntu, macOS, and Windows. Updates command, merge, layout, and repository-status guidance.|
|**Port tracking and ticket records** <br> `UPSTREAM.md`, `.specify/specs/002-antigravity-plugin-port/*`, `docs/development.md`|Updates port plans, task records, call-site maps, research, and review records. Adds upstream and sister-repository tracking.|

**Estimated code review effort:** 3 (Moderate) | ~25 minutes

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
Verify needs a billing update. Ask a billing admin to review Agent access. [Open billing](<https://app.coderabbit.ai/settings/billing?orgId=0b20bd7d-0a87-4a0b-9360-a3dc3b53d982&orgProvider=github>)
<!-- verify-funding-notice:end -->
<!-- verify_invitation_end -->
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
- **Plan**: Free
- **Run ID**: `c6172fd0-92dd-406a-8b92-bb39031f4b04`

</dd>
</dl>
</details>

<details>
<summary><strong><picture><source media="(prefers-color-scheme: dark)" srcset="https://storage.googleapis.com/coderabbit_public_assets/review-comment-icons-v1/git-commit-horizontal-dark.svg"><img src="https://storage.googleapis.com/coderabbit_public_assets/review-comment-icons-v1/git-commit-horizontal.svg" width="16" height="16" align="absmiddle" alt=""></picture> Commits</strong></summary>
<dl>
<dd>
<br>

Reviewing files that changed from the base of the PR and between bfb881b53aa2f22b34351251e4b6908c60ecba49 and 45f4dce47ba01f73285920bce8395acc4b0b6812.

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
<summary><strong><picture><source media="(prefers-color-scheme: dark)" srcset="https://storage.googleapis.com/coderabbit_public_assets/review-comment-icons-v1/file-plus-corner-dark.svg"><img src="https://storage.googleapis.com/coderabbit_public_assets/review-comment-icons-v1/file-plus-corner.svg" width="16" height="16" align="absmiddle" alt=""></picture> Files selected for processing: 26</strong></summary>
<dl>
<dd>
<br>

* `.claude-plugin/marketplace.json`
* `.claude/skills/workflow-auto/SKILL.md`
* `.claude/skills/workflow-common/REFERENCE.md`
* `.github/workflows/pull-request-ci.yml`
* `.specify/specs/002-antigravity-plugin-port/call-site-map.md`
* `.specify/specs/002-antigravity-plugin-port/plan.md`
* `.specify/specs/002-antigravity-plugin-port/research.md`
* `.specify/specs/002-antigravity-plugin-port/review.html`
* `.specify/specs/002-antigravity-plugin-port/spec.md`
* `.specify/specs/002-antigravity-plugin-port/tasks.md`
* `CLAUDE.md`
* `NOTICE`
* `README.md`
* `UPSTREAM.md`
* `docs/development.md`
* `package.json`
* `plugins/antigravity/.claude-plugin/plugin.json`
* `plugins/antigravity/CHANGELOG.md`
* `plugins/antigravity/LICENSE`
* `plugins/antigravity/NOTICE`
* `scripts/bump-version.mjs`
* `tests/bump-version.test.mjs`
* `tests/fake-agy-fixture.mjs`
* `tests/fake-agy-fixture.test.mjs`
* `tests/helpers.mjs`
* `tests/helpers.test.mjs`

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


<!-- [left out: 23828 characters of encoded text] -->

<!-- internal state end -->

***

**Review (COMMENTED, on commit `45f4dce47ba01f73285920bce8395acc4b0b6812`)** by `copilot-pull-request-reviewer[bot]`, 2026-12-19T00:13:18Z, https://github.com/tmathura/antigravity-plugin-cc/pull/13#pullrequestreview-6420134177

<!-- ccr-overview-v2 -->

### 🟢 Approval recommended

No active review issues block approval of the plugin and test infrastructure changes.

**No open issues** 🎉

<details>
<summary><strong>What changed in this PR</strong></summary>

Establishes the infrastructure for #3, giving later runtime and adapter work a valid, empty plugin and cross-platform test foundation.

**Changes:**
- Adds the `0.1.0` marketplace and plugin, licensing, and version-management tooling.
- Adds shared test helpers, a fake `agy` CLI, and CI on Ubuntu, macOS, and Windows.
- Updates upstream tracking, specifications, and workflow guidance; the build remains deferred to #5.

| File | Description |
| ---- | ----------- |
| `UPSTREAM.md` | Records upstream files and sister-repository fixes. |
| `tests/​helpers.test.mjs` | Tests shell-free argument handling. |
| `tests/​helpers.mjs` | Adds shared fixture and diff helpers. |
| `tests/​fake-agy-fixture.test.mjs` | Tests fake responses and environment isolation. |
| `tests/​fake-agy-fixture.mjs` | Adds the configurable fake CLI. |
| `tests/​bump-version.test.mjs` | Covers version checks, updates, and failures. |
| `scripts/​bump-version.mjs` | Checks and updates manifest versions. |
| `README.md` | Updates project status and port differences. |
| `plugins/​antigravity/​NOTICE` | Records attribution and plugin changes. |
| `plugins/​antigravity/​LICENSE` | Includes Apache-2.0 licensing. |
| `plugins/​antigravity/​CHANGELOG.md` | Records the starter version. |
| `plugins/​antigravity/​.claude-plugin/​plugin.json` | Defines the empty plugin. |
| `package.json` | Sets version and version-management scripts. |
| `package-lock.json` | Aligns package version metadata. |
| `NOTICE` | Lists changed root files. |
| `docs/​development.md` | Updates CI and upstream-tracking guidance. |
| `CLAUDE.md` | Updates layout and available checks. |
| `.specify/​specs/​002-antigravity-plugin-port/​tasks.md` | Records completed and refined infrastructure tasks. |
| `.specify/​specs/​002-antigravity-plugin-port/​spec.md` | Records plan-review clarifications. |
| `.specify/​specs/​002-antigravity-plugin-port/​research.md` | Documents planning decisions. |
| `.specify/​specs/​002-antigravity-plugin-port/​plan.md` | Aligns Phase 2 scope. |
| `.specify/​specs/​002-antigravity-plugin-port/​call-site-map.md` | Refines infrastructure port mappings. |
| `.github/​workflows/​pull-request-ci.yml` | Adds three-platform tests and version checks. |
| `.claude/​skills/​workflow-common/​REFERENCE.md` | Limits temporary check exemptions to the build. |
| `.claude/​skills/​workflow-auto/​SKILL.md` | Removes the post-merge CI exemption. |
| `.claude-plugin/​marketplace.json` | Defines the marketplace and plugin source. |
| `.specify/​specs/​002-antigravity-plugin-port/​review.html` | This file's changes may not have been reviewed. |
</details>

<sub>Review effort: Balanced</sub>
