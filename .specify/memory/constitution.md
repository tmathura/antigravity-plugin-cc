# antigravity-plugin-cc Constitution

This plugin lets Claude Code hand code reviews and coding tasks to the Google Antigravity CLI
(`agy`). It is a port of OpenAI's [codex-plugin-cc](https://github.com/openai/codex-plugin-cc)
(Apache-2.0). The baseline is v1.0.6, commit `db52e28f4d9ded852ab3942cea316258ae4ef346`.

The owner's [copilot-plugin-cc](https://github.com/tmathura/copilot-plugin-cc) ports the same
upstream to the GitHub Copilot CLI. It is the sister repo: a source of ideas and fixes, not an
upstream.

The rules below are ranked. If two rules conflict, Principle IV wins first, then Principle I. The
detailed conventions are in [docs/conventions.md](../../docs/conventions.md). The workflow steps are
in [docs/development.md](../../docs/development.md).

## Core Principles

### I. Upstream parity

- The repo MUST keep the upstream layout: the plugin in `plugins/antigravity/` and the marketplace file at
  the root.
- File names, command names, agent names, skill names and hook names MUST match upstream, with
  `codex` changed to `antigravity`.
- User-visible behaviour MUST match upstream wherever `agy` supports it.
- Module boundaries and function names MUST match upstream where the `agy` transport allows it.
- A change from upstream is allowed only for one of these reasons: `agy` cannot do the same thing,
  security, correctness, or platform support. Each change MUST be listed in the README section
  "Differences from the Codex plugin", with its reason.

Why: the owner follows upstream releases. An upstream change must land in the same place here.

### II. Only reviewed code

- Code MUST come from one of five sources: code written in this repo, code ported from upstream
  codex-plugin-cc, code ported from the sister repo copilot-plugin-cc, the Spec Kit files already in
  the repo, or repo tooling outside the plugin that the owner wrote in another of the owner's own
  repos.
- Code from other Antigravity ports, such as other Antigravity plugins for Claude Code, MUST NOT be
  copied. Those repos are read for ideas only.
- Code that is in the repo already MUST be used before new code is written. It MUST NOT be copied.
  The exception is code that mirrors upstream codex-plugin-cc: it keeps the upstream module
  boundaries (Principle I), also when that means a copy.
- A copy that is on `main` already, and that the change does not need, is out of the scope of the
  change.
- Other Antigravity plugins for Claude Code MUST NOT be installed. Review tools that the owner
  chooses, such as the Codex and Copilot plugins used in the workflow, are allowed.
- The plugin MUST NOT have runtime npm dependencies. It uses Node built-ins only.
- A devDependency is allowed only for build or test. Its PR MUST give the reason.
- A PR that brings in upstream code MUST list the files and the upstream commit. A PR that brings in
  code from the sister repo MUST list the files and the copilot-plugin-cc commit. A PR that brings
  in the owner's tooling from another repo MUST list the files and name that repo. Each MUST say
  that someone read them line by line.

### III. Antigravity CLI through documented interfaces only

- The plugin MUST use only the commands, flags, settings keys, output formats and protocols in the
  official Antigravity CLI docs (antigravity.google/docs/cli). This includes print mode (`-p`),
  `--output-format json` and `stream-json`, `--settings`, the permission rules, and ACP (`agy acp`).
- Every `agy` call MUST go through one adapter module, the match for upstream
  `scripts/lib/codex.mjs`.
- Only that module builds `agy` arguments and settings and decides permissions. A transport helper
  that it uses MUST NOT be imported by any other module. The helper only starts the process and
  reads its output.
- A feature spec chooses the transport. It MUST compare the options on permission control
  (permission rules, modes, the terminal sandbox), streaming, cancel, conversations, Windows support
  and CLI version support first. Closeness to upstream comes second.
- The supported `agy` versions MUST be documented.
- `setup` MUST give a clear error when the CLI is missing, the version is not supported, or the user
  is not signed in. The port spec MUST prove how to check sign-in for each documented route
  (`agy login`, `GEMINI_API_KEY`, `AGY_ADC_AUTH`), because `agy login --status` may know only the
  first.

### IV. Safe by default

- `review`, `adversarial-review`, the review gate and a task without `--write` are read-only runs.
  A read-only run MUST NOT change the target repo or any remote. The `agy` controls MUST enforce
  this: the plugin's own `agy` home for each profile, the agent's tool list, the deny rules and the
  mode. Words in the prompt are not enough.
- If a run cannot be made read-only, it MUST refuse to run.
- The only files a read-only run may write are the plugin's own job files.
- `agy -p` runs in `auto` mode when no mode is set (v1.5.7 and later). The adapter MUST set the mode
  and the permission rules on every call. It MUST NOT rely on the CLI defaults or on the user's
  `settings.json`.
