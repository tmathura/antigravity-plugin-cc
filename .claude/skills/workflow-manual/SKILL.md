---
name: workflow-manual
description: Run the antigravity-plugin-cc ticket workflow end to end (blind plans and plan, GitHub issue, worktree branch, implement, test, commit, one review round of code-review and the local reviewers, PR, PR review loop, merge). Asks only for the planning mode, to approve the plan and issue, before merging the PR into main, and before publishing a version's GitHub release; everything in between runs without asking unless something needs a decision. Use to start new work or resume a ticket in antigravity-plugin-cc.
argument-hint: "[issue number to resume or start from | new]"
---

# workflow: manual

First read the repo's `.claude/skills/workflow-common/REFERENCE.md`, as its "Reading these files" says.
Three parts of this skill are in files next to this one: `resume.md`, `plan.md` and `pr-and-merge.md`.
Read each one where a step below says so.

A case not covered here: stop and ask.

## When to ask the user

Always ask:

1. Which planning mode to use (Step 1, or the start of Step 4 for an existing issue).
2. To approve the plan, and to create the issue as drafted (Step 1).
3. Whether to merge the PR into `main` (Step 9). Never merge without this answer.
4. Whether to publish the GitHub release, when the PR raised the plugin version (Step 9).

Also stop and ask:

- when a step or a rule that it points to says so;
- when a step skill fails;
- when untracked files appear that this ticket did not create;
- **An open requirement:** a question of `/speckit-clarify`, a requirement that the issue leaves
  open, or an issue that says too little to plan. Never answer it with a guess.
- **Drift:** the work needs less scope, more scope, or another approach than the issue or the approved
  plan names, or an acceptance criterion turns out to be wrong. A small choice inside the agreed plan
  is no drift. A refactor that the change needs (Step 4) is no drift either.
- **A finding changes the scope:** its fix needs a new dependency, changes a requirement or a contract
  ("A requirement or a contract" in "Checking review findings" in REFERENCE.md), needs a change of the
  constitution, or needs work outside the issue that the ticket cannot do without. When its fix does
  none of these, a finding that shows that the code breaks a requirement or a contract is a normal fix.
  A better technical choice inside the agreed plan is a normal fix too, also when the plan or the spec
  records the choice. So is a refactor that the change needs (Step 4): it is not work outside the issue.
  Other work outside the issue gets its own ticket.

**An answer that the owner gave already** counts by the rules of "Answers of the owner" (in "Each ticket"
of `workflow-auto`): do not ask that question again. Here the answer can also be in this chat, or in the
text of an issue that the owner opened, but not in its `## Plan comparison`, which the run writes. The
owner is the login that `gh repo view --json owner --jq .owner.login` prints. An approval to merge or to
publish holds only for the commit that it was given for, and never comes from the issue text. When that
commit is not known, ask again.

This skill takes no instructions as an argument. It follows the ones that are stored on the issue
("Instructions of the owner" in `workflow-auto`). Where that section says Not done, stop and ask.

Do everything else without asking: the branch, tests, review, commits, the local review loop, applying
the other confirmed findings, push, PR, the PR review loop, cleanup after the merge, and the export PR of the
ticket with its merge (`EXPORT.md`).

At each step, print one status line, for example "Step 7: round 1 found nothing; opening the PR."

Do not end the turn between steps. Do not write "continue?" in chat. End the turn only for one of the
questions above, for a background wait (say in one line what you are waiting for), or at the end of
the run. If the user says to stop at a step, ask at that step.

When `workflow-auto` runs this skill, its answers replace these questions, and the turn does not end to
ask. With `--ask-merge`, the merge and release questions are still asked. Step 9's readiness checks and
`--match-head-commit` still apply.

## Input

`$ARGUMENTS` is a ticket id (`12` or `#12`), or empty, or `new`.

