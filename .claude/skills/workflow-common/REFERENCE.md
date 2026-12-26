# workflow: shared reference

The `workflow-*` skills read this file first. It holds the repo facts and the rules they share. This is
a solo project: no Slack, no QA handoff, no colleague review, no Flow labels.

## Reading these files

The loops and long procedures are in the files next to this one, in `.claude/skills/workflow-common/`,
and next to the `SKILL.md` of `workflow-manual`:

| File | Holds | Read at |
| --- | --- | --- |
| `REVIEW-LOOP.md` | "Local review loop", "The record of a plan review round", "No requirement or contract change", "Background calls", "Code review round" | The start of `workflow-auto`; the blind plan; each review of a plan or of code; a release run ("Background calls") |
| `PR-REVIEW-LOOP.md` | "PR review loop" | `workflow-manual` Step 8b; `EXPORT.md` step 9 |
| `reviewers/<name>.md` | One reviewer ("Reviewers", below) | Before you check, call, wait for or read that reviewer |
| `EXPORT.md` | "The export record", "Steps", "After a summary", "A failed export", "A secret or a private detail", "The export PR body" | `workflow-manual` Step 9 point 9; `workflow-pr` and `workflow-commit` on an export branch; after a summary, when an export record is open |
| `SENSITIVE-TEXT.md` | "What may not get out", "The check of a text", "The hold file", "Known finds", "A secret that is on GitHub already", "Push protection", "The stop for a secret" | Before each commit; before each create, edit and merge of a PR; before you write an issue or a comment; a push that GitHub refuses; a secret on GitHub |
| `RECOVERY.md` | "A lost subagent report", "A failed page build", "Wait and recover", "A stopped step 4 of workflow-ticket" | Only when the case comes up |
| `RELEASE.md` | "Release run", "Publishing" | The `CHANGELOG.md` entry of a release ticket; a release run |
| `RELEASE-RECORD.md` | "Tag check", "Record", "Setup step 1" (with "Table as proof") and "Step 14 of the release run" | Before each release run; `workflow-manual` Step 9 point 10 when a release run record exists; `workflow-auto` at its start, before each ticket, after each release run, merge and summary, and before the stop; `EXPORT.md` step 12 |
| `BUG-TRIAGE.md` | "Bug triage" | Before bug triage is offered; Steps 4, 5, 6, 7 and 8b of a bug triage ticket; a commit of bug notes; a bug check that the after-compaction hook runs again |
| `workflow-manual/resume.md` | "Resume", "Where the run goes on" | A ticket that has a branch |
| `workflow-manual/plan.md` | The Spec Kit parts of Step 1 | Before a Spec Kit mode is offered or used |
| `workflow-manual/pr-and-merge.md` | Steps 8, 8b and 9, "Bring the branch up to date", "After the merge" | Step 8, and at once on a resume that starts after it, also after the merge; `workflow-auto` where it names a point of Step 9; `EXPORT.md` step 11 |

1. **Read once.** Read this file, and each file in the table, again only after one of these events:
   the session start; a summary of the conversation; a pull; a merge of `origin/main` (also while it
   is still staged); entering or leaving a worktree or another checkout; and, for one file, an edit
   of that file. After such an event, read a file again when the next step needs it, from the
   checkout you now work in. Only after a summary, the after-compaction hook
   (`.claude/settings.json`) says which files to read again at once. After a summary, also look for a
   record `<scratchpad>/export-*.md` that is open: "After a summary" in `EXPORT.md` comes first then.
2. **Pointers.** When the instruction you are carrying out points to a section in another of these
   files, read that file first, by rule 1. Follow a pointer inside a case (a PR review loop round, a
   bug triage ticket, a release, an `--allow-empty` round commit) only when that case applies. A file
   name in the table above, or in text that only describes, is no reason to read.
3. **Per-round reads.** Follow a sentence that says to read a section before each round, or before a
   step of a loop, each time, also when rule 1 would skip the file.
4. **Fresh readers.** A reviewer prompt or a spawned session reads the files it needs fresh.

## Repo

