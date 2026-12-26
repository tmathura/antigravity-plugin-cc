---
kind: "pull"
number: 12
title: "[#2] Choose the agy transport and map the Codex calls"
state: "merged"
draft: false
labels: []
author: "tmathura"
created_at: "2026-12-18T15:46:46Z"
closed_at: "2026-12-18T21:37:34Z"
merged_at: "2026-12-18T21:37:34Z"
merge_commit: "bfb881b53aa2f22b34351251e4b6908c60ecba49"
head: "feature/2-agy-transport-codex-calls"
base: "main"
url: "https://github.com/tmathura/antigravity-plugin-cc/pull/12"
headings: ["Problem","Change","Testing","Plan comparison","Review rounds","Summary by CodeRabbit"]
version_set: null
release_runs: []
---

# PR #12: [#2] Choose the agy transport and map the Codex calls

Raw copy from GitHub. Do not edit: `npm run history -- export` rewrites this file.

***

**Body** by `tmathura`, 2026-12-18T15:46:46Z, https://github.com/tmathura/antigravity-plugin-cc/pull/12

## Problem

The port of openai/codex-plugin-cc v1.0.6 needs an `agy` transport and a map of every upstream
Codex call before any plugin code exists. The constitution (Principle III) asks the feature spec to
choose the transport. The `agy` docs give no read-only mode, `agy -p` defaults to `auto` (which
approves workspace edits), and a refused tool still exits 0, so a read-only review has to be built
from documented settings plus checks on the output. Issue #2 lists the open points.

## Change

Docs and planning only; no plugin code.

- `.specify/memory/constitution.md` 2.0.0: Principle IV now uses copilot-plugin-cc's wording,
  adapted for `agy` (owner decision). It keeps "reviews never change the repo or any remote" and
  drops the "no run may read outside the workspace" rule. MAJOR bump, because a principle changes
  meaning.
- `.specify/specs/002-antigravity-plugin-port/`: the port spec, plan, research (with the live `agy`
  1.6.0 runs on Windows), data model, contracts for the `agy` CLI usage and the companion CLI, the
  call-site map, quickstart, tasks for tickets #3 to #9, and the generated `review.html`.
- Transport: print mode with `stream-json` in and out, a plugin-owned `agy` home per profile,
  `--settings` deny rules, a named agent with a fixed tool list, an `init` check before the prompt,
  and a stream guard that stops a run on any tool or path outside its profile. Everything else
  matches copilot-plugin-cc (owner decision); the dropped items are in spec.md "Accepted limits,
  same as copilot-plugin-cc".
- `README.md`: points to the spec.

No contract, schema, CLI flag or infrastructure in the shipped plugin changes: the plugin does not
exist yet.

## Testing

- `npm ci --include=dev` and `npm test`: 149 passed, 0 failed.
- Skipped, because the plugin does not exist until ticket #3 (REFERENCE.md "Before the plugin
  exists"): `npm run build`, `npm run check-version` and `claude plugin validate .`. There is no CI
  yet.
- `/speckit-analyze`: no CRITICAL issue after the last round.
- The live `agy` checks the spec relies on are recorded in research.md §9 (Windows only). Points
  not checked live are listed there and in plan.md's Constitution Check.

## Plan comparison

Codex and Copilot each wrote a blind plan from the issue alone. Neither could run `agy` (it was not
on their PATH), so both planned the live checks without results.