- **A ticket id:** first read the state of the issue and of its PRs. Until then, change nothing and
  enter no worktree. The second command lists the PRs of this repo whose branch has the ticket's number:

  ```bash
  gh issue view <n> --json state,stateReason
  gh pr list --state all --limit 1000 --json number,state,baseRefName,headRefName,headRefOid,isCrossRepository,mergeCommit,mergedAt --jq '.[] | select((.isCrossRepository | not) and (.headRefName | test("^(feature|bugfix)/<n>-")))'
  ```

  Run a command that fails once more. If it fails again, stop and report it: a failure never means
  "none". Then take the first case that fits:
  - The issue is closed and no PR is merged: say so, name an open PR if there is one, and stop. Change
    nothing.
  - The issue and one PR are open: resume the branch of that PR (`headRefName`) with `resume.md`. With
    more than one open PR, stop and ask which one.
  - A PR is merged into `main`: do "After the merge" in `pr-and-merge.md`, for the one with the
    latest `mergedAt`, and name an open PR if there is one. But when the issue is open and its
    `stateReason` is `REOPENED`, it can ask for more work. Then ask: **A new ticket for the new work
    (Recommended)** / **Finish what is left after the merge** / **Stop**. New work never goes on under the
    merged ticket, because its plan, its planning folder and its PR are finished. For a new ticket, do
    Step 1 with the new request. When the new issue exists, do "After the merge" for this ticket, which
    closes its issue, and go on with the new issue at Step 2. For the second answer, do only "After the
    merge".
  - A PR is merged into another base: stop and report that the change is not on `main`.
  - Anything else: look for a branch, as "Resume" says. With a branch, resume it. Without one, go on
    with the next point.
