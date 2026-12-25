---
name: workflow-manual
description: Run the antigravity-plugin-cc ticket workflow end to end (blind plans and plan, GitHub issue, worktree branch, implement, test, commit, one review round of code-review and the local reviewers, PR, PR review loop, merge). Asks only for the planning mode, to approve the plan and issue, before merging the PR into main, and before publishing a version's GitHub release; everything in between runs without asking unless something needs a decision. Use to start new work or resume a ticket in antigravity-plugin-cc.
argument-hint: "[issue number to resume or start from | new]"
---

# workflow: manual

First read the repo's `.claude/skills/workflow-common/REFERENCE.md`, as its "Reading these files" says: once, and again after each summary of the conversation or change of checkout. It holds the repo facts, the names,
the commands and the index of the files with the loop rules. This file does not repeat them.

Three parts of this skill are in files next to this one: `resume.md`, `plan.md` and
`pr-and-merge.md`. A stub below says when to read each.

## When to ask the user

Always ask:

1. Which planning mode to use (Step 1, or the start of Step 4 for an existing issue).
2. To approve the plan, and to create the issue as drafted (Step 1).
3. Whether to merge the PR into `main` (Step 9). Never merge without this answer.
4. Whether to publish the GitHub release, when the PR raised the plugin version (Step 9).

Also stop and ask when:

- no ticket id was given and no task was described;
- more than 3 hand-written files must change (Step 4);
- a test failure needs a test changed, is an environment problem, or still fails after 3 fixes
  (Step 5);
- a review finding is unclear, or the blind plans differ in a way that needs a decision;
- a loop reaches its round limit;
- a review loop can end because no finding of the round changes a requirement or a contract, or a fix
  would change an existing test (`REVIEW-LOOP.md` "No requirement or contract change");
- untracked files appear that this ticket did not create;
- a step skill fails.

Do everything else without asking: the branch, tests, review, commits, the local review loop, applying
confirmed findings, push, PR, the PR review loop, and cleanup after the merge.

At each step, print one status line, for example "Step 7: round 1 found nothing; opening the PR."

Do not end the turn between steps. Do not write "continue?" in chat. End the turn only for one of the
questions above, for a background wait (say in one line what you are waiting for), or at the end of
the run. If the user says to stop at a step, ask at that step.

When `workflow-auto` runs this skill, the answers in `workflow-auto` replace these questions, and
the turn does not end to ask. With `--ask-merge`, the merge and release questions are still asked.
Step 9's readiness checks and `--match-head-commit` still apply.

## Input

`$ARGUMENTS` is a ticket id (`12` or `#12`), or empty, or `new`.