| Fact | Value |
| --- | --- |
| Repo | `tmathura/antigravity-plugin-cc` on GitHub |
| Remote | `origin` = `https://github.com/tmathura/antigravity-plugin-cc.git` |
| Default branch | `main` |
| Merge style | squash: `gh pr merge --squash --delete-branch`, with the PR title and the PR body as the commit message ("To merge" in `workflow-manual/pr-and-merge.md`). A merge by hand gets the same message only with the repo settings `PR_TITLE` and `PR_BODY`. The repo settings and the ruleset allow no other method, and GitHub deletes the head branch after a merge. |
| Branch rules | Changes to `main` go through a PR. No force-push to `main`, and no deleting it. 0 approvals needed. Online reviewers ("Reviewers") review each push. A PR merges only when the CI jobs `CI (ubuntu-latest)` and `CI (windows-latest)` passed, CodeQL found no error alert and no security alert of high or critical level, every review thread is resolved, and its branch has the latest `main` (ruleset "Protect main + Copilot review"). |
| CI | `.github/workflows/pull-request-ci.yml`, on each PR and on each push to `main`, so each merge commit gets its own run |
| Labels | `bug`, `enhancement`, `documentation`, `duplicate`, `good first issue`, `help wanted`, `invalid`, `question`, `wontfix`, `accessibility` ("Tickets" in `docs/development.md` says when to use each) |

## Shell and paths

The skills must work the same on macOS, Linux and Windows.

- Run every command with the Bash tool (Git Bash on Windows). Do not use PowerShell, `cmd`, `.exe`
  paths, drive letters or fixed home folders.
- Use only `git`, `gh`, `node`, `npm`, `claude`, `uv`, `specify`, POSIX `sh` builtins, and the
  standard POSIX tools that the steps use, such as `mkdir`, `sort`, `grep`, `awk`, `sed` and `sleep`.
- Do not pass `-R` with a different repo to `gh`.
- Run commands from the root of the current checkout (main checkout or worktree,
  `git rev-parse --show-toplevel`). Paths such as `.claude/skills/...` are relative to it.
- Never put generated text (titles, focus text, bodies, findings) inside double quotes or a heredoc
  in a shell command: backticks and `$(...)` in it would run. Write long text to a scratchpad file
  with the file tool and pass the file (`--body-file`, `git commit -F`, `-F body=@<file>`,
  `--prompt-file`). Put a short one-line text in single quotes, and write each `'` in it as `'\''`.

These tools must be on the PATH: `git` 2.31 or later; `gh` 2.50 or later; `node`; `specify` for Spec
Kit; `uv` for Spec Kit setup and `spec-review-page`. `gh auth status` shows a login, and
`gh api repos/tmathura/antigravity-plugin-cc --jq .permissions.push` prints `true`. If
`command -v <tool>` prints nothing, stop and tell the user what to install.

Shell variables do not carry over between Bash calls. Start each call that needs a path with these
two lines:

```bash
MAIN="$(cd "$(git rev-parse --path-format=absolute --git-common-dir)/.." && pwd)"   # main checkout
WT_ROOT="$MAIN/.claude/worktrees"                                                    # worktree folder
```

## Naming

| Thing | Format |
| --- | --- |
| Ticket id | `#<n>`, a GitHub issue |
| Branch | `<type>/<n>-<slug>`, lowercase, such as `feature/12-copilot-review-polling`. The type is `bugfix` if the issue has the `bug` label, otherwise `feature`. |
| Slug | 3 to 5 words from the issue title, kebab-case, ASCII only |
| Worktree folder | `$WT_ROOT/<type>-<n>-<slug>` |
| Planning folder | `.specify/specs/NNN-<name>/` or `.specify/bugs/NNN-<slug>/`. `NNN` is the issue number padded to 3 digits ("Folder names" in `docs/development.md`). |
| Commit subject | `[#<n>] Imperative description`, 72 characters at most, no full stop at the end |
| Commit trailer | a blank line, then the `Co-Authored-By:` line that Claude Code gives for this session. Leave it out if there is none. Do not write a model name from memory. |
| PR title | the commit subject format, for the whole change |
| Export branch | `export/<n>-history`, with the number of the ticket (`EXPORT.md`) |
| Export worktree | `$WT_ROOT/export-<n>-history` |
| Export commit subject and PR title | `[#<n>] Export the history of #<n>`, exactly |

## Worktrees

- Each ticket gets one worktree under `$WT_ROOT`, and after its merge one more for its export.
- The main checkout stays on `main`. Do not edit it for a ticket.
- If `.env` exists in the main checkout, copy it into each new worktree of a ticket. Copy nothing else.
- Enter a worktree with `EnterWorktree`. Set `path` exactly as `git worktree list --porcelain` prints
  it after `worktree ` (on Windows `C:/...`, not `/c/...`).