**Where they agree with Claude's plan:** all three put the work in
`.specify/specs/002-antigravity-plugin-port/` with no plugin code; run the live checks on Windows
from Node with no shell and a time limit; test a planted permissive `settings.json`, repo settings,
the `auto` default and a harmless repo hook; check the three sign-in routes and a refused tool with
exit 0; keep `transfer` only if `agy` documents a transcript import; list the copilot-plugin-cc
fixes by PR (Codex named #148, #154, #37 and #145); one phase per ticket #3 to #9 with failure-path
tests; `/speckit-analyze` with no critical issue.

**Where they differ:**

- Codex preferred stream JSON if it can prove the controls before the prompt is accepted. The live
  checks showed it can: with `--input-format stream-json`, the `init` event arrives before any
  prompt is sent (T9). Taken: the transport is print mode with stream-JSON input and output.
- Codex and Copilot planned to compare ACP live too. Claude did not run ACP live: its permission
  request methods are not documented, so Principle IV's fail-closed callback cannot be built on it,
  and the docs say ACP loads the same hooks. The comparison uses the docs for ACP (research.md §3).
- Copilot suggested leaving `README.md` alone. Claude updates one paragraph of it: the README says
  "Not decided yet ... Ticket #2 decides", which would be wrong after this ticket.
- Copilot suggested a separate data model for ACP events. Not needed once ACP was rejected.

**What the live checks added that no plan foresaw:** `plan` mode writes files; a repo's `.agents`
hooks and MCP servers run in print mode, also through `--add-dir` and from a parent folder up to the
repo root, with no documented off switch (T5, T6, T24). So reviews run in an empty folder with an
agent that has no tools and get their context in the prompt, and every run refuses when `agy`
customization files are in reach. A plugin-owned `agy` home turns off the user's settings, hooks and
agents.

Decisions made for the owner by the workflow-auto run, listed under "To verify" in its report: the
transport, the review design without tools, the refusal of tasks in repos with `.agents`, the
`--help` flag check in place of a version floor, and dropping `transfer` and `--effort`.

## Review rounds

Plan review (Codex, Copilot): 48 rounds, recorded in spec.md.
Review round (`code-review`, Codex, Copilot): 26 rounds. The owner ended the loop after round 26.
Last result: Copilot approve (rounds 24, 25 and 26); Codex needs-attention, every finding fixed;
`code-review` two findings, both fixed. Rejected findings:

- Codex: the release can pass without a real-CLI temp-folder check on macOS and Linux: the release run is done only on the owner's Windows system (RELEASE.md "Where"), as in copilot-plugin-cc; the temp variables and the guard's path check close the temp folder (plan review), and research §9 lists the macOS and Linux behaviour as not checked live.
- Codex: a task can keep the Gemini API key it read from a workspace file in agy's conversation store: rejected in plan review round 16; a task reads workspace files by design, as upstream does, removing the store would break resume, and docs/operations.md says where it is and how to delete it.
- Codex: the ADC and Gemini API key routes are proven only against the fake, while the constitution asks the port spec to prove the check per route: settled in the plan review; research §5 gives the documented check for each route with live negative runs, and the "ready" answers of both routes are listed under "To verify" (this machine has neither route set up).
- Codex: runs should pass --no-server, since a local session can attach to a running Remote Control and a cancel would then not stop the work: --no-server is only in --help and the 1.6.0 launch post, not in the CLI docs (Principle III), and the docs make Remote Control opt-in per instance; plugin runs use their own agy home; whether such a run can attach to a Remote Control in the user's home is listed under "To verify".
- Codex: the ported git root helpers trim a trailing non-breaking space from a workspace path and can pick a sibling checkout: matches copilot's git.mjs at 5fef77a (lines 111 and 115 trim rev-parse --show-toplevel); owner decision to match copilot outside the agy read-only protections.
- Codex: a non-colocated Jujutsu workspace's git store under .jj is not denied to write tasks: an accepted limit, same as copilot-plugin-cc ("Write tasks and git's own files", owner decision to match copilot outside the agy protections); the row now names the Jujutsu store.
- Codex: a relative PATH entry can make the version check and the run launch different agy files: matches copilot's resolveLauncher, which returns the bare name on macOS and Linux; owner decision to match copilot-plugin-cc outside the agy read-only protections.
- Codex: a failed pid save plus a failed stop leaves a pid no cancel can find: matches copilot's guardCopilotStart, which also only reports the surviving pid in that double failure; owner decision to match copilot-plugin-cc.
- Codex: the transport decision lacks a live ACP run: settled in the plan comparison and plan review; ACP's permission request methods are not documented, so a fail-closed approval callback cannot be built on it (Principle III), and it loads the same repo customizations (research.md 3).
- Codex: a SUCCESS result with a blank response completes with no answer: matches copilot; the ported render.mjs says the run returned no final message and the gate blocks on no output (copilot 5fef77a render.mjs and stop-review-gate-hook.mjs).
- /speckit-analyze: research.md has no case rule for the .git segment: it has, in the paragraph after the two guard bullets (research.md §4).
- Codex: plan.md marks Principle III met while the guard needs the undocumented Path field: answered in plan review round 3 and rejected in round 38; the dependency is listed under "To verify" and fails closed.
PR review: 1 round so far. Copilot: 2 findings (the transport claim in spec.md, the missing Look-ups section on the review page), both fixed; CodeRabbit: no findings.

Closes #2


<!-- This is an auto-generated comment: release notes by coderabbit.ai -->

<!-- coderabbit-ai-generated:v1 -->

## Summary by CodeRabbit

* **Documentation**
  * Added setup, authentication, CLI requirements, usage guidance, and validation steps for the Antigravity plugin.
  * Updated README guidance on authentication routes, repository conditions that may prevent runs, and the unavailable transcript-transfer command.
  * Added specifications and reference materials for reviews, tasks, background jobs, safety checks, and release validation. These documents describe planned behavior and do not confirm that the features are implemented.
  * Updated the documented read-only run requirements and the project’s constitution version.

<!-- end of auto-generated comment: release notes by coderabbit.ai -->

***

**Comment** by `coderabbitai[bot]`, 2026-12-18T15:47:00Z, https://github.com/tmathura/antigravity-plugin-cc/pull/12#issuecomment-7845463922

<!-- coderabbit-ai-generated:v1 -->

<!-- This is an auto-generated comment: summarize by coderabbit.ai -->
<!-- walkthrough_start -->

<details>
<summary><strong>Walkthrough</strong></summary>
<dl>
<dd>
<br>

This change adds specification, research, contract, and planning documents for a proposed Antigravity plugin port. It documents the selected print-mode transport, runtime requirements, delivery phases, and release checks. It also updates the constitution and README. No plugin implementation is added.

**Changes: Antigravity plugin port**

|Layer / File(s)|Summary|
|:---|:---|
|**Transport design and requirements** <br> `.specify/specs/002-antigravity-plugin-port/research.md`, `spec.md`, `review.html`|The research and draft specification describe print-mode stream JSON, run profiles, safeguards, accepted limits, and open verification items. The HTML companion presents the specification and source references.|
|**Runtime contracts and port mapping** <br> `.specify/specs/002-antigravity-plugin-port/call-site-map.md`, `contracts/*`, `data-model.md`|The documents describe CLI checks, run and job handling, profiles, stream validation, companion commands, failure outcomes, and mappings from upstream components.|
|**Delivery plan and validation** <br> `.specify/specs/002-antigravity-plugin-port/plan.md`, `tasks.md`, `checklists/requirements.md`, `quickstart.md`|The plan and task list define delivery phases and validation work. The checklist records requirement-readiness notes, and the quickstart describes release checks.|
|**Constitution and README updates** <br> `.specify/memory/constitution.md`, `README.md`|The constitution updates Principle IV, its version, and amendment date. The README records the transport decision, stated limits, and an untested credentials route.|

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
- **Run ID**: `d9852fdf-c5d3-4e97-b325-49905b33da80`

</dd>
</dl>
</details>

<details>
<summary><strong><picture><source media="(prefers-color-scheme: dark)" srcset="https://storage.googleapis.com/coderabbit_public_assets/review-comment-icons-v1/git-commit-horizontal-dark.svg"><img src="https://storage.googleapis.com/coderabbit_public_assets/review-comment-icons-v1/git-commit-horizontal.svg" width="16" height="16" align="absmiddle" alt=""></picture> Commits</strong></summary>
<dl>
<dd>
<br>

Reviewing files that changed from the base of the PR and between fa403f11ed33c38dc79cc397d9253f692a790f8c and 3a1bf6912601dba58433e56f2a11398d829d55e8.

</dd>
</dl>
</details>

<details>
<summary><strong><picture><source media="(prefers-color-scheme: dark)" srcset="https://storage.googleapis.com/coderabbit_public_assets/review-comment-icons-v1/file-plus-corner-dark.svg"><img src="https://storage.googleapis.com/coderabbit_public_assets/review-comment-icons-v1/file-plus-corner.svg" width="16" height="16" align="absmiddle" alt=""></picture> Files selected for processing: 2</strong></summary>
<dl>
<dd>
<br>

* `.specify/specs/002-antigravity-plugin-port/review.html`
* `.specify/specs/002-antigravity-plugin-port/spec.md`

</dd>
</dl>
</details>

<details>
<summary><strong><picture><source media="(prefers-color-scheme: dark)" srcset="https://storage.googleapis.com/coderabbit_public_assets/review-comment-icons-v1/file-similar-dark.svg"><img src="https://storage.googleapis.com/coderabbit_public_assets/review-comment-icons-v1/file-similar.svg" width="16" height="16" align="absmiddle" alt=""></picture> Files skipped from review as they are similar to previous changes: 1</strong></summary>
<dl>
<dd>
<br>

* .specify/specs/002-antigravity-plugin-port/review.html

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


<!-- [left out: 24844 characters of encoded text] -->

<!-- internal state end -->

***

**Review (COMMENTED, on commit `fa403f11ed33c38dc79cc397d9253f692a790f8c`)** by `copilot-pull-request-reviewer[bot]`, 2026-12-18T21:26:52Z, https://github.com/tmathura/antigravity-plugin-cc/pull/12#pullrequestreview-6418343212

<!-- ccr-overview-v2 -->

### 🟡 Changes recommended

The spec and generated review page misstate write-profile protections, and the page’s “Look-ups” link points to a missing section.

<details open>
<summary><strong>2 open issues</strong></summary>

- <picture><source media="(prefers-color-scheme: dark)" srcset="https://github.githubassets.com/static/images/icons/copilot-code-review/low-v2-dark.svg"><source media="(prefers-color-scheme: light)" srcset="https://github.githubassets.com/static/images/icons/copilot-code-review/low-v2-light.svg"><img src="https://github.githubassets.com/static/images/icons/copilot-code-review/low-v2-light.png" alt="Low severity" width="62" height="18" align="texttop"></picture> [Add the missing lookup section or remove its link](https://github.com/tmathura/antigravity-plugin-cc/pull/12#discussion_r4983491849) · New
- <picture><source media="(prefers-color-scheme: dark)" srcset="https://github.githubassets.com/static/images/icons/copilot-code-review/low-v2-dark.svg"><source media="(prefers-color-scheme: light)" srcset="https://github.githubassets.com/static/images/icons/copilot-code-review/low-v2-light.svg"><img src="https://github.githubassets.com/static/images/icons/copilot-code-review/low-v2-light.png" alt="Low severity" width="62" height="18" align="texttop"></picture> [Clarify write-profile file-change permissions in claims](https://github.com/tmathura/antigravity-plugin-cc/pull/12#discussion_r4983491912) · New
</details>

<details>
<summary><strong>What changed in this PR</strong></summary>

Defines the design for porting codex-plugin-cc to Antigravity before plugin implementation begins.

**Changes:**
- Chooses stream-JSON print mode and documents safety controls, evidence and limits.
- Maps upstream calls and plans implementation and validation for tickets #3–#9.
- Updates the constitution and README to reflect the design.

| File | Description |
| ---- | ----------- |
| README.md | Summarizes transport, restrictions and testing limits. |
| .specify/​specs/​002-antigravity-plugin-port/​tasks.md | Defines phased implementation and test tasks. |
| .specify/​specs/​002-antigravity-plugin-port/​spec.md | Records requirements, decisions and accepted limits. |
| .specify/​specs/​002-antigravity-plugin-port/​research.md | Documents transport comparisons and live checks. |
| .specify/​specs/​002-antigravity-plugin-port/​quickstart.md | Defines release validation steps. |
| .specify/​specs/​002-antigravity-plugin-port/​plan.md | Describes architecture and constitution alignment. |
| .specify/​specs/​002-antigravity-plugin-port/​data-model.md | Defines jobs, state and run profiles. |
| .specify/​specs/​002-antigravity-plugin-port/​contracts/​companion-cli.md | Specifies companion commands and outputs. |
| .specify/​specs/​002-antigravity-plugin-port/​contracts/​agy-cli-usage.md | Specifies CLI calls, events and failure handling. |
| .specify/​specs/​002-antigravity-plugin-port/​checklists/​requirements.md | Records specification readiness checks. |
| .specify/​specs/​002-antigravity-plugin-port/​call-site-map.md | Maps upstream functionality to the planned port. |
| .specify/​memory/​constitution.md | Revises safety requirements and bumps the constitution version. |
| `.specify/​specs/​002-antigravity-plugin-port/​review.html` | This file's changes may not have been reviewed. |
</details>

<sub>Review effort: Balanced</sub>

***

**Review (COMMENTED, on commit `3a1bf6912601dba58433e56f2a11398d829d55e8`)** by `tmathura`, 2026-12-18T21:32:34Z, https://github.com/tmathura/antigravity-plugin-cc/pull/12#pullrequestreview-6418413121

_(empty)_

***

**Review (COMMENTED, on commit `3a1bf6912601dba58433e56f2a11398d829d55e8`)** by `tmathura`, 2026-12-18T21:32:36Z, https://github.com/tmathura/antigravity-plugin-cc/pull/12#pullrequestreview-6418413444

_(empty)_

***

**Review (COMMENTED, on commit `3a1bf6912601dba58433e56f2a11398d829d55e8`)** by `copilot-pull-request-reviewer[bot]`, 2026-12-18T21:36:57Z, https://github.com/tmathura/antigravity-plugin-cc/pull/12#pullrequestreview-6418458031

<!-- ccr-overview-v2 -->

### 🔵 Needs a closer look

Owner confirmation is needed for the security-sensitive permission boundary and transport trade-offs because platform/runtime safety assumptions remain unverified in this documentation-only snapshot.

**No open issues** 🎉

<details>
<summary><strong>2 resolved since last review</strong></summary>

- <picture><source media="(prefers-color-scheme: dark)" srcset="https://github.githubassets.com/static/images/icons/copilot-code-review/low-v2-dark.svg"><source media="(prefers-color-scheme: light)" srcset="https://github.githubassets.com/static/images/icons/copilot-code-review/low-v2-light.svg"><img src="https://github.githubassets.com/static/images/icons/copilot-code-review/low-v2-light.png" alt="Low severity" width="62" height="18" align="texttop"></picture> [Clarify write-profile file-change permissions in claims](https://github.com/tmathura/antigravity-plugin-cc/pull/12#discussion_r4983491912)
- <picture><source media="(prefers-color-scheme: dark)" srcset="https://github.githubassets.com/static/images/icons/copilot-code-review/low-v2-dark.svg"><source media="(prefers-color-scheme: light)" srcset="https://github.githubassets.com/static/images/icons/copilot-code-review/low-v2-light.svg"><img src="https://github.githubassets.com/static/images/icons/copilot-code-review/low-v2-light.png" alt="Low severity" width="62" height="18" align="texttop"></picture> [Add the missing lookup section or remove its link](https://github.com/tmathura/antigravity-plugin-cc/pull/12#discussion_r4983491849)
</details>

<sub>Review effort: Balanced</sub>

***

**Review thread on `.specify/specs/002-antigravity-plugin-port/review.html` line 120 (resolved)** by `copilot-pull-request-reviewer`, 2026-12-18T21:26:51Z, https://github.com/tmathura/antigravity-plugin-cc/pull/12#discussion_r4983491849

The page has no element with `id="lookup"`, so clicking “Look-ups” changes the URL without navigating to any content. Remove this entry or restore the corresponding section when generating the page.

***

**Reply in the thread** by `tmathura`, 2026-12-18T21:32:34Z, https://github.com/tmathura/antigravity-plugin-cc/pull/12#discussion_r4983549000

Fixed in 3a1bf69: the page now has the `lookup` section (glossary, requirements and success criteria in closed `<details>`), so the "Look-ups" link goes to it.

***

**Review thread on `.specify/specs/002-antigravity-plugin-port/spec.md` (resolved, outdated)** by `copilot-pull-request-reviewer`, 2026-12-18T21:26:51Z, https://github.com/tmathura/antigravity-plugin-cc/pull/12#discussion_r4983491912

The write profile permits file changes, so the claim that every profile denies them hides the transport tradeoff documented in research.md:62–67. Limit that claim to read-only profiles and note that ACP could add a pre-write path check for write tasks, while print mode relies on `agy`'s checks and a guard that acts afterward. Regenerate `review.html`, whose transport card at line 149 repeats the same claim.

***

**Reply in the thread** by `tmathura`, 2026-12-18T21:32:36Z, https://github.com/tmathura/antigravity-plugin-cc/pull/12#discussion_r4983549291

Fixed in 5708380: the clarification now says only the read-only profiles deny commands and file changes by rule. For the write profile, ACP would let the plugin check each file change's path before it runs; print mode relies on `agy`'s own check before each file tool and on the guard after it, and that trade-off is listed under "To verify" (research.md §3). The review page's transport card was rebuilt to match in 3a1bf69.