- Before the prompt runs, the adapter MUST check in the run's `init` event that `agy` took the
  plugin's rules. If it cannot, the run MUST refuse to run.
- A refused tool in print mode does not change the exit code. The adapter MUST NOT judge a run by its
  exit code alone.
- A read-only run MUST stop its `agy` process at once when the output shows a permission mode that
  is not read-only, or the start of a tool outside its profile. The run then fails.
- `agy` loads a repo's `.agents`, `.agent`, `_agents` and `_agent` folders and its
  `.gemini/config.json` with no documented way to turn them off, and they can run code or change
  settings. Every run MUST refuse to run when its working folder, or a parent folder up to the repo
  root, has one of them.
- The companion MUST run read-only unless `--write` is passed. This matches the upstream `task`
  command. The rescue subagent may add `--write` under the upstream rule.
- `--write` MUST give the fewest `agy` permissions that do the job.
- `--dangerously-skip-permissions`, `--mode auto`, `toolPermission` `always-proceed`, or anything
  with the same effect, MUST NOT run outside a throwaway test repo without the user's approval. An
  approval never removes the rules for a read-only run.
- Tokens and other credentials MUST NOT appear in the repo, the job files or the logs. Sign-in stays
  with `agy login` or the variables in the Antigravity docs (`GEMINI_API_KEY`, `AGY_ADC_AUTH`).
- Private details, such as a home folder path or the name of a customer, MUST NOT appear in the
  repo. This also holds for the message of a commit and for the title and body of a PR. The list is in
  [SENSITIVE-TEXT.md](../../.claude/skills/workflow-common/SENSITIVE-TEXT.md).
- Child processes MUST start without a shell: `spawn` or `execFile` with an argument array. If
  Windows needs a `.cmd` shim, it MUST live in one helper. Tests MUST cover spaces and shell
  characters in the arguments.

### V. Cross-platform

- The plugin MUST work the same on macOS, Linux and Windows.
- If `agy` cannot run headless on a platform, the plugin MUST say so and stop, not hang.
- The runtime is Node ESM, version 22 or later. Paths go through `node:path`. The runtime has no
  shell-specific syntax.
- Repo scripts and the workflow MUST use bash (Git Bash on Windows). They MUST NOT use PowerShell or
  fixed paths.

### VI. Tested, including failure paths

- Tests MUST run with `node --test` and a fake `agy` CLI.
- A change MUST have tests for the failure paths it touches: a write blocked during a review, a
  missing CLI, no login, an unsupported version, broken or cut-off JSON output, a non-zero exit, a
  refused tool with exit 0, a run that reports a permission mode that is not read-only, a timeout, cancel with the child process stopped, and the review gate both when it blocks a stop and
  when it lets Claude stop.