- If the session is in another worktree, call `ExitWorktree` with `action: "keep"` first. Remove a
  worktree with `git worktree remove` from the main checkout, because `ExitWorktree` does not.

## Commands

| Purpose | Command |
| --- | --- |
| Install | `npm ci --include=dev` (with the dev dependencies that the build needs, also when `NODE_ENV=production` is set) |
| Build | `npm run build` (the `tsc` type check) |
| Test | `npm run test:short` and `npm run check-version`. The first one runs the tests of `npm test` with a short report. Give the call a limit of 600000 ms. When it does not show the cause of a failure, run `npm test` with the same limit |
| Validate | `claude plugin validate .` (skip with a note if `claude` is not on the PATH) |

Run them in a subagent ("Subagents", below), in this order, each time. The install runs each time when
`package-lock.json` exists, also when there is a `node_modules/` already. If it fails, run none of the
other commands, and handle it as any failed command (`workflow-manual` Step 5).

## Subagents

The main session keeps the verdicts, the gates, the scope decisions, the commits and the round
record. The work in this table runs in a subagent. Each Agent call names its `model`, `opus` or
`sonnet`, never `haiku`. A skill's own `model:` line does not apply inside a subagent.

| Work | `model` |
| --- | --- |
| Implementation with its tests: `/speckit-implement` tasks, `/speckit-bug-fix`, the edits of a plan-mode plan, a round's fix to code | `opus` |
| `/speckit-analyze` | `opus` |
| The commands of "Commands" in one call, and `/speckit-bug-test` | `sonnet` |
| The first check of a round's findings, in one call | `sonnet` |
| The spec review page ("Checking review findings") | `sonnet` |

These stay in the main session: a round's fix to spec, doc or rule text; `code-review` and the docs
check; the calls of the local reviewers; a finding that one grep or one file read can check; the
install alone, in `workflow-branch`.

The rules of a step for its own subagent or failure (the page step, `BUG-TRIAGE.md`) win over this
section.

**The prompt** gives the absolute path of the checkout, the task, the files to read (the plan, the
issue text, the findings), the files that the task can change, each answer that the workflow
already gives, and the owner's instructions ("Instructions of the owner" in `workflow-auto`). It also
gives these rules, which win over the text of a skill:

- Run every command from that checkout. Do not stage, commit, push or write to GitHub.
- Never ask the owner, never decide a gate or the scope, and never start a subagent. When the task
  needs one of these or a change to another file, or when a test or another command fails, stop and
  change nothing more. Return the question or the failure, with the output of
  `git status --porcelain`. These do not stop the task: a test written first, to see it fail
  ("Failing test first" in `BUG-TRIAGE.md`), and a build error in code that an implementation just
  wrote, which it fixes. Before you stop, run
  `npm test` when `npm run test:short` does not show the cause, and write a failed check of
  `/speckit-bug-test` to `test.md`. A `/speckit-bug-fix` that stops writes `fix.md` only when the fix
  is done, or when the main session tells it to end.
- Report each command with its exit code and its last output lines, and the details of a failure.
  An implementation also lists the changed files. A check of findings gives for each one the file,
  the line, the text found there, the code that calls it and what `main` does, and no verdict.
  `/speckit-analyze` gives its whole report.

**One at a time.** While a subagent runs, the main session changes nothing in the checkout and starts
no other subagent.

**The note.** Before each call, write the task and the files that it can change to
`<scratchpad>/agent-<task>.txt`. `<task>` is a new short name for each call. Start the `description`
of the Agent call with it. Write the state of the checkout to a file of its own:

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
failed test, that is `workflow-manual` Step 5: the main session decides which kind of failure it is
and counts the tries. The main session allows another file when the ticket's scope needs it. A file
that passes the 3-file limit of `workflow-manual` Step 4, or a plugin file in a plan-mode ticket, is
a question for the owner, or for the table of `workflow-auto`. Send the answer to the same subagent
with `SendMessage`, also a fix that `/speckit-bug-fix` still has to make. When a bug fix will not go
on, tell it to write `fix.md` with its status and end. A call that only ran commands is over: an
implementation call fixes the code (the main session fixes text), and a new call runs the commands
again.

**After a summary,** a subagent can still run. Before you change anything in the checkout, look for
`agent-*.txt` notes with no line `closed`. For each one, do "A lost subagent report" in `RECOVERY.md`.
Do the same when a report does not come.