- **A ticket id with a branch:** resume it (see "Resume").
- **A ticket id with no branch:** read the issue with `gh issue view <n>`, assign it with
  `gh issue edit <n> -R tmathura/antigravity-plugin-cc --add-assignee @me`. Classify it with
  REFERENCE.md "Planning mode". Before the branch, check the issue against "Tickets" in the repo's
  `docs/development.md`. If it does not match, fix it with `gh issue edit`: the title, the
  sections (keep the author's text), and exactly one type label (remove any other type label).
  If the planning in Step 4 shows that the type label is wrong, fix it then. Then start at Step 2. At the start of Step 4,
  ask which planning mode to use, with the one the rule picks marked (Recommended): **Bug triage**
  / **Spec flow** if it touches the plugin, otherwise **Claude plan mode**. Plan once, in the
  worktree, with the issue text. With Spec Kit, the folder has the issue number from the start
  (`slug=NNN-<slug>` or `SPECIFY_FEATURE_DIRECTORY=.specify/specs/NNN-<name>`), and you add its `Bug notes:` or
  `Spec:` line to the issue (REFERENCE.md "Planning mode"). Run the blind plan, write the
  Constitution Check, and run the local review loop on the merged plan, as in Step 1, before the
  code. Read `REVIEW-LOOP.md` before the blind plan. For an issue that touches the plugin, read
  `BUG-TRIAGE.md` and `plan.md` before the planning mode question: `BUG-TRIAGE.md` says when bug
  triage may be offered.
- **Empty or `new`:** start at Step 1. If no task was described, ask: **Describe and plan
  (Recommended)** / **Give an issue number** / **Abort**.

## Resume

Look for a branch of the ticket: `git -C "$MAIN" branch --list "feature/<n>-*" "bugfix/<n>-*"`. When it
prints one, read `resume.md`. It finds where the run stopped, and says from which step to go on.

## Step 0. Track the steps

Track the steps of this run with the session's todo tool, or print a checklist if it has none.

## Step 1. Plan and ticket

Ask which planning mode to use. Mark the mode that REFERENCE.md "Planning mode" picks as
(Recommended), and give the reason in one line. For a change that touches the plugin, offer only the
two Spec Kit modes, and read `BUG-TRIAGE.md` and `plan.md` before you ask: `BUG-TRIAGE.md` says when bug
triage may be offered.

Pull `main` in the main checkout (`git -C "$MAIN" pull --ff-only origin main`; if it fails, stop
and report). Read `REVIEW-LOOP.md` before the blind plan. Then start the blind plan (REFERENCE.md)
with the task description, and plan in the chosen mode while it runs; REFERENCE.md says what you may write in the checkout before it ends.
Before you show the plan, write the comparison and merge what you take into the plan (Spec Kit files
by hand). Show the comparison with the plan for approval.

- **Claude plan mode**: once the blind plan has started, `EnterPlanMode`, read the code, write the
  plan, then `ExitPlanMode` for approval.
- **Spec Kit spec flow** and **Spec Kit bug triage**: read `plan.md` before you offer or use one of
  them. It holds how each one plans in Step 1.

Run the local review loop on the approved plan (`REVIEW-LOOP.md`). Before each round, read
REFERENCE.md "Checking review findings". A bug triage plan goes in a
prompt file, as a plan-mode plan does. Apply confirmed findings to the plan. Correct Spec Kit files
by hand.

Draft the ticket from the plan: its title, body and one type label, as "Tickets" in the repo's
`docs/development.md` says, with the `## Plan comparison` section. Pass the type label to
`workflow-ticket` apart from the body, not as a line in it.

With Spec Kit, also pass the planning folder, as `plan.md` says.

Ask: **Create as drafted (Recommended)** / **Edit first** / **Stop**. Say what the reviewers changed in the
plan. On **Edit first**, put the edit in the plan and the draft. An edit that changes a requirement or a
decision starts a new plan review. Then ask this question again. On **Create as drafted**, invoke
`workflow-ticket` with the draft and keep the issue number.

## Step 2. Branch

Work out the type and slug (see "Naming" in REFERENCE.md). Print the branch name. Invoke
`workflow-branch` with the issue number, type and slug.

## Step 3. Read the repo context

Read the root `CLAUDE.md` in the worktree and the docs it links to. Read
`.specify/memory/constitution.md` if it exists. If there is no `CLAUDE.md`, say so in one line.

## Step 4. Implement

- For an existing issue that has not been planned yet, plan it first (see "Input", a ticket id with
  no branch), and add the comparison to the issue (REFERENCE.md "Blind plan").
- Before you write code, say in a few lines which files you will change and why.
- The implementation runs in a subagent ("Subagents" in REFERENCE.md): the `tasks.md` work,
  `/speckit-bug-fix`, or the edits of a plan-mode plan. The decisions below stay in the main session.
- With Spec Kit feature planning, work through `tasks.md` and tick each task when it is done.
- With bug triage, read `BUG-TRIAGE.md` before this step. Run `/speckit-bug-fix slug=NNN-<slug>`,
  then handle its result ("Bug triage" there). For an upstream port with verdict `invalid`, skip fix and test, and update the
  `UPSTREAM.md` row instead.
- When a decision, a count, the scope, the approach or the shape of a test departs from the spec, do the sweep in
  the repo's `docs/development.md` ("Keeping the spec current") before you commit. Spec files that
  change this way do not count toward the 3-file limit below.
- When the scope of the ticket changes, add the dated scope line to the issue ("Tickets").
- Make one change per ticket. Do not change things nobody asked for.
- If more than 3 hand-written files must change, stop and suggest separate tickets. Generated files
  and lockfiles do not count.
- When behaviour changes, update the docs in the same change.
- Decide whether the ticket is a release ("Is this ticket a release?" in REFERENCE.md). Say in one
  line which it is, and for a release the level and why. A release ticket bumps the version and
  adds its `CHANGELOG.md` entry in this PR; read `RELEASE.md` ("Publishing") before that entry.

## Step 5. Test

Run the commands from "Commands" in REFERENCE.md, and `/speckit-bug-test` below, in a subagent
("Subagents" there). It returns a failure and fixes nothing. If none are set, say "No build, format or test
commands are configured" and go on.

With bug triage, read `BUG-TRIAGE.md` before this step. Then run `/speckit-bug-test slug=NNN-<slug>`
and handle its result ("Bug triage" there).

If something fails, decide which kind of failure it is **before you touch a test**:

- **The code is wrong:** fix it, go back to Step 4, and test again. Ask after 3 failed attempts.
- **The test is wrong:** stop and ask before you change it.
- **The environment is wrong** (tools, PATH, network, auth): stop and ask.

Never hide a timing problem with a sleep or a retry in a test.

## Step 6. Commit

Invoke `workflow-commit` with a one-line description of the diff and the list of files this
ticket changed. With bug triage, read `BUG-TRIAGE.md` before this step (its "Input" rule checks the
folder before each commit). The list includes the Markdown files of `.specify/bugs/NNN-<slug>/`,
the path in the issue's `Bug notes:` line. List a planning folder's files by name, not the folder,
so a `review.html` or a leftover build file is not swept in; the page gets its own commit before the
push (Step 8).

## Step 7. Review round

Read `REVIEW-LOOP.md` before this step. Run the code review round ("Code review round" there) with
the plan in the focus text. Before each round, read REFERENCE.md "Checking review findings" and
`REVIEW-LOOP.md` "Code review round". With bug triage, also read `BUG-TRIAGE.md` before this step. A resume at this step
starts a new round on the current head, unless the loop has ended (`resume.md`, point 3). Note
`git rev-parse HEAD` before the reviewers of a round start.

1. The docs check: check the diff against `CLAUDE.md` and the docs it links to. With Spec
   Kit feature planning, also check it against `spec.md` and `plan.md`. With bug triage, check it
   against `assessment.md` and the "Deviations from Assessment" in `fix.md` (only `assessment.md`
   for an `invalid` port). The skip sentence in `REVIEW-LOOP.md` holds here and for `code-review`.
2. Report the checks that ran and the findings, with `path:lines` and their source, or "No
   deviations found".
3. Check the findings of all of them together (REFERENCE.md). The first check of the findings and each
   fix to code run in a subagent ("Subagents" there). Fix the confirmed ones by the rules of
   Step 4, and run Step 5 again. With bug triage, a round that changed the fix also updates
   `fix.md` (`BUG-TRIAGE.md`, Edits). Test the end conditions of `REVIEW-LOOP.md`. Then commit with `workflow-commit`, the description
   `Address review round <k>` and a body that gives the outcome of each finding, with the record
   that `REVIEW-LOOP.md` "Code review round" describes. A round that fixes nothing commits as that
   section says. Then run the next round, until the loop ends by its rules.

## Steps 8, 8b and 9. Push and PR, PR review loop, merge

Read `pr-and-merge.md` at Step 8. A resume that starts after Step 8 reads it at once, for the draft
check of Step 8.
