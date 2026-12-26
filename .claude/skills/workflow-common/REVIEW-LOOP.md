# workflow: local review loop

## Local review loop

The local reviewers are the rows of the first table in "Reviewers" in `REFERENCE.md`. Read the file of
each one in `reviewers/` before its first call. A reviewer that is not installed or not ready is left
out, and the user is told the fix that its file gives.

- Each round, run each ready local reviewer at the same time: foreground Bash calls in one message, each
  with the longest Bash timeout (600000 ms). Give all of them the same scope and focus text. (The code
  review round runs them in the background, below.) A call that hits that limit is recovered as the
  reviewer's file says; the review is not started again.
- If only some local reviewers are ready, run the loop with those. If none is, skip the loop.
- Branch scope reads commits only. Commit first.
- A plan-mode plan is outside the repo. Write the plan and the request into the prompt file.
- The review of a Spec Kit spec and the review of a bug assessment have their own text ("The text of a
  spec or assessment review", below). Each other focus text names the agreed plan and gives the owner's
  instructions, when there are any ("Instructions of the owner" in `workflow-auto`). It asks the
  reviewer to check that the work does what the plan says and nothing more, and to look for failure
  paths that have no test.
- **The skip sentence.** Each focus text, each prompt file of a review, the `code-review` instruction
  and the docs check has this sentence, in every round:
  `Skip each review.md whose first line is an HTML comment that starts with "spec-review-page: generated
  by": a script built it from the other Markdown files in its folder. Report no finding on it. Review any
  other review.md like the rest of the files.`
- Never put a session transcript or a memory file into the prompt of a reviewer.
- After the reviewers ran, check the findings of all of them ("Checking review findings" in
  `REFERENCE.md`). Tag each finding with its reviewer's record name. When more than one finds the same
  thing, check it once.

The loop ends when one of these is true. Test them in this order:

1. The round has findings, and each one was rejected in an earlier round and is rejected again.
2. Every reviewer that ran says `approve`, and no finding of the round is confirmed or unclear.
3. No finding of the round changes a requirement or a contract ("No requirement or contract
   change", below). Test this after the round's fixes and checks, and before its record.

None of them is true after a round with a `verdict unknown` ("The record", below). Only the owner can
stop the loop then.

While none of them is true, keep going without asking. Ask only the questions of "No requirement or
contract change", or for an unclear finding or one that changes the scope ("Checking review findings"
in `REFERENCE.md`), or when 10 rounds have run: **One more round (Recommended)** / **Reject the open
findings, each with its reason** / **Stop**. No finding is open at the merge: the constitution allows a
merge only when each one is fixed or rejected with a reason.

### The text of a spec or assessment review

Copy the text word for word, with the path of the planning folder for `<folder>`. Name each Markdown
file that the folder and its subfolders have now, but not the review page `<folder>/review.md`. When
there are owner's instructions, add them, marked as the owner's. The spec text is the focus text of the
working-tree call. The assessment text goes in the
prompt file, above `assessment.md` and the issue text (the task description, while there is no issue). In
`workflow-manual` Step 7 of an `invalid` port, it is the focus text of the branch call, without its last
line. Write a focus text to a scratchpad file, and give the call `"$(cat '<file>')"` in place of
`'<focus text>'`: the shell does not run what `cat` prints.

**Spec text:**

```text
Review the spec in <folder>. Open each of these files directly, by its path, and read it to its last
line, in parts when a read is cut: <folder>/spec.md, <folder>/plan.md, <folder>/tasks.md, <each other
Markdown file>. The review context leaves out the text of an untracked file that is larger than 24 KB.
The rules are in .specify/memory/constitution.md, in CLAUDE.md and in the docs that CLAUDE.md links to.
Look for: a part of the request (the Input line and the clarifications of spec.md) that no requirement
covers, or a requirement that it does not ask for; a requirement with no task, or a task with no
requirement; files that contradict each other; an acceptance criterion that no test can prove; a failure
path with no requirement or no test; a change to a published contract (a command, a flag, an output shape
or a file format) that the spec does not name; scope that is accepted only because the code works that
way today. Report only defects that matter in practice. <the skip sentence>
```

**Assessment text:**

```text
Review the bug assessment in <folder>. Open <folder>/assessment.md and each file that it names
directly, by its path, also the docs, and read the assessment to its last line. Do not change any file.
Check that: the cause is shown in the code; the fix is the smallest one that removes the cause; the
listed tests would fail before the fix and cover its failure paths, or the assessment says why no test can
do that; the listed files are the ones that must change; the Constitution Check is honest. For an upstream
port, the fix is the upstream change, adapted to this repo. When the verdict is invalid, there is no fix
and no test to judge: check only that the reason for it is true (for an upstream port: that the bug cannot
happen in the code of this repo), and that the Constitution Check is honest. Report only defects that
matter in practice. <the skip sentence>
End with one line: Verdict: approve or Verdict: needs-attention.
```

### The record of a plan review round

Each round of a plan review is one comment on the issue, so that another session can go on with it.
Write it after the plan is changed and the end conditions are tested. A round that stopped in the middle
gets its comment too.

- **Form:** that of "The record" in "Code review round", with
  `Plan review round <k> (<date>): <verdict of each reviewer>` as its first line. The last round has the
  end line. There is no `reviewed head:` line, because a plan has no commit. The comment never starts
  with `decision:`.
- **Which comments count:** only those of the owner of the repo. Take the login from
  `gh repo view --json owner --jq .owner.login`. When `gh api user --jq .login` prints another one, stop and
  report before the first post. Read all pages:

  ```bash
  gh api --paginate repos/tmathura/antigravity-plugin-cc/issues/<n>/comments --jq '.[] | select(.user.login == "<owner login>" and (.body | test("^Plan review round [0-9]+ \\("))) | {html_url, created_at, body}'
  ```

  A read that fails twice does not mean that there are none: stop and report.
- **The number** `<k>` is the highest one so far plus one, also after a resume and when the ticket is
  planned again. A round that is kept in the file (below) counts too.
- **Each post:** write the text to a file, and do "The check of a text" in `SENSITIVE-TEXT.md` on it.
  Then read the comments, also before a second try, and post only a round that is not there:
  `gh issue comment <n> --body-file <file>`.
- **A post that fails twice:** keep the text in `<scratchpad>/plan-rounds.md`, and post it before the next
  one. When a round still has no comment at the end of the loop, or at a stop, stop and report. The file
  holds the rounds of one ticket only: start it new for each ticket.
- **Before the issue exists,** keep each round in that same file, and leave the line on the plan review
  ("The end line", below) out of the ticket draft. As soon as the issue exists, also when
  `workflow-ticket` stopped after it made the issue, post the rounds in their order, one comment for
  each. Then add the line.
- **Rejected findings:** in each round after round 1, each local reviewer gets the `rejected:` entries of
  all earlier rounds, with the text of "Rejected findings reach `code-review`". Put them at the end of
  the focus text or of the prompt file.
- **Resume:** when the plan review has not ended, go on with the next round. A plan that has to be
  written again from the issue first gets the `fixed:` entries of the rounds. A `not applied:` line
  with no later `fixed:` or `rejected:` entry is still open.

### No requirement or contract change

End condition 3 covers the plan review, the code review round, and step 5 of the PR review loop
(`PR-REVIEW-LOOP.md`). The online reviews of the PR and CI must still finish.

It is true when the round has no unclear finding, and no confirmed finding changes a requirement or a
contract ("A requirement or a contract" in "Checking review findings" in `REFERENCE.md`). For this end
condition only, a finding that shows that the code breaks a requirement or a contract counts as such a
change. A fix that only adds a test or corrects wording does not.

It is not true when:

- a reviewer that was ready when the round started gave no report in it;
- a finding that changes the scope, or one that needs a refactor (`workflow-manual` Step 4), was
  applied, because no reviewer has seen that change;
- a finding was left unapplied (a `not applied:` line, below);
- `HEAD` moved during the round: `git rev-parse HEAD` just before the record gives another commit than
  before the reviewers started.

When it is true, `workflow-manual` asks: **End the loop here (Recommended)** / **Run one more round**.
`workflow-auto` ends the loop and lists the round's findings under "To verify".

**An existing test.** A fix that changes a test that `origin/main` has is never applied by this rule.
`workflow-manual` asks before such a fix. Under `workflow-auto` the ticket is Not done.

**A finding that is not applied.** A confirmed or unclear finding that is skipped gets the line
`not applied: <reviewer>: <finding>: <reason>` in the round's record (in a plan review: the comment of
the round), with a blank line after it. It is still open. The owner decides whether it is fixed or
rejected, and a later record says which: in the next round that finds it again, or at the latest before
Step 9 of `workflow-manual` calls the PR ready.

