# workflow: manual, resume

## Resume

First check the issue against "Tickets" and fix it, as for a ticket id with no branch ("Input" in
`SKILL.md`). Keep the text of its scope lines and its folder line; only move them if needed, so that
the folder line is the last line and the scope lines are above it. A fix does not rename the branch or
the planning folder.

1. Take the branch that "Input" or "Resume" in `SKILL.md` found, and look for its worktree with
   `git -C "$MAIN" worktree list --porcelain`. An `export/<n>-history` branch or worktree is not the
   ticket's: leave it alone.
2. Enter its worktree ("Worktrees" in REFERENCE.md). If it has no worktree, invoke
   `workflow-branch` to add one, also for a branch that is only on `origin`. Invoke it too when the
   planning folder of the issue's folder line is still untracked in the main checkout: it moves the folder.
   Then, before any work, run `git fetch origin`. When `git ls-remote --heads origin "<branch>"` prints
   the branch, run `git rev-list --left-right --count HEAD...origin/<branch>`. It prints how many commits
   only the worktree has, and then how many only `origin` has. If one of these commands fails twice, stop
   and report it.
   - Only `origin` has some: `git merge --ff-only origin/<branch>`. If it fails, for example because of
     a local change, stop and ask.
   - Only the worktree has some: keep them.
   - Both have some: stop and ask.
3. Find where the run stopped from `git status`, `git log origin/main..HEAD`, the planning folder, the
   issue body and the PR lookup of check 6 in `workflow-pr`, with the fields `reviewDecision` and
   `headRefOid` added. Ask nothing here. Go on with an open PR. If the PR is merged by now, go back to
   "Input": what is left after the merge, also an export that did not run, is done from there.
   A closed PR counts as no PR: name it in the line of point 5. Having no PR is fine. A review loop whose
   record has an end line that counts is not opened again ("Resume" in
   `REVIEW-LOOP.md`).
4. If the worktree has no `.claude/skills/workflow-common/REFERENCE.md`, stop and ask.
5. Take the first row that fits in "Where the run goes on" (below). Say the row and the step in one
   line, for example "Resuming #12 at Step 7 (row 11): 2 commits, no PR yet." Then go on there. After
   the work of a row from 4 to 7, read the state (point 3) and the table again from the top. When no row
   fits, stop and ask, with the state that you found.

## Where the run goes on

When a spec ticket has its folder, first write `.specify/feature.json` from the `Spec:` line of the
issue ("Using it" in `docs/development.md`), because a new worktree has none. When the issue has no
such line, take the folder with the ticket's number, and add the line ("Planning mode" in
REFERENCE.md). A planning file
that still holds the placeholders of its template counts as not there.

**The bug test is due** when `fix.md` has the status `applied` and asks for no new assessment, and
`test.md` is not there. Before the next commit, push or merge, whatever the row: compare the code with
`fix.md`, write a missing dated entry ("A later fix" in `BUG-TRIAGE.md`), then run `/speckit-bug-test`,
unless Step 5 comes next and runs it. When nothing shows, for the newest fix, that its test failed first
or why it needs no such test, do "Failing test first" there.

"The work" is a commit with changes of the ticket other than its planning folder. The bug folder of a
ticket that moves to the spec flow counts as planning folder too, until it is removed. A file that is surely
not the ticket's is no change of the ticket. Steps 8, 8b and 9 are in `pr-and-merge.md`.

| Row | State | Go on at |
| --- | --- | --- |
| 1 | A changed, staged or new file that nobody can place, also during a merge. The files that `origin/main` changed (`git diff --name-only HEAD...MERGE_HEAD`) belong to the merge | Stop and ask |
| 2 | A merge of `origin/main` is not committed (`git status` says so) | "Bring the branch up to date" (Step 9), after the merge command of its point 3: resolve the conflicts that are left, then point 4 |
| 3 | The ticket has changes outside its planning folder, committed or not, and one of these holds: they touch the plugin and there is no planning folder; or `spec.md` is there without `plan.md` or `tasks.md` | Stop and ask |
| 4 | `spec.md` is there without `plan.md` or `tasks.md` | The next skill of the order in "Spec Kit" in REFERENCE.md. While the bug folder of the ticket is there too, `/speckit-plan` is not finished without `research.md`, and the cause and evidence move there before `/speckit-tasks` ("Mode: spec flow" in `BUG-TRIAGE.md`). Never `/speckit-specify` again: it writes over the spec |
| 5 | `tasks.md` is there, and the issue has no `Analyze: clean` line | "The analyze passes" in REFERENCE.md. An `Analyze:` line that is not clean says there how to go on |
| 6 | `assessment.md` has no Constitution Check, or says `Mode: spec flow`, or has no `Mode:` line and there is no `fix.md` | First the stops of "Results" in `BUG-TRIAGE.md` for its verdict, then "Constitution Check" or "Mode: spec flow" there. Never `/speckit-bug-assess` again |
| 7 | No commit has the work, and the issue has no `## Plan comparison`, or its plan review has no end line, or the ticket touches the plugin and has no planning folder | The part of the planning that is missing ("Input" in `SKILL.md`, a ticket id with no branch). Keep the planning files that are there. A plan review that has not ended goes on with the next round from its comments ("The record of a plan review round" in `REVIEW-LOOP.md`) |
| 8 | Only the `review.md` of the planning folder is not committed | Step 8: check 4 of `workflow-pr` handles the page |
| 9 | Changes of the ticket are not committed | In bug triage with a `fix.md`, first the stops of "Results" in `BUG-TRIAGE.md` for its status, and never `/speckit-bug-fix` again. When `test.md` is not there, the bug test is due (above). Then, when the code review loop has ended and the PR is open and is no draft of the owner: the PR review loop from its step 2 (`PR-REVIEW-LOOP.md`), with the head of the PR as the head SHA, because a reviewer can still be at work. The changes in the worktree count as changes of that round, and each finding is checked against them. For a draft that the run made, begin at its step 3, and mark it ready only after the push of its step 7, as Step 8 says. Otherwise: Step 4, compare the changes with the plan and finish them, then Step 5 |
| 10 | No commit has the work, or a part of it is missing: an open task in `tasks.md`, or in bug triage no `fix.md` or no `test.md`. An upstream port with verdict `invalid` needs no `fix.md` and no `test.md` | Step 4, or Step 5 when only `test.md` is missing: first the stops of "Results" in `BUG-TRIAGE.md` for the status of `fix.md`, then the bug test is due (above) |
| 11 | The code review loop has not ended ("Resume" in `REVIEW-LOOP.md`) | Step 7 |
| 12 | There is no open PR, or it is a draft, or `origin` does not have all commits | Step 8, whose draft check stops at a draft of the owner. The commits of a loop that has ended get no new review |
| 13 | The head of the open PR is `HEAD` | First finish what an earlier round left: a PR body that does not describe the branch, and threads with no reply whose finding has its outcome in the record of a round. Any other open thread is work of Step 8b. Then Step 8b, or Step 9 when the PR review loop has ended for this head |

When a row needs the merged plan of a plan-mode ticket and it is not at hand, write it again from the
issue, its comparison and the comments of its plan review. When a decision changes by that, the plan gets
a new review ("Resume" in `REVIEW-LOOP.md`).