- `claude plugin validate .` MUST pass.
- Before the GitHub release `vX.Y.Z` is published, a release run MUST run the plugin with
  `claude --plugin-dir` on a real git repo, on the owner's system (Windows today). The owner or
  Claude does it. The run comes after the PR that raises the version is merged, and uses a checkout
  of the merge commit that the tag will point to. The run covers a review, a review that tries a
  write while the user's `agy` settings allow everything (the write MUST be blocked), a background
  task with status and result, cancel, and the review gate. CI runs the automated tests on Windows
  and Linux. Its macOS job is paused (#26).
- Accepted risk: users install from `main`, so a user who updates from the marketplace can get a
  version before its release run, or one that failed it, until the fix ships.
- If the release run fails, that version gets no GitHub release, and its number is not used again.
  The fix is a new ticket and a new patch release, with its own release run.
- A release run that is not complete (a step that could not be judged) gives no GitHub release
  until the owner completes it. It does not use up the version number.

## Distribution, licensing and versioning

- The license is Apache-2.0. Before the first release, the repo MUST meet section 4 of the license:
  - ship `LICENSE`;
  - keep every upstream copyright, patent, trademark and attribution notice that applies;
  - copy the upstream `NOTICE` text that applies;
  - give each changed upstream file a clear notice that says it was changed.
  The port ticket decides how to mark files that cannot hold comments.
- The repo is its own plugin marketplace. Users install with
  `claude plugin marketplace add tmathura/antigravity-plugin-cc`, then
  `claude plugin install antigravity@tmathura-antigravity`.
- Plugin versions use SemVer, measured by what users see. The package, plugin and marketplace
  versions MUST match. A check script MUST enforce this. Every release MUST raise the version.
- The constitution has its own version.
- The plugin has these features: `review`, `adversarial-review`, `rescue`, `status`, `result`,
  `cancel`, `setup`, the `antigravity-rescue` subagent, and the optional Stop-hook review gate. The
  port spec decides whether `transfer` can be ported. A new feature MUST start with a spec.

## Development workflow

- Each change has one GitHub issue and one branch, `<type>/<n>-<slug>`, in its own worktree. Commit
  subjects are `[#n] Imperative description`. PRs are squash-merged into `main`.
- One exception is the export PR. After its own PR is merged, a ticket MAY have one more branch,
  `export/<n>-history`, with its own worktree and PR. A ticket MUST NOT have more than one open and more
  than one merged export PR. An export PR MUST hold only files that the history export command wrote
  ("History" in [docs/development.md](../../docs/development.md)). It needs no plan. A PR that holds a
  hand-written change is not an export PR and follows every rule of this section.
- A change MAY hold the refactor that it needs: existing code is moved or reshaped, for example so
  that a new caller can use it, and each existing caller keeps its behaviour. The plan, the spec or
  the bug notes MUST name it, with the callers that change and the reason. Any other refactor is its
  own ticket.
- A plan's Constitution Check MUST mark each principle as met (with the planned proof), not relevant
  (with the reason), or not met. "Not met" is allowed only where a principle allows a change. It then
  needs the owner's approval and a line in Complexity Tracking. Anything else needs an amendment.
- Test proof is checked at merge and at release, not at plan time.
- A PR is merged only when:
  - tests and CI pass, where they exist;
  - the Codex and Copilot review loop and the review loop of every bot reviewer on the PR have
    finished, or the PR says a reviewer was not available;
  - each finding is fixed, or recorded with the reason it was rejected.
- An export PR is merged without the Codex and Copilot review loop, because it holds no hand-written
  change. Every other condition above MUST still hold, and the PR MUST say that this loop did not run and
  why.
- `UPSTREAM.md` records the upstream commit that was last checked. It gives each upstream change a
  status: ported, pending, or skipped with a reason. The checked commit moves forward only when every
  change has a status.
- Pushes need the owner's approval. So does any permission bypass that Principle IV names
  (`--dangerously-skip-permissions`, `--mode auto`, `toolPermission` `always-proceed`, or the same
  effect) outside the test repo. Starting the
  ticket workflow counts as approval for that ticket's own pushes and PR, and for those of its export PR.
  The approval to merge the ticket's PR (the owner's answer to the merge question, or the start of
  `workflow-auto` without `--ask-merge`) also covers the merge of its export PR. The approval to publish a
  release (the owner's answer to the publish question, or the start of `workflow-auto` without
  `--ask-merge`) also covers the push of that version's tag on the merge commit.

## Governance

- This constitution comes before all other project rules and docs.
- To change it, open a ticket and a PR, and raise the version: MAJOR when a principle is removed or
  changes meaning, MINOR when a principle is added or grows, PATCH for wording.
- Every plan and every PR review checks the work against this constitution.

### Implementation-to-Spec Consistency (non-negotiable)

- Every session on a ticket branch MUST first read the ticket's planning files, also after a summary.
  They are the files of its spec folder (`.specify/specs/NNN-<name>/`) or bug folder
  (`.specify/bugs/NNN-<slug>/`) that "Session start" in [CLAUDE.md](../../CLAUDE.md) names. Of a large
  file it reads the headings and the sections that the step needs.
- While the feature is being built, the spec folder MUST describe the feature as it is being built.
- When the work departs from any file in the spec folder, in scope, approach, a decision, a count or
  the shape of a test, those files MUST be updated in the same commit as the code, before the PR is
  pushed.
- The update MUST give the date and the reason. It MUST keep the earlier decision as the rejected
  alternative.
- Each fact, such as a number, a rule, a contract shape or a decision, MUST be stated in one file of
  the folder. The other files link to it or give its id. A change is made in that file. A copy that is
  found in the change MUST be replaced by a link. Files that a feature adds, such as a call-site map,
  count too. The generated `review.md` does not count.
- The dated entry in `research.md` and under "Clarifications" in `spec.md` is the record, not a copy.
  A copy that a `/speckit-*` skill needs is allowed, and MUST change with its source. Examples are a
  field limit in a task, and the setup and test commands in `quickstart.md` that prove the feature.
- The steps to operate the plugin MUST be in `docs/operations.md`, not in a spec.
- A page built from the spec folder MUST be rebuilt in the same change.
- `/speckit-analyze` MUST run on the result.
- A change recorded only in a PR body or a commit message is a silent change. It is not allowed.
- Once the feature has merged, its spec folder is history. Later work does not update it.

Why: the agent trusts the spec folder at the start of each session. Each copy of a fact can go
stale, and reviews then find the copies one at a time.

**Version**: 2.5.0 | **Ratified**: 2026-12-17 | **Last Amended**: 2026-12-26