**The end line.** The record of the last round ends with `loop ended: <reason>`, after a blank line. The
reason names the end condition: `only repeats of rejected findings`, `every reviewer approves` or
`no finding changed a requirement or a contract`. When the owner takes a finished
round as the last one, it is `the owner ended the loop`. A round that stopped in the middle never gets
an end line, so a resume goes on with the loop. In a commit, the trailer comes after the end line. The
record whose end line counts is:

- plan review: the line on the plan review, the last line of `## Plan comparison` in the issue:
  `Plan review: <n> rounds, <last verdict of each reviewer>, last round: <link of its comment>. loop ended: <reason>`.
  Add it when the loop has ended and every round has its comment. The end line in a comment alone never
  ends the loop. While there is no issue, the end line of the newest round in
  `<scratchpad>/plan-rounds.md` counts;
- code review round: the body of the round commit. Each round commit has the line
  `reviewed head: <sha>`, the head from before the reviewers started, with a blank line after it. The
  end line comes after it, and counts only when that head is the parent of the round commit;
- PR review loop step 5: the body of the commit of step 6. It speaks only of the PR round of that
  commit.

**Resume.** A resume, or a session that goes on after a summary, does not open a loop again when its
newest record has an end line that counts. It goes on with the first step that is not done. After a
code review round, that can be the push, which builds the spec review page first. A merge of
`origin/main` or a new change after the round commit starts a new code review loop. The commit of the
spec review page and the commits of the PR review loop do not. A change of a requirement or a decision
in the reviewed plan, before the code is written, starts a new plan review: take the old line on the
plan review out of the issue, or with no issue, the end line out of `plan-rounds.md`. The round numbers go on.