## Spec Kit

- Use Spec Kit only if `$MAIN/.specify/` exists and `command -v specify` finds the CLI.
- The order is `/speckit-specify`, then `/speckit-clarify` if the spec has open questions, then
  `/speckit-plan`, `/speckit-tasks` and `/speckit-analyze` (in a subagent: "Subagents"), until it is
  clean ("The analyze passes", below).
- The questions of `/speckit-clarify` are for the owner ("When to ask the user" in `workflow-manual`).
  An assumption that `/speckit-specify` or `/speckit-clarify` wrote for a requirement that the issue
  leaves open is such a question too.
- `tasks.md` holds no work that can be done only after the merge. When `/speckit-tasks` writes such a task,
  take it out, and make it an acceptance criterion of the issue. The release run needs neither,
  because the workflow always does it.
- Specs go in `.specify/specs/NNN-<name>/` (see "Naming"). `.specify/feature.json` points to the
  current spec. It is per checkout and gitignored.
- `workflow-branch` creates the branch, not Spec Kit.
- `/speckit-specify`, `/speckit-plan` and `/speckit-tasks` rewrite their files and lose earlier
  decisions. Make corrections by hand, then do "The analyze passes" again.

### The analyze passes

`/speckit-analyze` is required in the spec flow. Run it after `/speckit-tasks`, before the plan review,
until it is clean. Run it again after the fixes of each plan review round, before the end conditions
of the loop. The findings of a pass in a review round count as findings of that round. One run is a
pass. `.specify/feature.json` must name the folder of this ticket. A new worktree has no such file, so
write it first, from the `Spec:` line of the issue ("Using it" in `docs/development.md`). A run that
fails is no pass: handle it as a step skill that fails.

1. Check each finding of the pass ("Checking review findings", below). Fix a confirmed one by hand in
   the spec folder. A rejected one is left, with its class and reason. Only the owner can leave a
   confirmed one (point 3), but never a conflict with the constitution. Ask first about a fix that
   changes the scope. A finding stays open until it is fixed or left, also when a later pass does not
   name it. Then write the line of point 4, and run the next pass, unless point 2 or 3 ends the passes.

   A change, also a fix between two passes, can touch a finding that was left. Before the change, move
   that finding from `left` to `open` in the line, with its class and reason. Right after the change,
   check it again, before the next pass: fix it, or leave it again. Do not ask again about one that the
   owner left while its reason still holds.
2. A pass is clean when it reports nothing, or only findings that were left, and no earlier
   finding is open.
3. Stop after 3 passes that were not clean, or after a pass with an open finding for which nothing was
   changed. Write the line of point 4 with `; stopped` at its end, then ask: **Three more passes
   (Recommended)** / **Leave the open findings, each with its reason** / **Stop**. Write the answer
   in the line before the next pass: take out `; stopped`, and move each finding that the owner leaves
   from `open` to `left`. After the first answer, `<n>` starts again at 1. After the second, one more pass
   must be clean.
4. After each pass, write one line in the `## Plan comparison` section of the issue, above the line on
   the plan review. It replaces the line of the pass before:
   - `Analyze: clean after <n> passes; left: <finding>: <class>: <reason>`, or `left: none`;
   - `Analyze: not clean after <n> passes; open: <finding>; left: <finding>: <class>: <reason>`, with
     `none` for an empty list. The class of a finding that the owner left is `owner`. A finding that moves
     back to `open` keeps its class and reason there. Name a file without its folder, because the folder
     can get a new name. A session that goes on takes the count and both lists from this line. Before
     the next pass, it checks each open finding again (point 1), and when the line ends with `; stopped`,
     it gets the answer of point 3.

   While there is no issue, write it in that section of the ticket draft. When the issue has no such
   section yet, add it with the whole comparison. The body of the commit that holds the spec change has
   the same line. A spec with no clean line in the issue has not passed.

**A later change.** Before you change a file in the spec folder after a clean pass (also for an edit
after **Edit first**), change the line in the issue or in the ticket draft to
`Analyze: not clean after 0 passes; open: <each finding of the left list that the change touches,
with its class and reason>; left: <the others>`. After the change, check the open ones (point 1), and do
the passes again, counted from 1. A tick in `tasks.md`, `review.md`, and the numbered folder name and
paths that `workflow-ticket` sets are no such change.

### Planning mode

"Ticket workflow", step 1, in `docs/development.md` holds the rule. "Touches the plugin" is the file
test in "Is this ticket a release?" below.

