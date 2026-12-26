# Development

How work moves from an idea to `main`. The rules behind these steps are in the
[constitution](../.specify/memory/constitution.md).

## Ticket workflow

1. Plan. (When the issue already exists, do this step later, in the worktree; see step 2.) Choose
   how by what the change touches ("touches the plugin" is the file test in "Release", below):

   | The change | Plan with |
   | --- | --- |
   | Touches the plugin and fixes a defect, also a bug fix ported from upstream | Spec Kit bug triage ("Bug fixes", below) |
   | Touches the plugin, anything else: new or changed behaviour, a refactor, prompt or skill text, a feature ported from upstream | The Spec Kit spec flow ("Using it", below) |
   | Does not touch the plugin: docs outside it, tests only, tooling, CI, Spec Kit, the workflow | Claude plan mode |

   A change to the plugin always uses Spec Kit, so its reasoning is committed with the code. A plan
   made in Claude plan mode is not saved as a file in the repo ("Where the reason is kept", below). If
   it is not clear which row fits, ask the owner. If a plan-mode ticket grows into plugin files, stop
   and plan it again with Spec Kit.

   Look for existing code first and use it. Do not copy it, but code that mirrors upstream keeps the
   upstream modules, also when that means a copy (constitution, Principle II). A change may hold a
   refactor that it needs and that keeps the behaviour of each existing caller. The plan names it, with
   the callers that change and the reason (constitution, "Development workflow").

   Before your plan is shown, each local reviewer writes its own plan from the issue text (or
   the task description) alone, while you plan. Compare the plans, take what is better into
   yours, and keep the comparison in the issue as `## Plan comparison`. A difference that needs a
   decision goes to the owner.

   The bug triage plan is `assessment.md` plus a Constitution Check that you write in it, because
   the assessment has none. Run the plan's Constitution Check. Have each local reviewer review the
   plan (for the spec flow: `spec.md`, `plan.md` and `tasks.md`), and apply their confirmed findings.
   Here and in steps 7 and 9, the owner decides about a finding that changes the scope ("Checking
   review findings" in `.claude/skills/workflow-common/REFERENCE.md`). This review runs in rounds and
   stops as step 7 does. Each round is a comment on the issue.
2. Open a GitHub issue from the plan, as "Tickets" (below) says, or use the one that already exists.
   If you planned with Spec Kit, add the issue number to the planning folder ("Folder names",
   below). Give the issue its type label before its branch is made. When the issue already exists,
   for example an upstream port, skip step 1 for now: make its branch (step 3), and then do step 1
   once, in the worktree. If planning shows the label was wrong, fix the label.
3. Make a branch `<type>/<n>-<slug>` from the latest `origin/main`, in its own worktree. The type is
   `bugfix` for an issue with the `bug` label, and `feature` for all others. The type is set when the
   branch is made; a later label fix does not rename the branch. If Spec Kit ran in the
   main checkout, move `.specify/specs/NNN-<name>/` and `.specify/feature.json`, or
   `.specify/bugs/NNN-<slug>/`, into the worktree before its first commit. The main checkout must then
   be clean.
4. Make the change, with its tests and docs. If the work departs from the spec, update the spec in
   the same commit ("Keeping the spec current", below). If the change is a release, raise the
   version and add the `CHANGELOG.md` entry ("Release", below).
5. Run `npm ci --include=dev` (it installs the dev dependencies that the build needs), then
   `npm run build`, `npm test`, `npm run check-version` and `claude plugin validate .`. They must
   pass. Do this before every commit, also in the review rounds below. The workflow skills run the
   same tests with a short report ("Commands" in `.claude/skills/workflow-common/REFERENCE.md`).
6. Commit with the subject `[#n] Imperative description`.
7. Review the branch in rounds. In each round, run these reviews at the same time:
   the branch review of each local reviewer (its file gives the call), and a code review of the diff
   with its check against `CLAUDE.md` and the docs it links to. Tell all of them, here and in step 9,
   to skip a `review.md` that `spec-review-page` built. Fix the confirmed findings, record rejected ones with the
   reason, test, and commit. Stop when every finding of the round was rejected in an earlier round and
   is rejected again, when all of them approve with no finding to fix, or when no finding of the round
   changes a requirement or a contract (the exact rule is in `.claude/skills/workflow-common/REVIEW-LOOP.md`). If a local reviewer is not set up, run this step and step 9 without it, and
   say so in the PR.
8. Before each push, also in step 9, build the spec review page of the planning folder once, unless
   it is up to date with the other Markdown there ("Spec review page" under "Checking review findings" in
   `.claude/skills/workflow-common/REFERENCE.md`). The page gets its own commit and no review round.
   Then open a PR into `main`. The online reviewers review each push.
9. Review the PR in rounds. In each round, read every review, including findings that are only in a
   review body or summary comment. Fix the confirmed findings, have each local reviewer review the
   fixes (this review stops as step 7 does), review the diff and check it against `CLAUDE.md`, test, commit and push. Answer and
   resolve every thread, then wait for the next reviews. Stop when no reviewer has findings and no
   thread is open, or when every finding left was rejected in an earlier round.
10. Squash-merge when every CI check passes. The ruleset on `main` ("Protect main + Copilot review")
    enforces this: a PR merges only when the jobs `CI (ubuntu-latest)` and
    `CI (windows-latest)` passed, CodeQL found no error alert and no security alert of high or
    critical level, every review thread is resolved, and its branch has the latest `main`. CodeQL
    runs through GitHub's default setup, with no workflow file. When `main` has moved on,
    merge `origin/main` into the branch, test, review, push, and wait for the reviews and CI again.

    The macOS job is paused, because GitHub often gave it no machine (#26). A defect that shows only
    on macOS is not found by CI until the job is on again. To turn it on again, in this order:

    1. Open a PR that adds `macos-latest` to the matrix in
       `.github/workflows/pull-request-ci.yml`. In the same PR, correct this step, the constitution
       (Principle VI), `README.md`, "Repo" in `.claude/skills/workflow-common/REFERENCE.md` and
       Step 9 in `.claude/skills/workflow-manual/pr-and-merge.md`.
    2. Merge that PR.
    3. Wait until the job `CI (macos-latest)` passes on `main`.
    4. Only then add `CI (macos-latest)` to the required checks of the ruleset. If it is required
       earlier, it blocks every PR that does not have the job yet.
11. Remove the worktree and the branch, and pull `main`. CI
    (`.github/workflows/pull-request-ci.yml`) also runs on each push to `main`, so the merge commit
    gets its own run. If the PR raised the plugin version, do the release run and, only if it and
    that CI run pass, publish the release ("Release", below).

The `workflow-*` Claude Code skills in `.claude/skills/` run these steps. Start with
`/workflow-manual`. `/workflow-auto` runs the open tickets, or one, from plan to merge without asking,
and reports what is not done; which tickets it takes and its options are in its skill. With
`/workflow-auto <n> <text>`, the text is the owner's instructions for that ticket.
`/workflow-auto new <task text>` plans a new task, creates its issue and runs it. The skills'
shared rules are in `.claude/skills/workflow-common/REFERENCE.md` and the files that its index
names. The long parts of `workflow-manual` (`resume.md`, `plan.md` and `pr-and-merge.md`) are next to
its `SKILL.md`. Each of those files is read at the step that needs it.
The list of the local and online reviewers, with how to add or remove one, is "Reviewers" in
`REFERENCE.md`.
The skills load only when this repo is open as the project in Claude Code. You can also follow the
steps by hand.

### Where the reason is kept

- The reason for a plan-mode change is in its squash commit on `main`. The message of that commit is the
  PR body, checked for secrets and private details
  (`.claude/skills/workflow-common/SENSITIVE-TEXT.md`).
- A decision that belongs to no ticket goes in `docs/decisions/`, one short file for each. Make the folder
  with the first record.

## Tickets

Each change has one GitHub issue on `tmathura/antigravity-plugin-cc`, assigned to the owner.
`workflow-ticket` makes it from the approved draft. An issue that already exists (an upstream
port, or one filed by hand) is made to match before its branch is made.

- **Title:** an imperative sentence that says what changes, for example "Keep equals signs in long
  option values". No ticket number, no type prefix such as "Bug:", and no full stop at the end.
- **Body:** these sections, in this order:
  1. `## Problem`: what is wrong or missing, with evidence (file and line, error text, a failing
     case).
  2. `## Expected behaviour`: what must happen instead.
  3. `## Solution requirements`: what the change must do and must not do.
  4. `## Acceptance criteria`: a checklist (`- [ ] ...`) that a reviewer can check.

  Other sections can follow, for example `## Constitution Check`. When the plan used Spec Kit, the
  last line names the planning folder ("Folder names", below).
- **Type label:** exactly one. Use the first that fits:
  1. `documentation`: a change to docs only, also when it corrects a mistake in the docs. Docs are
     `README.md`, `CLAUDE.md`, `UPSTREAM.md`, `docs/`, `.specify/specs/`, `.specify/bugs/` and the
     constitution. Text in the plugin (commands, skills, prompts) and the workflow skills are not
     docs;
  2. `bug`: a defect, also an upstream bug fix that is ported;
  3. `enhancement`: anything else: new or changed behaviour, a refactor, tests, tooling, CI,
     Spec Kit, the workflow.
- **Other labels:**
  - `question`: while the issue asks the owner to decide. Remove it when the owner has decided.
  - `duplicate`, `invalid`, `wontfix`: when the issue closes without its own change. Add a comment
    that says why, for a duplicate "Duplicate of #n".
  - `good first issue`, `help wanted`, `accessibility`: as GitHub defines them.

  Never create a new label.
- **Scope change:** when the scope has to change during the work, ask the owner first. Then edit the
  issue body, with the acceptance criteria that change, and add a dated line that says what changed and
  why. Put it above the folder line, if there is one. This holds too for a change that comes from the
  plan review or a later review round. The issue always has the criteria and the scope of the plan.
- **Upstream:** when the defect also exists in codex-plugin-cc and upstream has not fixed it, the
  owner reports it there, or finds the upstream issue that already reports it. The issue then gets
  a comment that starts "Reported upstream: openai/codex-plugin-cc#n". A port of an upstream fix
  needs no such comment.
- **Closing:** for an issue with its own change, the PR body has `Closes #n`, so the merge closes the
  issue. The PR body ("Change" and "Testing") says what was done and how it was checked. Close an issue
  with no change of its own (`duplicate`, `invalid`, `wontfix`) by hand, after its comment: as a
  duplicate, or as not planned.
- **Acceptance boxes:** tick a box only after the merge, when the merged PR or a later step, such as the
  release run, shows that the criterion is met. A criterion that is not met keeps its open box, and one
  comment on the issue says why, for all such criteria together. An issue that closes as duplicate, invalid
  or not planned keeps its boxes open.

## Spec Kit

The repo uses [Spec Kit](https://github.com/github/spec-kit) 1.1.3 with the Claude Code
integration (`.claude/skills/speckit-*`) and bash scripts (`.specify/scripts/bash/`). It has one
extension, the bundled `bug` extension ("Bug fixes", below).

### Using it

Run the skills in this order:

1. `/speckit-specify SPECIFY_FEATURE_DIRECTORY=.specify/specs/<name> <feature description>` writes
   `.specify/specs/<name>/spec.md`. Before the issue exists, use the name alone; when the issue
   exists, use `.specify/specs/NNN-<name>` ("Folder names", below).
2. `/speckit-clarify` (optional) asks the open questions in the spec. The owner answers them.
3. `/speckit-plan` writes `plan.md`.
4. `/speckit-tasks` writes `tasks.md`.
5. `/speckit-analyze` checks the spec, plan and tasks against each other. It is required, and runs until
   it is clean ("The analyze passes" in `.claude/skills/workflow-common/REFERENCE.md`).
6. `/speckit-implement` works through `tasks.md`.

`/speckit-checklist` (optional) writes a requirements checklist. Run it only after `/speckit-plan`.
Without a plan, its setup script stops with "plan.md not found". This is how Spec Kit works. The
skill and script stay unchanged so that upgrades keep working.

Things to know:

- The skills run the scripts in `.specify/scripts/bash/` directly, for example
  `.specify/scripts/bash/setup-plan.sh --json`. They work the same on macOS, Linux and Windows,
  because Claude Code's Bash tool uses Git Bash on Windows.
- `jq` is optional. Without it, the scripts use `printf` and `awk`.
- Git stores the scripts as executable (mode `100755`). If a script fails with "permission denied",
  run `chmod +x .specify/scripts/bash/*.sh`. If `git ls-files -s .specify/scripts/bash` then shows
  `100644`, also run `git add --chmod=+x .specify/scripts/bash/*.sh` and commit it.
- Specs live in `.specify/specs/NNN-<name>/`, where `NNN` is the issue number ("Folder names",
  below). Always pass the folder: `.specify/specs/NNN-<name>`, or `.specify/specs/<name>` while
  the issue does not exist yet. Without it, `/speckit-specify` still writes to `specs/` at the
  repo root, because its text is a managed file that this repo does not edit. It also numbers
  the new folder itself: the highest number in the root `specs/` folder plus one, or 001 when
  there is none. That is not the issue number. In a worktree, check that `.specify/feature.json`
  exists after it.
- `.specify/feature.json` points to the current spec. Each checkout has its own copy, and git ignores
  it. A new or resumed worktree has none, so `/speckit-plan`, `/speckit-analyze` and
  `/speckit-implement` fail with "Feature directory not found". To fix it, write
  `{"feature_directory": ".specify/specs/NNN-<name>"}` to `.specify/feature.json`. Always use a path from the
  repo root.
- Spec Kit does not create git branches here. Branches are made by the ticket workflow.
- The tasks template says tests are optional. In this repo the constitution (Principle VI) asks for
  them, so `tasks.md` must include test tasks.
- `/speckit-specify`, `/speckit-plan` and `/speckit-tasks` rewrite their files. Make later corrections
  by hand, then run `/speckit-analyze` again until it is clean (step 5, above).
- The bundled Spec Kit workflow (`.specify/workflows/`) was deleted because nothing uses it. If an
  upgrade brings it back, delete it again.

### Folder names

A spec folder and a bug folder start with the ticket's GitHub issue number, padded with zeros to 3
digits, as Spec Kit pads its own numbers: `.specify/specs/NNN-<name>/` and `.specify/bugs/NNN-<slug>/`. For
#59, `NNN` is `059`. So the folder, the issue and the branch carry the same number.

- When the issue exists before you plan (a ticket that starts from an issue, or an upstream port),
  use the number from the start: `SPECIFY_FEATURE_DIRECTORY=.specify/specs/NNN-<name>`, or `slug=NNN-<slug>`.
- When you plan before the issue exists (step 1 of the ticket workflow), use the name without the
  number. As soon as the issue is created, add the number:
  1. Rename the folder to `NNN-<name>` or `NNN-<slug>`.
  2. In its files, replace the old folder path with the new one. For a spec, also change a path
     that Spec Kit's templates wrote as `specs/<name>` or `/specs/<name>`, with no `.specify/` in
     front, to `.specify/specs/NNN-<name>`, with no `/` in front. In `assessment.md`, also set
     the `Slug` line to `NNN-<slug>`.
  3. For a spec, write the new path to `.specify/feature.json`.

  `workflow-ticket` does these steps.
- In both cases, the issue body ends with a line that names the folder: `Spec: .specify/specs/NNN-<name>/` or
  `Bug notes: .specify/bugs/NNN-<slug>/`.

### Bug fixes

The `bug` extension gives three skills. Run them in this order:

1. `/speckit-bug-assess "<symptom>" slug=<slug>` finds the cause and writes
   `.specify/bugs/<slug>/assessment.md`. It changes no code. Pull `main` first, then run it in the
   main checkout. When the issue is created, the folder becomes `.specify/bugs/NNN-<slug>/`
   ("Folder names", above); move it into the worktree as for `.specify/specs/`. For a bug issue that already
   exists, you can run it in the worktree instead, with the text from `gh issue view <n>` and
   `slug=NNN-<slug>` ("Folder names", above).
2. `/speckit-bug-fix slug=NNN-<slug>` makes the fix and writes `fix.md`. For a logic bug, the test comes
   first and must fail before the code changes. `fix.md` records that failure.
3. `/speckit-bug-test slug=NNN-<slug>` runs the checks again and writes `test.md`.

Things to know:

- The slug starts with the issue number ("Folder names", above). Apart from adding that number once
  the issue exists, keep the slug for the whole ticket.
- Commit the bug folder with the fix. Once the fix has merged, the folder is history.
- The assess skill quotes the report in `assessment.md` and records any URL it was given exactly as
  given. Give it the issue text, not a URL. Pasted logs can also hold secrets. Before you commit the
  folder, do the check in "Input" in `.claude/skills/workflow-common/BUG-TRIAGE.md`.
- Tickets that use bug triage need no `.specify/specs/` folder and no `.specify/feature.json`.
- Write the Constitution Check by hand as its own section at the end of `assessment.md`, before the
  first fix. It is then committed with the notes. Its last line is `Mode: bug triage`, or
  `Mode: spec flow` when the fix changes a contract or the owner must choose between approaches. Then
  the ticket is planned again in the spec flow, and keeps the `bug` label.
- `assessment.md` does not change after the fix starts, apart from its `Mode:` line and the
  line above it that says why the mode changed. If the fix departs from it, record why under
  "Deviations from Assessment" in `fix.md`, in the same commit.
- Do not run `/speckit-bug-fix` again when `fix.md` exists. For a later fix, delete `test.md` first,
  then change the code, add a dated entry to `fix.md`, and run `/speckit-bug-test` again. So a
  `test.md` always describes the present fix.
- The full rules for the failing test, the `Mode:` line and a later fix are in
  `.claude/skills/workflow-common/BUG-TRIAGE.md`.
- The bug folder gets a `review.md` as a spec folder does, by the same rule, which builds or
  refreshes the page once before each push ("Spec review page" under "Checking review findings" in
  `.claude/skills/workflow-common/REFERENCE.md`). An upstream port with verdict `invalid` gets
  none: its PR holds only `assessment.md` and the `UPSTREAM.md` row. If a review round changes the
  verdict, the same rule builds or removes the page before the next push.

### Keeping the spec current

While a feature is being built, its spec folder must describe the feature as it is being built
and state each fact in one file. The rule and its exceptions are in the
[constitution](../.specify/memory/constitution.md) ("Implementation-to-Spec Consistency"). When a
session reads the folder, and how much of it, is in "Session start" in [CLAUDE.md](../CLAUDE.md). Once
the work has merged, the folder is history.

When a decision, a count, the scope, the approach or the shape of a test departs from the spec, do
one sweep before you push:

1. In `research.md`, record the new decision with its date and reason. Keep the old decision as the
   rejected alternative.
2. Add a dated entry under "Clarifications" in `spec.md`. Change the fact in the one file that states
   it. For added work, add a suffixed task to `tasks.md`, such as `T053b`. Then look in every file of
   the folder, but not in the generated `review.md` (step 5), for the old and the new value, and for
   text that says or follows from the old decision in other words, such as the structure and phases in
   `plan.md`. Replace each copy with a link to the file that states the fact, and correct the other
   text. Keep the dated record. Keep a copy that a `/speckit-*` skill needs, with the new value. Move a
   step to operate the plugin to `docs/operations.md`.
3. Run `/speckit-analyze` until it is clean ("The analyze passes" in
   `.claude/skills/workflow-common/REFERENCE.md`). Its "A later change" says what to do in the issue
   before step 1.
4. Commit the spec changes with the code, in the same commit.
5. Before the push, not after each commit, build or refresh the spec review page where it applies
   ("Spec review page" under "Checking review findings" in `.claude/skills/workflow-common/REFERENCE.md`).

A change written only in a PR body or a commit message does not count.

### Setup

Install the CLI from the release tag the repo uses:

```bash
uv tool install specify-cli --from git+https://github.com/github/spec-kit.git@v1.1.3
```

Use a release tag, not the main branch. A build from main is unreleased work, and its version ends
in `.dev0`.

The repo was set up with:

```bash
specify init --here --force --non-interactive --ignore-agent-tools --integration claude --script sh
git add --chmod=+x .specify/scripts/bash/*.sh
```

Use `--script sh`, because the constitution (Principle V) says repo scripts use bash. Most macOS and
Linux machines also have no PowerShell for `ps`. The `py` option installs the PowerShell scripts too,
and needs `python`. Do not run `init` again on this repo: `--force` overwrites
changed shared files.

### Upgrading

Only an upgrade changes a managed file. The managed files are in `.specify/templates/`,
`.specify/scripts/`, `.specify/extensions/` and `.claude/skills/speckit-*/`. The shared settings
(`.claude/settings.json`) stop Claude from editing them. The `specify` commands below write the files
themselves, so they still work.

1. Find the newest release on the [releases page](https://github.com/github/spec-kit/releases).
   Run `uv tool install specify-cli --force --from git+https://github.com/github/spec-kit.git@vX.Y.Z`,
   then `specify integration upgrade claude` and `specify extension update bug`. `uv tool upgrade`
   does not move a pinned tag. Change the version and the tag in this file.
   A new version can change the managed files and the bug extension: read that diff. Running the
   same version again changes only the `installed_at` times.
   The repo's bug extension comes from the copy inside Spec Kit, not from the online catalogue. If
   `specify extension list` does not show the version that the new release ships, run
   `specify extension remove bug`, `specify extension add bug`, then
   `specify integration upgrade claude` again.
2. The upgrade refuses if someone changed a managed file by hand. Read the diff before you commit.
3. If the upgrade adds a script, run `git add --chmod=+x .specify/scripts/bash/*.sh` again.

### Line endings

`.gitattributes` forces LF. Spec Kit's manifests (`.specify/integrations/*.manifest.json`) store a
SHA-256 hash of each file's exact bytes. With CRLF, files nobody changed look changed, and
`specify integration upgrade` refuses to run.

## Upstream sync

The port tracks [codex-plugin-cc](https://github.com/openai/codex-plugin-cc). `UPSTREAM.md` (added
by the port) records the upstream commit that was last checked. When upstream makes a release, read
its changes since that commit. Give each change a status: ported, pending, or skipped with a reason.
Open a ticket for each change to port. Move the checked commit forward only when every change has a
status.

The sync itself is one ticket, planned in Claude plan mode, because `UPSTREAM.md` is not part of the
plugin. It adds the rows, marks the changes that clearly do not apply `skipped`, opens the port
tickets (rows `pending` with the ticket), and moves the checked commit.

Each port ticket is planned by the table in "Ticket workflow", step 1. Its PR changes the row to
`ported`, or to `skipped` with the reason.

- **A bug fix:** give `/speckit-bug-assess` plain text, with no URL: the upstream commit SHA, the
  upstream diff, and the map from upstream to local file names (the file table in `UPSTREAM.md`,
  for example `codex.mjs` to `antigravity.mjs`). The assessment checks that the bug exists here. Its
  proposed fix is the upstream change.
- **A bug that does not apply here** (verdict `invalid`): do not run fix or test. Still write the
  Constitution Check in `assessment.md`. The PR holds only `assessment.md` and the `skipped` row.
  It is not a release.
- **A feature:** the spec names the upstream commit and files.
- A port may differ from upstream only where the constitution allows it (Principle I). List each
  difference, with its reason, in the README section "Differences from the Codex plugin". The
  "Deviations from Assessment" section in `fix.md` is only for departures from the assessment.
- The PR lists the upstream files and commit, and says that someone read them line by line
  (Principle II).

## Sister repo

[copilot-plugin-cc](https://github.com/tmathura/copilot-plugin-cc) is the owner's port of the same
upstream to the GitHub Copilot CLI. It is not an upstream, and the upstream sync does not cover it. The
"Fixes from the sister repo" section of `UPSTREAM.md` lists the copilot fixes that the port takes
from commit `5fef77a`, with their tickets.

Read it for ideas and for fixes to code that both ports share, such as the job files, `git.mjs` and
the process helpers. To take a fix from it:

- Open a ticket for it, planned by the table in "Ticket workflow", step 1. The ticket names the
  copilot PR or commit.
- Check first that the defect exists here. A fix for a Copilot-only problem does not apply.
- The PR lists the files and the copilot commit, and says that someone read them line by line
  (constitution, Principle II).

A fix made here that also applies to copilot-plugin-cc gets a ticket there.

## Release

A ticket is a release when it changes anything under `plugins/antigravity/` or
`.claude-plugin/marketplace.json`, because Claude Code updates an installed plugin by its version.
These files are also what "touches the plugin" means in "Ticket workflow", step 1.
A ticket that changes only repo files (docs, specs, tests, CI, scripts, package files, README) is
not a release. Each user-facing ticket is its own release.

Pick the level by what users see (SemVer):

- patch for a fix;
- minor for a new command, flag or behaviour;
- major for a change that breaks use.

In the PR that raises the version:

1. Run `npm run bump-version -- X.Y.Z`. `npm run check-version` must pass.
2. Add a `### X.Y.Z` entry at the top of the "Antigravity plugin" section of
   `plugins/antigravity/CHANGELOG.md`: a few plain bullets that say what changed for users. The summary
   lives in the repo, so it survives a move away from GitHub.
3. Run the tests and `claude plugin validate .`.

After the merge, do the release run that the constitution asks for (Principle VI): on the owner's
system, on a detached checkout of the merge commit, with `claude --plugin-dir` in a throwaway git
repo. The owner or Claude does it. The steps are in "Release run" in
`.claude/skills/workflow-common/RELEASE.md`, and the rules for its record and its CI step are in
`RELEASE-RECORD.md` next to it. Its table (each step, pass, fail or unsure, and a
note) is a comment on the merged PR.

The CI run on the merge commit on `main` must pass too. It is the last step of the release run, so
its result is in the same table.

If a step fails, do not publish. The version stays on `main` with no tag. The fix is a new ticket
and a new patch release, with a new, higher number. Its `CHANGELOG.md` entry also says what the
failed version changed. If a step is unsure, do not publish until the owner has finished the run.

When the run passes, publish a GitHub release on that same merge commit, like
[upstream's](https://github.com/openai/codex-plugin-cc/releases):

- the tag `vX.Y.Z` on the merge commit;
- the title `vX.Y.Z` (the first release, `v1.0.0`, is titled "Initial Release", as upstream's is);
- notes that are the `CHANGELOG.md` entry, followed by GitHub's generated notes.

The tag must be on the merge commit before the release is made. "Publishing" in
`.claude/skills/workflow-common/RELEASE.md` gives the checks to do just before this command, and the push
of a missing tag:

```bash
gh release create vX.Y.Z --verify-tag --title "vX.Y.Z" --notes-file <entry> --generate-notes
```

The full PR list of a release comes from git, because every squash merge puts the PR title in the
commit subject: `git log --oneline v<previous>..v<version>`.