### Background calls

The blind plan and the code review round start the local reviewers as background Bash calls
(`run_in_background`). Read each call's output when it ends.

In each background Bash call that may be stopped with `TaskStop`, the last command is
`exec <command>`, and nothing else in the call starts a process that can still run then. Only these may
come with it: the `MAIN=` and `WT_ROOT=` lines before it, a `cd "<dir>" &&` in front of the `exec`, an
argument `"$(cat '<file>')"`, because that `cat` ends before the `exec`, and an input redirect from a
file, `< "<file>"`, at its end. The command starts with a program name or with `env`, never with
`VAR=value`. For example:

```bash
exec sleep 1800
exec node "<reviewer script>" task --prompt-file "<file>"
cd "<repo>" && exec env -u ANTIGRAVITY_COMPANION_PLUGIN_DATA CLAUDE_PLUGIN_DATA="<data folder>" node "<script>" < "<file>"
```

With `exec`, `TaskStop` ends the program itself, also on Windows. It does not end the processes that
the program started, such as a reviewer's own CLI, or the children of `claude -p`: the rules for a
possible leftover process still apply to them.

- Start a background `exec sleep 1800` with each call (a retry too). Stop the timer with `TaskStop`
  when its call ends.
- A call that ended with an error, or with no plan or no verdict, runs once more.
- A call that still runs when its timer ends is stopped with `TaskStop` and does not run again. Name it
  in the report as a possible leftover process.
- A reviewer whose call was stopped, or whose code review round call failed twice, is not ready for
  the rest of the ticket, and the rules for a reviewer that is not ready apply. (A blind-plan call
  that failed twice: see "Blind plan" in `REFERENCE.md`.)
- A failed call never counts as `approve`.

### Code review round

`workflow-manual` Step 7 reviews the committed branch with these reviews at once in each round:

- each ready local reviewer with the branch review call of its file, as a background call;
- while they run, `code-review` and the docs check that Step 7 describes, on a range of commits.
  Look only at the commits made on this branch itself (`--first-parent`). Find the newest one that is a
  merge commit or has the subject `[#<n>] Address review round <k>`. The command prints it as
  `<sha>|<parents>|<subject>`, or nothing when the branch has no such commit:

  ```bash
  git log --first-parent --format='%H|%p|%s' origin/main..HEAD | grep -m1 -E '^[0-9a-f]+\|([0-9a-f]+( [0-9a-f]+)+\||[0-9a-f]+\|\[#<n>\] Address review round [0-9])' || true
  ```

  Then:
  - an `Address review round` commit: review only the commits since the last round, `<sha>^..HEAD`
    (`<sha>^` is the head that the round reviewed). Review the whole branch when the `reviewed head:`
    line of that commit names another commit than `<sha>^`, or when its record has a `not applied:`
    line or a `verdict unknown`;
  - a merge commit, or nothing (the first round): review the whole branch, `origin/main...HEAD`.