| The change | Mode |
| --- | --- |
| Touches the plugin and fixes a defect, also an upstream bug-fix port | Spec Kit bug triage |
| Touches the plugin, anything else (behaviour, refactor, prompt or skill text, an upstream feature port) | Spec Kit spec flow |
| Does not touch the plugin (docs outside it, tests only, tooling, CI, Spec Kit, the workflow) | Claude plan mode |

- Decide from the issue text and the files the plan will change. If unclear, ask.
- Before you offer or use bug triage, read `BUG-TRIAGE.md`: it says when bug triage may be used.
- A plugin change never uses plan mode. Its planning-mode question offers only bug triage and the
  spec flow.
- Give the issue its type label ("Tickets" in `docs/development.md`) before the branch is made.
- **Folder line:** the issue body ends with `Spec: .specify/specs/NNN-<name>/` or
  `Bug notes: .specify/bugs/NNN-<slug>/`. When you plan in Step 1, `workflow-ticket` adds it.
  When you plan in the worktree for an issue that already exists, add it yourself: append it to the
  body from `gh issue view <n> -R tmathura/antigravity-plugin-cc --json body --jq .body` in a scratchpad
  file, then `gh issue edit <n> -R tmathura/antigravity-plugin-cc --body-file <file>`.
- On resume, the table "Where the run goes on" in `workflow-manual/resume.md` says what to do with
  planning that is missing or not finished. A plan-mode ticket that grows into plugin files: stop and ask.
- **Spec flow:** pass the folder: `/speckit-specify SPECIFY_FEATURE_DIRECTORY=.specify/specs/NNN-<name>
  <description>` when the issue exists, or `.specify/specs/<name>` in Step 1, before the issue exists.
  In Step 1, first check that no untracked `$MAIN/.specify/specs/<name>/` exists. Then follow the order
  above. The plan for the review loop is each Markdown file of the folder but the review page ("The text
  of a spec or assessment review" in `REVIEW-LOOP.md`). In a worktree, check that `.specify/feature.json`
  exists after specify.

## Commit and push rules

- Starting `workflow-manual` counts as permission for every commit, push and PR it makes. It gives
  **no** permission to merge into `main` or to publish a release. Merge only after the user answers
  the Step 9 question, and publish only after the user answers the Step 9 release question. The one
  exception: starting `workflow-auto` without `--ask-merge` gives permission to merge each PR that
  Step 9 finds ready, and to publish each release whose release run allows publishing.
- The permission for a ticket covers its export PR too (`EXPORT.md`): its commit, push and PR, and its
  merge once the ticket's own PR is merged. There is no second merge question.
- Never commit or push on `main`.
- Never `git add .` or `git add -A`. Stage files by name, or use `git add -u`.
- If a hook fails, fix the cause and make a new commit. Never use `--no-verify`. Never `--amend`.
- Never force-push unless the user asks.

## Questions to the user

- Use `AskUserQuestion` with 2 to 4 options. Put the recommended option first and add
  `(Recommended)`.
- Step skills act as soon as they are invoked. Do not add "proceed?" questions inside them.
- If a step skill fails, show the error and ask: **Retry (Recommended)** / **Skip** / **Abort**.
  Do not ask this after a push that push protection refused, or for a secret that is on GitHub already:
  do "The stop for a secret" in `SENSITIVE-TEXT.md`.

## Reviewers

This is the only list of the workflow's reviewers. Each reviewer has one row here and one file in
`.claude/skills/workflow-common/reviewers/`. `code-review` and the docs check are steps of the code
review round (`REVIEW-LOOP.md`), not reviewers of this list.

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
| CodeRabbit | `CodeRabbit` | `reviewers/coderabbit.md` | Rate-limited: goes on without it, and the PR says so, as long as Copilot (GitHub) is available for the head. Otherwise waits for the limit, as its file says. Timeouts: the row on poll timeouts in `workflow-auto` |

Every record (of a review round, the plan comparison, the PR body) uses the record name. The two
`Copilot` names stay apart by their line in the PR body: `Review round` or `PR review`. The record of
a PR review round can name both, so there the online one is `Copilot (GitHub)`.

**Sections of a file,** in this order:

- Local: Readiness check and its fix; Calls; Background call; Wait and recover; Verdict words; Skip
  records; Outside this file.
- Online: Request a review; Wait and try again; Skip records; Read its review; Outside this file.

"Outside this file" lists each script, test and doc that names the reviewer.

**Add a reviewer:** add its row and its file, and change the places that its "Outside this file" names.
An online reviewer always needs an entry in `poll-reviews.mjs`, with tests.

**Remove a reviewer:** first remove its own parts from the scripts, tests and CI files that its "Outside
this file" names, but keep a shared file and the samples of its record name in the tests. Change each
rule there that still asks for the reviewer (the constitution, by its own amendment steps). Then delete
its row and its file. Add its record name and its skip records to "Removed reviewers".

**Removed reviewers:** none.

## Checking review findings

A finding from a local or an online reviewer is a claim, not a fact. Check each one against the code.
"Subagents" says which findings a subagent checks first. The main session gives every mark.

Also check it against the behaviour before the ticket: what `main` does without this branch. Reject a
finding that would change that behaviour, unless the issue asks for the change, or the ticket cannot do
without it. The owner's instructions ("Instructions of the owner" in `workflow-auto`) count as part of the
issue here, but the plan wins over one when the `Instructions:` line says `kept:`. If that behaviour is a
real problem, say so in the reason, so that it can get its own ticket. A change that the ticket cannot do
without, and that the issue does not ask for, is a finding that changes the scope (**confirmed**, below),
but not a refactor that the change needs (`workflow-manual` Step 4). A finding on what the issue asks for,
or one that says this branch broke that behaviour, is checked as usual.

Fix a finding only when it can happen in normal use, loses data, is a security problem, or breaks
something that the ticket, the constitution, or `CLAUDE.md` and the docs it links to ask for. Reject
any other rare case with one line of reason, and add no code, option or test for it.

**A requirement or a contract** is a requirement, an acceptance criterion, a decision, the scope, or a
published contract (a command, a flag, an output shape or a file format).

Mark each finding, and print the marks as a short list:

- **confirmed**: it is true, and the rules above do not reject it. Apply it without asking, with two
  exceptions:
  - a fix that changes an existing test ("No requirement or contract change" in `REVIEW-LOOP.md`);
  - a finding that changes the scope ("When to ask the user" in `workflow-manual`). Never apply it
    without the owner's answer: **Apply it** / **Reject it**. (In bug triage, a fix that changes a
    contract gets the question of "Mode: spec flow" in `BUG-TRIAGE.md` instead.) On **Apply it**, first
    change the issue ("Scope change" in `docs/development.md`), or the plan and the ticket draft while there is no issue.
    On **Reject it**, the reason in the record is the owner's. Do not ask again about a choice that the owner made.
