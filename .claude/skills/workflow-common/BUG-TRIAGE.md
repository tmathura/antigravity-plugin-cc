# workflow: bug triage

### Bug triage

The repo's Spec Kit `bug` extension gives `/speckit-bug-assess`, `/speckit-bug-fix` and
`/speckit-bug-test`. Use them only when `$MAIN/.claude/skills/speckit-bug-assess/` exists, and run
fix and test only for a ticket that used bug triage.

- **Order:** assess in Step 1 (main checkout) or at the start of Step 4 (worktree, for a bug issue
  that already exists), then fix in Step 4, then test in Step 5. Notes go in
  `.specify/bugs/NNN-<slug>/` and are committed with the fix. They do not count toward the 3-file limit.
  Each local reviewer reviews `assessment.md` with the plan review call of its file and the assessment
  text ("The text of a spec or assessment review" in `REVIEW-LOOP.md`).
- **Slug:** `NNN-<slug>` when the issue exists; in Step 1, before the issue exists, `<slug>` alone
  (`workflow-ticket` adds the number and the `Bug notes:` line). Apart from that number, keep
  the slug for the whole ticket; do not rename it to the branch slug. Before a Step 1 assess, check
  that no untracked folder in `$MAIN/.specify/bugs/` has it. Pass it as `slug=<slug>`. The `Slug:`
  line in the assess output must equal it; if not, stop.
- **Input:** pull `main` before assess in the main checkout. For an issue, pass the text from
  `gh issue view <n>`, not the URL. Before each commit of the bug folder, after the staging,
  check the text that the commit will hold for a token, password or signed URL (constitution
  Principle IV). Use
  `git diff --staged --text -- .specify/bugs/ ':(exclude,glob).specify/bugs/*/review.md'` and ignore
  the removed lines. The review page is no bug note: its build checks its text. Leave the `:(exclude...)`
  part out when the first line of the staged `review.md` is not the marker of `spec-review-page`,
  because then somebody wrote it by hand. For a find, first run
  `git diff --name-only -- <file>`. If it prints the file, the file has a change that is not staged:
  stop and report, and stage nothing. Otherwise remove the text from the file, stage the file again,
  and check again.
- **Results:**
  - assess verdict `invalid`, or no `assessment.md` written: stop and ask;
  - assess verdict `likely valid, needs reproduction` with open `[NEEDS CLARIFICATION]` items: stop
    and ask before the fix;
  - fix status `partial` or `not-applied`, or `fix.md` recommends a new assessment: stop and ask, and
    do not run test;
  - the new test passes before the fix, or fails for another cause ("Failing test first"): correct the
    new test once. When it still does not fail for the cause, the assessment can be wrong: stop and ask;
  - test result `failed`, or `partial` with any failed check: a Step 5 failure;
  - test result `partial` only because a check was skipped or not run: say why in the PR body.
- **Constitution Check:** write it by hand as its own section at the end of `assessment.md`, before
  the first fix (also for an `invalid` port). Its last line is `Mode: bug triage` or `Mode: spec flow`.
  It is the spec flow when the fix changes a contract ("A requirement or a contract" in
  `REFERENCE.md`), or when the owner must choose between approaches. Otherwise it is bug triage, also
  for a fix that only brings the code back to a requirement or a contract. When the review of the
  assessment changes the fix, write this line again. Read it just before the first fix.
- **Mode: spec flow:** ask **Plan it in the spec flow (Recommended)** / **Stop**. After the first
  answer, plan the ticket again in the spec flow. The `bug` label and the branch stay. When the folder
  line of the issue says `Spec:` already, the owner gave this answer before: do not ask again, and do
  only what is left.
  - First change the folder line of the issue to `Spec:`, and take the old plan review line out of its
    `## Plan comparison`, because the new plan gets its own review.
  - When `/speckit-plan` has written `research.md`, put the cause and its evidence there by hand. Only
    then remove the bug folder.
  - When this need shows only after the fix has started, first change the last line of `assessment.md`
    to `Mode: spec flow`, and write one line above it: that the fix had started, why the need shows, and
    the finding if there is one. So a resume stops here too and asks the same question. Then ask
    instead: **New ticket in the spec flow, and close this one (Recommended)** / **Stop**. After either
    answer, make an open PR of this ticket a draft and say why in its body, so that it is not merged.
    (Under `workflow-auto`, "Not done" makes the draft.) After the first answer, do Step 1 of
    `workflow-manual` for the new ticket, with the cause, its evidence and a link to this issue. Then
    close this issue with a link to the new one. The new ticket gets its own branch. This branch and its
    fix stay as they are, only to read.
  - For a finding whose fix changes a contract, that question takes the place of **Apply it** /
    **Reject it**, and has a third answer: **Reject the finding**. Then the line becomes
    `Mode: bug triage` again, and the line above it goes out. A PR that this rule made a draft before
    is marked ready, and the reason goes out of its body.
- **Failing test first:** the prompt of each fix of a logic bug says: write the test, run it, see it
  fail for the cause in `assessment.md` (for a later fix: for the failure or the finding in the
  prompt), and only then change the code. A test that already fails for that cause is enough. A test
  that passes, or fails for another cause, stops the subagent before the code changes. `fix.md` gives
  the command and the failure under "Local Verification". Without that record, the fix does not count
  until the test was run without the fix and failed ("Tests" in `docs/conventions.md` says how). A bug
  that no test can catch, such as one in CI, needs no such test: `fix.md` and the PR say so.
- **Upstream port:**
  - Input to assess is plain text, no URL: the upstream commit SHA, the pasted upstream diff, and
    the upstream-to-local file map from `UPSTREAM.md`. The proposed fix must be the upstream change.
    Its new or ported test follows "Failing test first".
  - Verdict `invalid` (the bug does not apply): do not run fix or test. Step 7 reviews
    `assessment.md` only. The PR holds `assessment.md` and the `UPSTREAM.md` row set to `skipped`
    with the reason, and no `review.md` ("Spec review page" in `REFERENCE.md`). Not a release.
  - Otherwise the PR sets the row to `ported`. Differences from upstream go, with their reason, in
    the README section "Differences from the Codex plugin". The PR lists the upstream files and
    commit, and says they were read line by line.
- **A later fix:** when `fix.md` exists, each fix of code (a failure in Step 5, a finding of a review
  round, also in the PR review loop) goes in this order:
  1. Delete `test.md`.
  2. Fix the code in a subagent, with the failure or the finding, `fix.md` and "Failing test first" in
     its prompt.
  3. Add a dated entry under "Deviations from Assessment" in `fix.md`, with the command and the
     failure of the test before this fix, or why this fix needs no such test (no logic bug, or no test
     can catch it). Set its status, and its recommendation for a new assessment, to what holds now.
  4. Run `/speckit-bug-test` again, once, as part of the Step 5 that follows the fix.

  Also delete an old `test.md` before a new run of the test for another reason, such as a merge of
  `main`. So a `test.md` always describes the present fix, and a `fix.md` with the status `applied` and
  no `test.md` means that the test is due.
- **Edits:** review-loop changes to `assessment.md` are made by hand, before the first fix. Never run
  assess again over an existing `assessment.md`, and never run fix again when `fix.md` exists (also on
  resume): follow "A later fix".