The round waits for all of them. A `code-review` or docs-check finding is checked like any other
finding. For the end rule above, `code-review` with the docs check counts as one more reviewer. It
says `approve` when it ran, reported, and has no finding left that is not rejected. An empty list
of findings is a report. A `code-review` run that fails, or ends with no report, never counts as
`approve`. Handle it as a step skill that fails ("Questions to the user" in `REFERENCE.md`). When no
local reviewer is ready, skip only their part of the round. The PR names each of them as not available.

When the fixes of a round change the ticket's spec folder, do "The analyze passes" (`REFERENCE.md`)
right after them, before the tests and the end conditions. Their findings go in the record of the
round, and one that was left is a `rejected:` line. The `Analyze:` line goes in the commit body after
the findings, with a blank line before and after it.

`code-review` keeps no record between rounds, so the round keeps its own:

- **The record.** Every round makes an `[#<n>] Address review round <k>` commit. When the round changed
  nothing, pass `--allow-empty` to `workflow-commit`. The body has this form: the verdict of each
  reviewer in the first line, then one line for each finding, each with a blank line after it.

  ```text
  Code review round 2 (2026-12-25, head 1a2b3c4): <reviewer A> needs-attention, 3 findings; <reviewer B> approve, 0 findings; code-review needs-attention, 2 findings; docs check approve, 0 findings

  fixed: <reviewer A>, code-review: <finding>

  rejected: <reviewer A>: <finding>: rare case: <reason>

  repeat: <reviewer A>: <finding>: same reason as round 1

  not applied: code-review: <finding>: <reason>

  reviewed head: <sha>
  ```

  - The names are the record names in "Reviewers" in `REFERENCE.md`, `code-review`, `docs check` and
    `speckit-analyze`. A finding that more than one of them has names them all.
  - `code-review` and the docs check give no verdict word. Write `approve` when the rule above says so,
    and `needs-attention` when not.
  - A verdict that cannot be read is `verdict unknown`, never `approve`. So is a `code-review` or a docs
    check that failed, was stopped, or did not start before a stop. A reviewer that is not available gets
    its skip record in the first line.
  - A `rejected:` line has one of these classes before its reason: `wrong` (it is not true),
    `out of scope`, `by design`, `rare case`, `wording only` or `other`.
  - A stop in the middle of a round (**Stop the loop**, or Not done under `workflow-auto`) commits the
    record first, with `--allow-empty` when no finished fix goes with it. A fix that is not finished
    stays in the working tree. Each finding that is still open gets a `not applied:` line.
- **The round number** is the number of round commits on the branch plus one. A merge of
  `origin/main` does not reset it:

  ```bash
  git rev-list --count --first-parent --grep='^\[#<n>\] Address review round [0-9]' origin/main..HEAD
  ```

- **Rejected findings reach `code-review` (from round 2 on).** At the start of each round, collect them:

  ```bash
  node .claude/skills/workflow-common/collect-rejected.mjs <n>
  ```

  Exit 3 is no failure: the list is whole, and stderr names the commit and the line of each entry in
  another form. Go on, and report those lines. Any other exit code but 0 is a step skill that fails.

  Give `code-review` the range, the skip sentence and the owner's instructions, then this text and the whole list:
  `Earlier review rounds rejected these findings, with these reasons. Do not raise them again in
  other words; raise one only with new evidence:`. The docs check and step 6 of the PR review loop
  (`PR-REVIEW-LOOP.md`) use the same list. When that step 6 repeats within one round, the list also
  holds the findings that it rejected earlier in that round.
- **An empty range.** In a Step 7 round, when `git diff --quiet <range>` succeeds, skip `code-review`
  and the docs check in that round. They then count as `approve`, and the first line of the record says
  `code-review skipped, empty range; docs check skipped, empty range`.