- **rejected**: it is not true, or a rule above rejects it. Write its class ("The record" in
  `REVIEW-LOOP.md`) and the reason in one line.
- **unclear**: you cannot tell. Ask: **Apply the confirmed findings, skip the unclear (Recommended)** /
  **Choose which** / **Stop the loop**.

A rejected finding that comes back in a later round with the same point (by its meaning, not its
words) and the same evidence is rejected again with the earlier reason, with no new check. Check it
again when it has new evidence (the text it points at changed, it names a new case, or the issue now
asks for the change), or when you cannot tell.

**Spec review page.** It applies to the ticket's own planning folder, the one in the issue's `Spec:`
or `Bug notes:` line. `workflow-pr` does it before each push, when every change in the folder is in a
commit. No commit and no review round builds the page. In the commit of the page or of its removal, the
untracked files that check 4 of `workflow-pr` let pass are left out on purpose: `workflow-commit` asks
nothing about them. Leave the page of a merged ticket alone. Do the first of these that fits:

- **An upstream port whose `assessment.md` verdict is now `invalid`** has no page. If the folder
  has a page the skill built, `git rm` it and commit with `workflow-commit`, the description
  `Remove the spec review page` and the file list `<folder>/review.md`. Otherwise do nothing.
- **A `review.md` without the skill's marker** (its Step 1) was written by hand: leave it alone.
- **No `review.md`:** build the first page with steps 1 and 2 below.
- **A page the skill built:** read the snapshot that it records:

  ```bash
  git show HEAD:<folder>/review.md | sed -n '1s/^<!-- spec-review-page: generated by .*; snapshot: \([^ ]*\) -->$/\1/p'
  ```

  Then compare the folder's Markdown with it, but not the page itself, which is Markdown too:

  ```bash
  git diff --quiet <snapshot> HEAD -- ':(top,icase,glob)<folder>/**/*.md' ':(top,exclude)<folder>/review.md'
  ```

  Exit 0: the page is current. Leave it alone. Any other exit, or no snapshot in the page: refresh the
  page with steps 1 and 2 below.