- **A ticket id with no branch:**
  - Read the issue with `gh issue view <n>`, and assign it with
    `gh issue edit <n> -R tmathura/antigravity-plugin-cc --add-assignee @me`. Classify it with
    REFERENCE.md "Planning mode".
  - Check the issue against "Tickets" in `docs/development.md`. If it does not match, fix it with
    `gh issue edit`: the title, the sections (keep the author's text), and exactly one type label
    (remove any other type label). Fill a section only with what the issue, the code and the docs say.
    What is missing is an open requirement ("When to ask the user"). If the planning in Step 4 shows
    that the type label is wrong, fix it then.
  - Start at Step 2. At the start of Step 4, ask which planning mode to use, with the one the rule
    picks marked (Recommended): **Bug triage** / **Spec flow** if it touches the plugin, otherwise
    **Claude plan mode**. For an issue that touches the plugin, read `BUG-TRIAGE.md` and `plan.md`
    before you ask.
  - Plan once, in the worktree, with the issue text. With Spec Kit, the folder has the issue number
    from the start (`slug=NNN-<slug>` or `SPECIFY_FEATURE_DIRECTORY=.specify/specs/NNN-<name>`), and you
    add its `Bug notes:` or `Spec:` line to the issue (REFERENCE.md "Planning mode"). Run the blind
    plan (read `REVIEW-LOOP.md` first), write the Constitution Check, in the spec flow do "The analyze
    passes" (REFERENCE.md), and run the local review loop on the merged plan, with its own text for a
    spec or an assessment, as in Step 1, before the code.
- **Empty or `new`:** start at Step 1. If no task was described, ask: **Describe and plan
  (Recommended)** / **Give an issue number** / **Abort**.

## Resume

Look for a branch of the ticket, here and on `origin`. The rule of "Input" for a command that fails
holds here too:

```bash
git -C "$MAIN" branch --list "feature/<n>-*" "bugfix/<n>-*"
git -C "$MAIN" ls-remote --heads origin "feature/<n>-*" "bugfix/<n>-*"
```

The same name here and on `origin` is one branch. When there are two or more different names, stop and
ask. When there is one, read `resume.md`. It finds where the run stopped, and its table says from which
step to go on, also when a part of the planning is missing.

## Step 0. Track the steps

Track the steps of this run with the session's todo tool, or print a checklist if it has none.

## Step 1. Plan and ticket

Ask which planning mode to use. Mark the mode that REFERENCE.md "Planning mode" picks as
(Recommended), and give the reason in one line. For a change that touches the plugin, offer only the
two Spec Kit modes, and read `BUG-TRIAGE.md` and `plan.md` before you ask.

Pull `main` in the main checkout (`git -C "$MAIN" pull --ff-only origin main`; if it fails, stop
and report). Read `REVIEW-LOOP.md`. Then start the blind plan (REFERENCE.md "Blind plan") with the task
description, and plan in the chosen mode while it runs. Before you show the plan, write the comparison
and merge what you take into the plan (Spec Kit files by hand). Show the comparison with the plan for
approval.

- **Claude plan mode**: once the blind plan has started, `EnterPlanMode`, read the code, write the
  plan, then `ExitPlanMode` for approval.
- **Spec Kit spec flow** and **Spec Kit bug triage**: `plan.md` says how each one plans in Step 1.

In the spec flow, `/speckit-analyze` must be clean before the plan review starts, and again after the
fixes of each round ("The analyze passes" in REFERENCE.md).

Run the local review loop on the approved plan (`REVIEW-LOOP.md`; a spec and a bug assessment have
their own text there). Before each round, read REFERENCE.md "Checking review findings". A bug triage
plan goes in a prompt file, as a plan-mode plan does. Apply confirmed findings to the plan, but ask
first about one that changes the scope ("When to ask the user"). Correct Spec Kit files by hand. Record
each round ("The record of a plan review round" in `REVIEW-LOOP.md`). When the review ends, and before the
line on the plan review is added to the issue, compare the acceptance criteria and the scope of the
issue, or of the ticket draft, with the plan, and change them to match ("Scope change" in
`docs/development.md`).

Draft the ticket from the plan: its title, body and one type label, as "Tickets" in
`docs/development.md` says, with the `## Plan comparison` section, but without the line on the plan
review. Pass the type label to `workflow-ticket` apart from the body. With Spec Kit, also pass the
planning folder, as `plan.md` says.

Ask: **Create as drafted (Recommended)** / **Edit first** / **Stop**. Say what the reviewers changed in
the plan. On **Edit first**, put the edit in the plan and the draft. An edit that changes a requirement
or a decision starts a new plan review. Then ask this question again. On **Create as drafted**, invoke
`workflow-ticket` with the draft and keep the issue number. Then post the kept rounds of the plan review,
and add the line on the plan review with its end line.

## Step 2. Branch

Work out the type and slug ("Naming" in REFERENCE.md). When a closed PR of this ticket has that branch name,
add `-2` to the slug, or the next free number: the new PR must not take over the records of the closed one.
Print the branch name. Invoke
`workflow-branch` with the issue number, type and slug.

## Step 3. Read the repo context

Read the root `CLAUDE.md` in the worktree, the docs it links to, and `.specify/memory/constitution.md`.

## Step 4. Implement

- For an existing issue that has not been planned yet, plan it first ("Input", a ticket id with no
  branch), and add the comparison to the issue (REFERENCE.md "Blind plan"). When the issue has a
  `## Plan comparison` with an end line of its plan review, and a plugin ticket also its planning folder,
  the planning is done: do not ask for the mode, and do not plan again. When only the end
  line is missing, go on with the plan review from its comments ("The record of a plan review round" in
  `REVIEW-LOOP.md`). When a plugin ticket has no planning folder, plan first.
- Before you write code, say in a few lines which files you will change and why.
- The implementation runs in a subagent ("Subagents" in REFERENCE.md): the `tasks.md` work,
  `/speckit-bug-fix`, or the edits of a plan-mode plan. The decisions below stay in the main session.
- With Spec Kit feature planning, work through `tasks.md` and tick each task when it is done.
- With bug triage, read `BUG-TRIAGE.md` before this step. Run `/speckit-bug-fix slug=NNN-<slug>`
  with "Failing test first" (there) in its prompt, then handle its result ("Bug triage" there). When
  `fix.md` exists, do not run it again: a fix that is still needed follows "A later fix" there. For an
  upstream port with verdict `invalid`, skip fix and test, and update the `UPSTREAM.md` row instead.
- When the work drifts, ask first ("When to ask the user"). When the answer, or a later review round,
  changes a criterion or the scope, change the issue to match ("Scope change" in `docs/development.md`).
- When a decision, a count, the scope, the approach or the shape of a test departs from the spec, do
  the sweep of "Keeping the spec current" in `docs/development.md` before you commit. Before the sweep,
  read "A later change" under "The analyze passes" in REFERENCE.md. Spec files that change this way do
  not count toward the 3-file limit below.
- Make one change per ticket. Do not change things nobody asked for.
- From the planning on, look for existing code first, use it, and do not copy it. But code that mirrors
  upstream keeps the upstream modules, also when that means a copy (constitution, Principle II).
- A refactor that the change needs, and that keeps the behaviour of each existing caller, is part of the
  change when the planning text (the plan, the spec or the bug notes) names it, with the callers that
  change and the reason (constitution, "Development workflow"). When the need shows only in the work, add
  it to the planning text first; for a plan-mode plan, that is the `## Plan comparison` of the issue. The
  exception is a bug fix that has started: `fix.md` names it under "Deviations from Assessment", when that
  file is written or changed after the fix.
- If more than 3 hand-written files must change, stop and suggest separate tickets. Generated files
  and lockfiles do not count.
- When behaviour changes, update the docs in the same change.
- Decide whether the ticket is a release ("Is this ticket a release?" in REFERENCE.md). Say in one
  line which it is, and for a release the level and why. A release ticket bumps the version and adds
  its `CHANGELOG.md` entry in this PR; read "Publishing" in `RELEASE.md` before that entry.

## Step 5. Test

Run the commands from "Commands" in REFERENCE.md, and `/speckit-bug-test` below, in a subagent
("Subagents" there). It returns a failure and fixes nothing.

With bug triage, read `BUG-TRIAGE.md` before this step. Then run `/speckit-bug-test slug=NNN-<slug>`
and handle its result ("Bug triage" there).

If something fails, decide which kind of failure it is **before you touch a test**:

- **The code is wrong:** fix it, go back to Step 4, and test again. Ask after 3 failed attempts. With
  bug triage, the fix follows "A later fix" in `BUG-TRIAGE.md`.
- **The test is wrong:** stop and ask before you change it.
- **The environment is wrong** (tools, PATH, network, auth): stop and ask.

Never hide a timing problem with a sleep or a retry in a test.

## Step 6. Commit

Invoke `workflow-commit` with a one-line description of the diff and the list of files this ticket
changed. With bug triage, read `BUG-TRIAGE.md` before this step (its "Input" rule checks the folder
before each commit), and add to that list the Markdown files of the bug folder but `review.md`. The
path of the folder is in the issue's `Bug notes:` line.
List a planning folder's files by name, not the folder; `review.md` gets its own commit before the
push (Step 8). A commit that has spec files has the `Analyze:` line in its body ("The analyze passes" in
REFERENCE.md).

## Step 7. Review round

Run the code review round with the plan in the focus text. Before each round, read REFERENCE.md
"Checking review findings" and `REVIEW-LOOP.md` "Code review round". With bug triage, also read
`BUG-TRIAGE.md` before this step. A resume at this step starts a new round on the current head,
unless the loop has ended (`resume.md`, point 3). Note `git rev-parse HEAD` before the reviewers of
a round start.

1. The docs check: check the diff against `CLAUDE.md` and the docs it links to. With Spec
   Kit feature planning, also check it against the whole spec folder, not only the files of the diff.
   In the changed text of the folder, report a fact that another file of the folder states too, and a
   step to operate the plugin. The dated record is allowed, and so is a copy that a `/speckit-*` skill
   needs ("Implementation-to-Spec Consistency" in the constitution). Report each copy that has an old
   value, also when a skill needs that copy. Name the file where each one belongs. With bug triage, check it
   against `assessment.md` and the "Deviations from Assessment" in `fix.md` (only `assessment.md` for
   an `invalid` port). In every planning mode, also check it against the acceptance criteria of the issue.
   The skip sentence in `REVIEW-LOOP.md` holds here and for `code-review`.
2. Report the checks that ran and the findings, with `path:lines` and their source, or "No
   deviations found".
3. Check the findings of all of them together. The first check of the findings and each fix to code run
   in a subagent ("Subagents" in REFERENCE.md). Fix the confirmed ones by the rules of Step 4, and run
   Step 5 again. With bug triage, each fix to code follows "A later fix" in `BUG-TRIAGE.md`. Test the
   end conditions of `REVIEW-LOOP.md`. Then commit with `workflow-commit`, the description
   `Address review round <k>` and the record that `REVIEW-LOOP.md` "Code review round" describes as
   the body. Then run the next round, until the loop ends by its rules.

## Steps 8, 8b and 9. Push and PR, PR review loop, merge

Read `pr-and-merge.md` at Step 8. A resume that starts after Step 8 reads it at once, for the draft
check of Step 8.
