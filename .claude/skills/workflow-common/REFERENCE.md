# workflow: shared reference

The `workflow-*` skills read this file first. It holds the repo facts and the rules they share.
Each fact lives here once. The step skills link to it and do not repeat it.

This is a solo project. There are no team steps: no Slack, no QA handoff, no colleague review, no Flow
labels.

## Reading these files

This file holds what every step needs. Each loop or long procedure is in its own file next to it,
in `.claude/skills/workflow-common/`. The long parts of `workflow-manual` are next to its `SKILL.md`,
in `.claude/skills/workflow-manual/`:

| File | Holds | Read at |
| --- | --- | --- |
| `REVIEW-LOOP.md` | "Local review loop", "No requirement or contract change", "Background calls", "Code review round" | The start of `workflow-auto` (the readiness of the local reviewers); the blind plan; the plan review; `workflow-manual` Step 7; the PR review loop (a wait in a reviewer's file, steps 5 and 6, the end rule); a release run ("Background calls") |
| `PR-REVIEW-LOOP.md` | "PR review loop" | `workflow-manual` Step 8b |
| `reviewers/<name>.md` | One reviewer: how to check, call, wait for and read it ("Reviewers", below) | A local reviewer: wherever `REVIEW-LOOP.md` is read to check or call it. An online reviewer: `PR-REVIEW-LOOP.md` steps 1 to 3 and its end rule |
| `RELEASE.md` | "Release run", "Publishing" | `workflow-manual` Step 4 of a release ticket (the `CHANGELOG.md` entry) and Step 9 point 7 of a release; `workflow-auto` when it does a release run; a case in `RELEASE-RECORD.md` that names it |
| `RELEASE-RECORD.md` | "Record", "Setup step 1" (with "Table as proof") and "Step 14 of the release run" | Before each release run, with `RELEASE.md`; `workflow-manual` Step 9 point 8 when a release run record exists; `workflow-auto` wherever it handles the release run records (its start, before each ticket, after each release run, after a summary, before the stop) and after each merge (step 14, the CI run) |
| `BUG-TRIAGE.md` | "Bug triage" | Before bug triage is offered or used: the planning mode question of a ticket that touches the plugin (`workflow-manual` Step 1, or the start of Step 4 for an issue that exists), and Steps 4, 5, 6, 7 and 8b of a bug triage ticket; `workflow-commit` when bug notes are committed; a bug check that the after-compaction hook runs again |
| `workflow-manual/resume.md` | "Resume" | `workflow-manual` for a ticket that has a branch |
| `workflow-manual/plan.md` | The Spec Kit parts of Step 1 | Before a Spec Kit mode is offered or used: `workflow-manual` Step 1, or the planning mode question for an issue that exists. Claude plan mode does not need it |
| `workflow-manual/pr-and-merge.md` | Steps 8, 8b and 9, "Bring the branch up to date" | `workflow-manual` Step 8, and at once on a resume that starts after it; `workflow-auto` where its table or its report names a point of Step 9 |

In a checkout with no `reviewers/` folder, its parts are in `REVIEW-LOOP.md` and `PR-REVIEW-LOOP.md`.

1. **Read once.** Read this file and each file in the table only if this session has not read it
   since the last of these events: the session start; a summary of the conversation; a pull; a
   merge of `origin/main` (also while it is still staged); entering or leaving a worktree or
   another checkout; and, for one file, an edit of that file. After such an event the files count
   as not read. Read each one again, from the checkout you now work in, when the next step needs
   it. After a summary, the after-compaction hook (`.claude/settings.json`) says which files to
   read again at once; after the other events, nothing is read at the moment of the event.
2. **Pointers.** When the instruction you are carrying out points to a section in another of
   these files, read that file first, by rule 1. A pointer inside a case (a PR review loop round,
   a bug triage ticket, a release, an `--allow-empty` round commit) is followed only when that
   case applies. A file name in the table above, or in text that only describes, is not a reason
   to read.
3. **Per-round reads.** A sentence that says to read a named section before each round, or before
   a step of a loop, is followed each time, also when rule 1 would skip the file.
4. **Fresh readers.** A reviewer prompt or a spawned session reads the files it needs fresh.

## Repo

| Fact | Value |
| --- | --- |
| Repo | `tmathura/antigravity-plugin-cc` on GitHub |
| Remote | `origin` = `https://github.com/tmathura/antigravity-plugin-cc.git` |
| Default branch | `main` |
| Merge style | squash: `gh pr merge --squash --delete-branch`. The repo settings and the ruleset allow no other merge method, and GitHub deletes the head branch after a merge. |
| PR template | none; use "PR body" below |
| Branch rules | Changes to `main` go through a PR. No force-push to `main`, and no deleting it. 0 approvals needed. Online reviewers ("Reviewers") review each push. A PR merges only when the CI jobs `CI (ubuntu-latest)` and `CI (windows-latest)` passed, CodeQL found no error alert and no security alert of high or critical level, every review thread is resolved, and its branch has the latest `main` (ruleset "Protect main + Copilot review"). |
| CI | `.github/workflows/pull-request-ci.yml`, on each PR and on each push to `main`, so each merge commit gets its own run |
| Security | CodeQL default setup (no workflow file) scans each PR, each push to `main`, and `main` once a week. Dependabot alerts and security updates are on, and `.github/dependabot.yml` asks for npm and GitHub Actions updates once a week. Private vulnerability reporting is on (`SECURITY.md`). |
| Features | Wiki and Projects are off. Issues are on, with the bug form `.github/ISSUE_TEMPLATE/bug_report.yml`. Blank issues stay allowed, because `workflow-ticket` makes issues from its own body. |
| Labels | `bug`, `enhancement`, `documentation`, `duplicate`, `good first issue`, `help wanted`, `invalid`, `question`, `wontfix`, `accessibility`. When to use each: "Tickets" in the repo's `docs/development.md`. |

## Shell and paths

The skills must work the same on macOS, Linux and Windows.

- Run every command with the Bash tool. That is bash on macOS and Linux, and Git Bash on Windows.
- Do not use PowerShell, `cmd`, `.exe` paths, drive letters or fixed home folders.
- Use only `git`, `gh`, `node`, `npm`, `claude`, `uv`, `specify`, POSIX `sh` builtins (such as
  `cd` and `exec`), and the standard POSIX tools that the steps use, such as `mkdir`, `mv`, `ls`,
  `sort`, `tail`, `grep`, `awk`, `sed` and `sleep`.
- Do not pass `-R` with a different repo to `gh`.
- Run commands from the root of the current checkout (main checkout or worktree,
  `git rev-parse --show-toplevel`). Paths such as `.claude/skills/...` are relative to it.
- Never put generated text (titles, focus text, bodies, findings) inside double quotes or a heredoc
  in a shell command. Backticks and `$(...)` in it would run, and a line equal to the heredoc end
  word would cut it. Write long text to a scratchpad file with the file tool and pass the file
  (`--body-file`, `git commit -F`, `-F body=@<file>`, `--prompt-file`). Put a short one-line text in
  single quotes, and write each `'` in it as `'\''`.

Tools that must be on the PATH:

| Tool | Notes |
| --- | --- |
| `git` | 2.31 or later |
| `gh` | 2.48 or later (the review poll uses `gh api --slurp`). `gh auth status` shows a login, and `gh api repos/tmathura/antigravity-plugin-cc --jq .permissions.push` prints `true` |
| `node` | The local reviewers and the review poll use it |
| `specify` | only for Spec Kit |
| `uv` | Spec Kit setup, and `spec-review-page` (its build command is in the skill's Step 4) |

If `command -v <tool>` prints nothing, stop and tell the user what to install. If a tool was just
installed and is still not found, ask the user to restart Claude Code. The shell can be older than the
PATH change.

Shell variables do not carry over between Bash calls. Start each call that needs a path with these
two lines. They work from the main checkout and from any worktree:

```bash
MAIN="$(cd "$(git rev-parse --path-format=absolute --git-common-dir)/.." && pwd)"   # main checkout
WT_ROOT="$MAIN/.claude/worktrees"                                                    # worktree folder
```

## Naming

| Thing | Format | Example |
| --- | --- | --- |
| Ticket id | `#<n>`, a GitHub issue | `#12` |
| Branch | `<type>/<n>-<slug>`, lowercase. The type is `bugfix` if the issue has the `bug` label, otherwise `feature`. | `feature/12-copilot-review-polling` |
| Slug | 3 to 5 words from the issue title, kebab-case, ASCII only | `copilot-review-polling` |
| Worktree folder | `$WT_ROOT/<type>-<n>-<slug>` | `.claude/worktrees/feature-12-copilot-review-polling` |
| Planning folder | `.specify/specs/NNN-<name>/` or `.specify/bugs/NNN-<slug>/`. `NNN` is the issue number padded to 3 digits ("Folder names" in the repo's `docs/development.md`). | `.specify/bugs/016-quoted-untracked-file-names/` |
| Commit subject | `[#<n>] Imperative description`, 72 characters at most, no full stop at the end | `[#12] Poll for the Copilot review` |
| Commit trailer | a blank line, then the `Co-Authored-By:` line that Claude Code gives for this session. Leave it out if there is none. Do not write a model name from memory. | |
| PR title | the commit subject format, for the whole change | `[#12] Poll for the Copilot review` |

## Worktrees

- Each ticket gets one worktree under `$WT_ROOT`, inside the main checkout. Claude Code enters a
  worktree there without asking; it always asks for a worktree outside `.claude/worktrees/`.
- The main checkout stays on `main`. Do not edit it for a ticket.
- If `.env` exists in the main checkout, copy it into each new worktree. Copy nothing else.
- Enter a worktree with `EnterWorktree`. Set `path` exactly as `git worktree list --porcelain` prints
  it after `worktree `. That form works on every OS (on Windows `C:/...`, not `/c/...`).
- If the session is in another worktree, call `ExitWorktree` with `action: "keep"` first.
- `ExitWorktree` does not remove a worktree that was entered by `path`. Remove it with
  `git worktree remove` from the main checkout.

## Commands

| Purpose | Command |
| --- | --- |
| Install | `npm ci --include=dev` (the dev dependencies that the build needs, such as `tsc`; `--include=dev` keeps them when `NODE_ENV=production` is set; CI runs `npm ci` too) |
| Build | `npm run build` (the `tsc` type check; CI runs it too) |
| Format | none configured yet |
| Test | `npm run test:short` and `npm run check-version`. The first one runs the same tests as `npm test`, but prints only a dot for each test and the details of each failure. It can take longer than the 120 s default limit of a Bash call: give the call a limit of 600000 ms. When it does not show the cause of a failure (a test file that crashes when it loads, or Node before 22.2), run `npm test` with the same limit |
| Validate | `claude plugin validate .` (skip with a note if `claude` is not on the PATH) |

Run them in a subagent ("Subagents", below), in this order, so the install comes first, each time, when `package-lock.json` exists. It
runs with no check for an existing `node_modules/`, because such a check can be wrong (a partial
install, a lockfile that a merge changed), and it takes about a second. This also covers a
worktree that `workflow-manual` Resume enters without `workflow-branch`. If the install fails, run
none of the other commands, and handle it as any failed command (`workflow-manual` Step 5).

When the repo gets tooling, add the commands here. Do not guess them in the step skills.

## Subagents

The main session keeps the verdicts, the gates, the scope decisions, the commits and the round
record. The work in this table runs in a subagent. Each Agent call names its `model`, `opus` or
`sonnet`, never `haiku`. A subagent started without `model` runs on the main session's model, and a
skill's own `model:` line does not apply inside a subagent.

| Work | `model` |
| --- | --- |
| Implementation with its tests: `/speckit-implement` tasks, `/speckit-bug-fix`, the edits of a plan-mode plan, a round's fix to code | `opus` |
| `/speckit-analyze` | `opus` |
| The commands of "Commands" (install, build, test, version check, validate) in one call, and `/speckit-bug-test` | `sonnet` |
| The first check of a round's findings, in one call | `sonnet` |
| The spec review page ("Checking review findings") | `sonnet` |

These stay in the main session: a round's fix to spec, doc or rule text; `code-review` and the docs
check; the calls of the local reviewers; a finding that one grep or one file read can check; the
install alone, in `workflow-branch`.

A step that has its own rules for its subagent or for a failure (the page step, `BUG-TRIAGE.md`)
keeps them.

**The prompt** gives the absolute path of the checkout, the task, the files to read (the plan, the
issue text, the findings), the files that the task can change, and each answer that the workflow
already gives, such as the overwrite of `test.md`. It also gives these rules, and says that they win
over the text of a skill:

- Run every command from that checkout. Do not stage, commit, push or write to GitHub.
- Never ask the owner, never decide a gate or the scope, and never start a subagent. When the task
  needs one of these or a change to another file, or when a test or another command fails, stop and
  change nothing more. Return the question or the failure, with the output of
  `git status --porcelain`. These do not stop the task: a test written first, to see it fail, and a
  build error in code that an implementation just wrote, which it fixes. Before you stop, run
  `npm test` when `npm run test:short` does not show the cause, and write a failed check of
  `/speckit-bug-test` to `test.md`. A `/speckit-bug-fix` that stops writes no `fix.md` yet: it writes
  it when the fix is done, or when the main session tells it to end.
- Report each command with its exit code and its last output lines, and the details of a failure.
  An implementation also lists the changed files. A check of findings gives for each one the file,
  the line, the text found there, the code that calls it and what `main` does, and no verdict.
  `/speckit-analyze` gives its whole report.

**One at a time.** While a subagent runs, the main session changes nothing in the checkout and starts
no other subagent.

**The note.** Before each call, write the task and the files that it can change to
`<scratchpad>/agent-<task>.txt`. `<task>` is a new short name for each call. Start the `description`
of the Agent call with it. Write the state of the checkout, with one hash for each changed file, to a
file of its own:

```bash
{ git rev-parse HEAD; git branch --show-current; git status --porcelain --untracked-files=all
git diff --cached --raw --abbrev=40
{ git -c core.quotePath=false diff --name-only --diff-filter=d
git -c core.quotePath=false ls-files --others --exclude-standard; } |
while IFS= read -r f; do echo "$(git hash-object -- "$f") $f"; done; } > "<scratchpad>/state-<task>-before.txt"
```

Add the agent ID to the note when the call returns it. Write the state again before each answer that
you send. Add the line `closed` to the note when the last report is checked and no answer will follow.

**Check the report before you use it.** Write the state to `state-<task>-after.txt` and compare the two
files with `diff`. `HEAD`, the branch and the staged changes must be as before, and only files that the
task can change did change. If not, stop and report what changed. Each command of the task must be in
the report, with its exit code and last output lines or with a skip that "Commands" allows. One that is
missing did not run. Read the diff of an implementation. Compare the text that a check of findings
cites with the file, then give the verdict.

**A returned question or failure** is handled by the rule of the step that made the call. For a
failed test, also one of an implementation, that is `workflow-manual` Step 5: the main session
decides which kind of failure it is and counts the tries. `workflow-manual` asks the owner when its
rules say so, and `workflow-auto` answers as its table says. When the task needs another file, the
main session allows it when the ticket's scope needs it. A file that passes the 3-file limit of
`workflow-manual` Step 4, or a plugin file in a plan-mode ticket, is a question for the owner or for
the table. Send the answer to the same subagent with `SendMessage`, also a fix that
`/speckit-bug-fix` still has to make. When a bug fix will not go on, for any reason, tell it to
write `fix.md` with its status and end. A call that only ran commands is over: an implementation
call fixes the code (the main session fixes text), and a new call runs the commands again.

**After a summary,** a subagent can still run. Before you change anything in the checkout, look for
`agent-*.txt` notes with no line `closed`, and find the agent with `ListAgents`, by its ID or by the
task name. If it runs, wait for its report. If it ended, or you cannot list it, ask its ID for the
report with `SendMessage`. A report that you get in this way and check counts as run. If it cannot be
reached, or it gives no report, stop and report it. Start neither the task nor another subagent,
because a lost subagent can still write.

## Spec Kit

- Use Spec Kit only if `$MAIN/.specify/` exists and `command -v specify` finds the CLI.
- The order is `/speckit-specify`, then `/speckit-clarify` if the spec has open questions, then
  `/speckit-plan`, `/speckit-tasks` and `/speckit-analyze` (in a subagent: "Subagents").
- Specs go in `.specify/specs/NNN-<name>/` (see "Naming"). `.specify/feature.json` points to the current spec. It is per
  checkout and gitignored.
- Spec Kit does not create branches. `workflow-branch` does.
- `/speckit-specify`, `/speckit-plan` and `/speckit-tasks` rewrite their files and lose earlier
  decisions. Make corrections by hand, then run `/speckit-analyze` again.
- Setup and upgrade steps are in the repo: `docs/development.md`, or the README until that file exists.

### Planning mode

The repo's `docs/development.md` ("Ticket workflow", step 1) holds the rule. "Touches the plugin" is
the file test in "Is this ticket a release?" below.

| The change | Mode |
| --- | --- |
| Touches the plugin and fixes a defect, also an upstream bug-fix port | Spec Kit bug triage |
| Touches the plugin, anything else (behaviour, refactor, prompt or skill text, an upstream feature port) | Spec Kit spec flow |
| Does not touch the plugin (docs outside it, tests only, tooling, CI, Spec Kit, the workflow) | Claude plan mode |

- Decide from the issue text and the files the plan will change. If unclear, ask.
- Before you offer or use bug triage, read `BUG-TRIAGE.md`. It also says when bug triage may be
  used.
- A plugin change never uses plan mode. For it, the planning-mode question chooses only between
  bug triage and the spec flow.
- Give the issue its type label ("Tickets" in the repo's `docs/development.md`) before the branch is made.
- **Folder line:** the issue body ends with `Spec: .specify/specs/NNN-<name>/` or
  `Bug notes: .specify/bugs/NNN-<slug>/`. When you plan in Step 1, `workflow-ticket` adds it.
  When you plan in the worktree for an issue that already exists, add it yourself: append it to the
  body from `gh issue view <n> -R tmathura/antigravity-plugin-cc --json body --jq .body` in a scratchpad
  file, then `gh issue edit <n> -R tmathura/antigravity-plugin-cc --body-file <file>`.
- On resume, plugin work with no `.specify/bugs/NNN-<slug>/` or `.specify/specs/NNN-<name>/` in the branch: stop
  and ask. A plan-mode ticket that grows into plugin files: stop and ask.
- **Spec flow:** pass the folder: `/speckit-specify SPECIFY_FEATURE_DIRECTORY=.specify/specs/NNN-<name>
  <description>` when the issue exists, or `.specify/specs/<name>` in Step 1, before the issue exists
  (`workflow-ticket` adds the number). In Step 1, first check that no untracked
  `$MAIN/.specify/specs/<name>/` exists. Then run
  `/speckit-clarify` if needed, `/speckit-plan`, `/speckit-tasks` and `/speckit-analyze`. The plan
  for the review loop is `spec.md`, `plan.md` and `tasks.md`. In a worktree, check that
  `.specify/feature.json` exists after specify.

## Commit and push rules

- Starting `workflow-manual` counts as permission for every commit, push and PR it makes. It does
  **not** give permission to merge into `main`. Merge only after the user answers the Step 9 question.
  It does not give permission to publish a release either. Publish only after the user answers the
  Step 9 release question. The one exception: starting `workflow-auto` without `--ask-merge` gives
  permission to merge each PR that Step 9 finds ready, and to publish each release whose release
  run allows publishing.
- Never commit or push on `main`.
- Never `git add .` or `git add -A`. Stage files by name, or use `git add -u`.
- If a hook fails, fix the cause and make a new commit. Never use `--no-verify`. Never `--amend` after
  a failed commit.
- Never force-push unless the user asks. Commits are never amended, so plain pushes work.

## Questions to the user

- Use `AskUserQuestion` with 2 to 4 options. Put the recommended option first and add
  `(Recommended)`.
- Step skills act as soon as they are invoked. Do not add "proceed?" questions inside them.
- If a step skill fails, show the error and ask: **Retry (Recommended)** / **Skip** / **Abort**.

## Reviewers

This is the only list of the workflow's reviewers. Each reviewer has one row here and one file in
`.claude/skills/workflow-common/reviewers/`. The other workflow files say "each local reviewer" or
"each online reviewer". `code-review` and the docs check are steps of the code review round
(`REVIEW-LOOP.md`), not reviewers of this list.

**Local reviewers** run on this machine. Each writes a blind plan, and reviews each plan, spec,
assessment and code round (`REVIEW-LOOP.md`).

| Reviewer | Record name | File | When it is missing, `workflow-auto` |
| --- | --- | --- | --- |
| Codex | `Codex` | `reviewers/codex.md` | Needs it. Not ready at the start: stops before any branch is made. Not ready later: the ticket is Not done |
| Copilot CLI | `Copilot` | `reviewers/copilot-cli.md` | Needs it, as above |

**Online reviewers** review the PR on GitHub (`PR-REVIEW-LOOP.md`). The constitution calls them bot
reviewers.

| Reviewer | Record name | File | When it is missing, `workflow-auto` |
| --- | --- | --- | --- |
| Copilot (GitHub) | `Copilot` | `reviewers/copilot-github.md` | A request dropped twice is recorded, not a hold. Timeouts: the row on poll timeouts in `workflow-auto` |
| CodeRabbit | `CodeRabbit` | `reviewers/coderabbit.md` | A rate limit is waited for, as its file says. Timeouts: the row on poll timeouts in `workflow-auto` |

Every record (a `rejected:` entry, the plan comparison, the PR body) uses the record name. The two
`Copilot` names stay apart by their place: the `Review round` line or the `PR review` line of the
PR body.

**Sections of a file,** in this order:

- Local: Readiness check and its fix; Calls; Background call; Wait and recover; Verdict words; Skip
  records; Outside this file.
- Online: Request a review; Wait and try again; Skip records; Read its review; Outside this file.

"Outside this file" lists each script, test and doc that names the reviewer.

**Add a reviewer:** add its row and its file, and change the places that its "Outside this file" names.
An online reviewer always needs an entry in `poll-reviews.mjs`, with tests.

**Remove a reviewer:** first remove its own parts from the scripts, tests and CI files that its "Outside
this file" names. A shared file, such as `poll-reviews.mjs`, stays for the other reviewers. Change each
rule there that still asks for the reviewer (the constitution, by its own amendment steps).
Then delete its row and its file. Add a line to "Removed reviewers" with its record name and its skip
records. The samples of its record name in the tests stay, because older round records use that name.

**Removed reviewers:** none.

## Checking review findings

A finding from a local or an online reviewer is a claim, not a fact. Check each one against the code.
"Subagents" says which findings a subagent checks first. The main session gives every mark.

Also check it against the behaviour before the ticket, that is, what `main` does without this
branch. Reject a finding that would change that behaviour, unless the issue asks for the change. If
that behaviour is a real problem, say so in the reason, so that it can get its own ticket. A finding
on what the issue asks for, or one that says this branch broke that behaviour, is checked as usual.

Fix a finding only when it can happen in normal use, loses data, is a security problem, or breaks
something that the ticket, the constitution, or `CLAUDE.md` and the docs it links to ask for. Reject
any other rare case with one line of reason, and add no code, option or test for it.

Mark each finding:

- **confirmed**: it is true, and the rules above do not reject it. Apply it without asking. The one
  exception is a fix that changes an existing test ("No requirement or contract change" in
  `REVIEW-LOOP.md`).
- **rejected**: it is not true, or a rule above rejects it. Write the reason in one line.
- **unclear**: you cannot tell. Ask: **Apply the confirmed findings, skip the unclear (Recommended)** /
  **Choose which** / **Stop the loop**.

Print the marks as a short list.

A rejected finding that comes back in a later round with the same point (by its meaning, not its
words) and the same evidence is rejected again with the earlier reason, with no new check. One with
new evidence is checked again: the text it points at changed, it names a new case, or the issue now
asks for the change. If you cannot tell, check it again.

**Spec review page.** It applies to the ticket's own planning folder, the one in the issue's `Spec:`
or `Bug notes:` line (a spec folder `.specify/specs/NNN-<name>/`, or a bug folder `.specify/bugs/NNN-<slug>/`),
and has one place: `workflow-pr` does it before each push. No commit and no review round builds the
page. Every change in the folder is in a commit by then, so a new page's snapshot is that commit, not
`-wip`. The folder of a merged ticket is history: leave its page alone. Do the first of these that
fits:

- **An upstream port whose `assessment.md` verdict is now `invalid`** has no page. If the folder
  has a page the skill built, `git rm` it and commit with `workflow-commit`, the description
  `Remove the spec review page` and the file list `<folder>/review.html`. Otherwise do nothing.
- **A `review.html` without the skill's marker** (its Step 1) was written by hand: leave it alone.
- **No `review.html`:** build the first page with steps 1 and 2 below.
- **A page the skill built:** read the snapshot that it records:

  ```bash
  git show HEAD:<folder>/review.html | sed -n 's/.*name="spec-review-snapshot" content="\([^"]*\)".*/\1/p' | head -1
  ```

  Then compare the folder's Markdown with it:

  ```bash
  git diff --quiet <snapshot> HEAD -- ':(top,icase,glob)<folder>/**/*.md'
  ```

  Exit 0: the page is current. Leave it alone, so its "What moved" section is not reset to nothing.
  Any other exit (1: the Markdown changed; 128: a `-wip` or unknown snapshot), or no snapshot in the
  page: refresh the page with steps 1 and 2 below.

"What moved" shows what changed since the last pushed page, the one that a reader of the PR saw.
Read its snapshot with the first command above, with `origin/<branch>` in place of `HEAD`.

1. Run `spec-review-page` on the folder in a subagent: an Agent call with `model: sonnet`
   ("Subagents").
   - Before the call, note `git rev-parse HEAD` and `git branch --show-current`. Below, "status"
     is `git status --porcelain --untracked-files=all`, and `<folder>` is the folder's path
     without the `/` at its end. Status must print nothing now: the page step runs after the last
     commit, and step 2's `workflow-commit` would commit a staged file or ask about other changed
     ones. If it prints anything, stop and report it. Also stop and report it when
     `git check-ignore -q -- <folder>/review.html` exits with anything but 1 (1: not ignored). Exit
     0 means git ignores the page: status would not show it, a retry would delete it, and step 2
     could not stage it.
     Delete `<scratchpad>/content.html` if it exists, so the build cannot use an earlier fragment.
   - The prompt gives the checkout's absolute path, the folder's path relative to it, and the
     session's scratchpad for the skill's `content.html`. It says to run every command from the
     checkout, and: build the page with the `spec-review-page` skill
     (`.claude/skills/spec-review-page/SKILL.md`). Start "What moved" at `<snapshot of the last
     pushed page>`; when no page was pushed yet, leave that section out instead. Do not stage or
     commit. Report the build's exit code and its line `missing anchors: <n>`. Where the skill says
     to ask, stop and report the question.
   - Wait for the report. Check each report in this order:
     - If HEAD or the branch changed, or status lists any file but `<folder>/review.html`, do not
       retry. Stop and report what changed, so that the owner decides what happens to it.
     - If the report holds a question from the skill, ask the owner that question, as the skill
       would. Send the answer to the subagent with `SendMessage`, and wait for its next report.
       An answer that stops the build makes it a failed build.
     - Otherwise the build passed only when the report gives exit code 0 and
       `missing anchors: 0` (the build prints the count before it writes the page), and
       status lists `<folder>/review.html`, that file exists, and `git diff --cached --quiet`
       succeeds (nothing is staged).
   - Any other result is a failed build. A failed build is a step skill that fails ("Questions to
     the user"), but ask only **Retry (Recommended)** / **Abort**. A skipped refresh would push a
     stale page, and the constitution asks for the page to be rebuilt in the same change.
   - Before a retry, run the first check of the report again. Then put the page back as the noted
     HEAD has it, and touch no other file. Run
     `git ls-tree --name-only <HEAD> -- <folder>/review.html`. If it prints the path, run
     `git restore --source=<HEAD> --staged --worktree -- <folder>/review.html`. If it prints
     nothing, run `git rm --cached -f --ignore-unmatch -q -- <folder>/review.html` and delete the
     file if it exists. If any of these commands fails, stop and report it. The new build then
     diffs from the same previous page. Then start again at "Before the call".
2. Commit the page on its own: `workflow-commit` with the description `Refresh the spec review page`
   and the file list `<folder>/review.html`. This rule is the request to commit that
   `spec-review-page` Step 5 waits for.

## Blind plan

Before Claude's plan is shown, each local reviewer writes its own plan from the task alone. They
do not see Claude's plan, so they can find a simpler approach or a different root cause. Run it once
per ticket, in every planning mode.

1. Write `<scratchpad>/blind-plan-<n>.md` with the file tool. In Step 1, before the issue exists,
   use a short kebab-case name for the task in place of `<n>`. Put in it this request, then the
   issue title and body from `gh issue view <n>` (in Step 1: the task description), without the
   folder line:

   > Plan the change that the text below asks for, in the repo in the current directory. Read the
   > code and docs you need, but do not change any file. Give a short plan, as a list: the root cause
   > (only for a bug); the files to change, and what changes in each; the approach, and any simpler
   > option you see; the tests or checks that prove it.

   Put nothing from Claude's plan or reasoning in it. When the task uses files outside the repo,
   paste their text into the prompt file, because the reviewers' sandbox reads only the repo. Do
   the same in a plan review prompt file. An issue that already has a `## Plan comparison` was
   planned before: do not run the blind plan again.
2. Start each ready local reviewer with the blind plan call of its file, as "Background calls" in
   `REVIEW-LOOP.md` says, then plan while they run. Until every call has ended, write nothing
   in the checkout that shows Claude's plan: in the Spec Kit modes, read the code, and start the
   skill that writes the planning folder only after the calls end. A plan-mode plan lives outside
   the checkout. The install and ready checks are in each reviewer's file: plan with the
   ready ones, or skip this step when none is ready. A blind-plan call that fails twice only leaves
   out that reviewer's plan; a stopped call is handled as "Background calls" in `REVIEW-LOOP.md` says. Say in the
   comparison which plan is missing and why.
3. When the plans are done, write a short comparison: where they agree, where they differ and why,
   and what Claude took from them. Claude's plan with those changes (the merged plan) is the plan
   for the review loop. A difference that needs the owner's decision is asked like an unclear
   finding ("Checking review findings").
4. The comparison goes in the issue body as a `## Plan comparison` section. In Step 1 it is part of
   the ticket draft, and `workflow-ticket` puts the folder line after it. For an issue that exists,
   edit the body as for the folder line ("Planning mode"), but put the section above the folder
   line, so the folder line stays last. There it survives a resume, and `workflow-pr` copies it into
   the PR body.

## Release

The release run and the publishing of a release are in `RELEASE.md`; the release run records are in
`RELEASE-RECORD.md`.

### Is this ticket a release?

Decide in Step 4, from the files the ticket changes.

| The PR changes | Release? |
| --- | --- |
| Anything under `plugins/antigravity/`, or `.claude-plugin/marketplace.json` | Yes. Claude Code updates an installed plugin by its version, so a shipped change with no new version can stay unseen by users. |
| Only files outside those: `docs/`, `tests/`, `.github/`, `.specify/`, `.claude/`, `scripts/`, `package.json`, `package-lock.json`, `tsconfig.*.json`, `README.md`, `CLAUDE.md`, `UPSTREAM.md`, `NOTICE`, `.gitignore`, `.gitattributes` | No. These are not part of the installed plugin. |

For a release, pick the level by what users see (SemVer, as the constitution says):

| Level | When |
| --- | --- |
| Patch `X.Y.Z+1` | A fix, or a change users do not notice in commands, flags or output |
| Minor `X.Y+1.0` | A new command, flag or behaviour that breaks nothing |
| Major `X+1.0.0` | A command, flag or output shape removed or changed in a way that breaks use |

Then, in the same PR: run `npm run bump-version -- X.Y.Z`, add the `CHANGELOG.md` entry ("Publishing" in `RELEASE.md`), and
say the level and the reason in the PR body. The version files and the `CHANGELOG.md` entry do not
count toward the 3-file limit. Each user-facing ticket is its own release; do not batch.

## PR body

```markdown
## Problem
What was wrong, with evidence (error text, issue link, failing case).

## Change
What changed and why. Name any change to a contract, schema, CLI flag or infrastructure.

## Testing
What ran locally (commands and results), and what CI covers. Say so if nothing could run.

## Plan comparison
The issue's `## Plan comparison` section, copied.

## Review rounds
Review round (`code-review`, <record name of each local reviewer>): <n> rounds, last result <result per reviewer><, ended because no finding changed a requirement or a contract>. Rejected findings: <reviewer: finding: reason>.
PR review: <n> rounds, <state> (per online reviewer, by its record name).

Closes #<n>
```

- Leave out **Plan comparison** when the issue has none (a ticket planned before the blind plan
  existed).
- Leave out **Review rounds** until there is something to report.
- Do not add a "Generated with Claude Code" footer.
- Each push to an open PR rewrites the body so it describes the branch as it is now. Never add a
  change log to it.