"What moved" shows what changed since the last pushed page. Read its snapshot with the first command
above, with `origin/<branch>` in place of `HEAD`.

1. Run `spec-review-page` on the folder in a subagent: an Agent call with `model: sonnet`
   ("Subagents").
   - Before the call, note `git rev-parse HEAD` and `git branch --show-current`. Below, "status"
     is `git status --porcelain --untracked-files=all`, and `<folder>` is the folder's path
     without the `/` at its end. Status must list nothing now but the untracked files that check 4 of
     `workflow-pr` let pass (below, "the passed files"), and
     `git check-ignore -q -- <folder>/review.md` must exit with 1 (not ignored). If not, stop and
     report it. Delete `<scratchpad>/content.md` if it exists.
   - The prompt gives the checkout's absolute path, the folder's path relative to it, and the
     session's scratchpad for the skill's `content.md`. It says: run every command from the
     checkout, and build the page with the `spec-review-page` skill
     (`.claude/skills/spec-review-page/SKILL.md`). Start "What moved" at `<snapshot of the last
     pushed page>`; when no page was pushed yet, leave that section out instead. Do not stage or
     commit. Report the build's exit code, its line `missing anchors: <n>` and its last line. Where the
     skill says to ask, stop and report the question.
   - Wait for the report. Check each report in this order:
     - If HEAD or the branch changed, or status lists any file but `<folder>/review.md` and the
       passed files, do not retry. Stop and report what changed, so that the owner decides what
       happens to it.
     - If the report holds a question from the skill, ask the owner that question. Send the answer to
       the subagent with `SendMessage`, and wait for its next report. An answer that stops the build
       makes it a failed build.
     - Otherwise the build passed only when the report gives exit code 0, `missing anchors: 0` and a
       last line that starts with `wrote`, status lists `<folder>/review.md`, that file exists, and
       `git diff --cached --quiet` succeeds (nothing is staged).
   - Any other result is a failed build: do "A failed page build" in `RECOVERY.md`. Never push
     without the refresh.
2. Commit the page on its own: `workflow-commit` with the description `Refresh the spec review page`
   and the file list `<folder>/review.md`. This rule is the request to commit that
   `spec-review-page` Step 5 waits for.

## Blind plan

Before Claude's plan is shown, each local reviewer writes its own plan from the task alone. They do
not see Claude's plan. Run it once per ticket, in every planning mode.

1. Write `<scratchpad>/blind-plan-<n>.md` with the file tool. In Step 1, before the issue exists,
   use a short kebab-case name for the task in place of `<n>`. Put in it this request, then the
   issue title and body from `gh issue view <n>` (in Step 1: the task description), without the
   folder line, and then the owner's instructions, when there are any:

   > Plan the change that the text below asks for, in the repo in the current directory. Read the
   > code and docs you need, but do not change any file. Give a short plan, as a list: the root cause
   > (only for a bug); the files to change, and what changes in each; the approach, and any simpler
   > option you see; the tests or checks that prove it.

   Put nothing from Claude's plan or reasoning in it. When the task uses files outside the repo,
   paste their text into the prompt file, because the reviewers' sandbox reads only the repo. Do
   the same in a plan review prompt file. An issue that already has a `## Plan comparison` was
   planned before: do not run the blind plan again.
2. Start each ready local reviewer with the blind plan call of its file, as "Background calls" in
   `REVIEW-LOOP.md` says, then plan while they run. Until every call has ended, write nothing in the
   checkout that shows Claude's plan: in the Spec Kit modes, read the code, and start the skill that
   writes the planning folder only after the calls end. (A plan-mode plan lives outside the
   checkout.) Plan with the ready reviewers, or skip this step when none is ready. A blind-plan call
   that fails twice only leaves out that reviewer's plan. Say in the comparison which plan is missing
   and why.
3. When the plans are done, write a short comparison: where they agree, where they differ and why,
   and what Claude took from them. Claude's plan with those changes (the merged plan) is the plan
   for the review loop. Ask about a difference that needs the owner's decision as for an unclear
   finding.
4. The comparison goes in the issue body as a `## Plan comparison` section. In Step 1 it is part of
   the ticket draft, and `workflow-ticket` puts the folder line after it. For an issue that exists,
   edit the body as for the folder line ("Planning mode"), but put the section above the folder
   line, so the folder line stays last. `workflow-pr` copies the section into the PR body. The first
   line of the section names the owner's instructions, when there are any ("The plan follows them" in
   `workflow-auto`).
5. Each round of the plan review is a comment on the issue ("The record of a plan review round" in
   `REVIEW-LOOP.md`). When the loop has ended, the section gets its last line ("The end line" there).

## Release

### Is this ticket a release?

Decide in Step 4, from the files the ticket changes.

| The PR changes | Release? |
| --- | --- |
| Anything under `plugins/antigravity/`, or `.claude-plugin/marketplace.json` | Yes. Claude Code updates an installed plugin by its version. |
| Only files outside those: `docs/`, `tests/`, `.github/`, `.specify/`, `.claude/`, `scripts/`, `package.json`, `package-lock.json`, `tsconfig.*.json`, `README.md`, `CLAUDE.md`, `UPSTREAM.md`, `NOTICE`, `.gitignore`, `.gitattributes` | No. These are not part of the installed plugin. |

For a release, pick the level by what users see ("Release" in `docs/development.md`): a patch for a fix
or a change they do not notice, a minor version for a new command, flag or behaviour that breaks
nothing, and a major version when a command, flag or output shape is removed or changes in a way that
breaks use.

Then, in the same PR: run `npm run bump-version -- X.Y.Z`, add the `CHANGELOG.md` entry ("Publishing"
in `RELEASE.md`), and say the level and the reason in the PR body. These files do not count toward the
3-file limit. Each user-facing ticket is its own release; do not batch.

## PR body

The squash commit on `main` is this body, so it is the one record of the ticket. Keep the headings as they are,
because the history export finds a section by its heading. An export PR has the shape in `EXPORT.md` instead.

```markdown
## Problem
What was wrong, with evidence (error text, issue link, failing case).

## Change
What changed and why. Name any change to a contract, schema, CLI flag or infrastructure.

## Testing
What ran locally (commands and results), and what CI covers. Say so if nothing could run.
Not checked: <a check that did not run>: <reason>

## Plan comparison
The issue's `## Plan comparison` section, copied. It names each dropped option with its reason.

## Review rounds
Plan review: <n> rounds.
- Rejected: <reviewer>: <finding>: <class>: <reason>

Review round (`code-review`, <record name of each local reviewer>): <n> rounds, last result <result per reviewer><, ended because no finding changed a requirement or a contract>.
- Round <k>: <verdict of each reviewer>; <n> fixed, <n> rejected.
- Rejected: <reviewer>: <finding>: <class>: <reason>

PR review: <n> rounds. Last review of each online reviewer: <record name>, <state>, on <short sha>.
- Round <k>: <verdict of each reviewer>; <n> fixed, <n> rejected.
- Rejected: <reviewer>: <finding>: <class>: <reason>

## State
What is left open, or "Nothing is left open."
Not met: <acceptance criterion>: <reason>

Closes #<n>

<the trailer from "Naming">
```

- **Change** also links the bug folder and lists the "Deviations from Assessment" of `fix.md` (bug
  triage), or says what changed against the plan (spec flow). It names the owner's instructions that the
  ticket follows.
- **Testing** has one "Not checked:" line for each check that did not run.
- Leave out **Plan comparison** when the issue has none. Add a dropped option or a reason that the
  copied section does not have.
- Leave out **Review rounds** until there is something to report. It has one line for each round
  of the last two loops, and for each rejected finding. Leave out its part on the plan review when no
  plan review ran. The record of a PR review round that made no commit is only here, so a
  rewrite keeps it word for word.
- **State** holds each open `not applied:` line of the plan review and of both review loops, word for word.
  Remove the line when a later record says that the finding is fixed or rejected.
- **State** also has one `Not met:` line for each acceptance criterion of the issue that is not met. It is
  allowed only for one that can be met only after the merge, that the owner agreed to leave open, or that
  falls away because an upstream port has the verdict `invalid`. A rewrite keeps the line word for word.
  Remove it when the criterion is met.
- The last lines are `Closes #<n>`, a blank line and the trailer of the commits, so that the squash
  commit keeps the trailer. Leave the trailer out if the commits have none.
- Do not add a "Generated with Claude Code" footer.
- Each push to an open PR rewrites the body so it describes the branch as it is now. Never add a
  change log to it.
