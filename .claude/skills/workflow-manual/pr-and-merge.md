# workflow: manual, Steps 8, 8b and 9

## Step 8. Push and PR

Before `workflow-pr`, a change that check 4 there stops on goes through Steps 5, 6 and 7. An untracked
file that is not the ticket's never stops a push, here or in Step 8b, also under `workflow-auto`:
`workflow-pr` names it.

Invoke `workflow-pr`. The PR body gets the **Review rounds**, the **State**, and the **Plan comparison** from
the issue.

A draft PR needs a check, because online reviewers skip drafts. Read `isDraft` with
`gh pr view <n> --json isDraft`, and the comments from all pages with
`gh api --paginate repos/tmathura/antigravity-plugin-cc/issues/<n>/comments --jq '.[] | {login: .user.login, created_at, body}'`.

- Look only at the comments `workflow-auto: made draft` and `workflow-auto: resumed` that the
  owner's login posted (`gh api user --jq .login`); anyone else can type them. If the PR is
  a draft and the later of these is `made draft`, then `workflow-auto` made the draft. After the
  push, comment `workflow-auto: resumed`, then run `gh pr ready <n>`.
- Leave any other draft as it is: the owner made it. Stop before Step 8b, and report that the PR is an
  owner's draft; the owner marks it ready by hand. (Under `workflow-auto`, the ticket is Not done.)
- A resume that starts after this step does this check at once.

## Step 8b. PR review loop

Read `PR-REVIEW-LOOP.md` before this step. Run the PR review loop (there) until it ends. Before each
round, read REFERENCE.md "Checking review findings" and `PR-REVIEW-LOOP.md` "PR review loop". With bug
triage, also read `BUG-TRIAGE.md` ("A later fix" there).

## Step 9. Merge (always ask, unless `workflow-auto` answers)

The PR is ready when all of these are true:

- Both review loops ended by their own rules, and every finding is fixed or rejected with its
  reason. Each `not applied:` line in a plan review comment of the owner ("The record of a plan review
  round" in `REVIEW-LOOP.md`), in a commit of the branch or under **State** in the PR body has a later
  fix or `rejected:` entry. Any reviewer marked unavailable is named as not available in the PR body.
- `gh pr checks <n>` shows every check passed, or there are no checks. The check `CodeRabbit` can show
  `skipping` when the PR body names CodeRabbit as not available for this head.
- When the branch or `origin/main` has a `plugins/` folder or `.claude-plugin/marketplace.json`,
  `gh pr checks <n>` lists the expected checks `CI (ubuntu-latest)`, `CI (windows-latest)` and
  `CodeQL`, each passed on the head commit. A missing one is not ready. Only a PR with neither, on
  either side, may have no checks.
- `gh pr view <n> --json state,isDraft,baseRefName,mergeable,mergeStateStatus,headRefOid` shows
  `OPEN`, not a draft, the base `main`, `MERGEABLE`, `CLEAN`, and a `headRefOid` equal to
  `git rev-parse HEAD`. Read it after the checks have ended: while a required check runs, the state
  is `BLOCKED`.
- The working tree is clean.
- In the spec flow, the issue has an `Analyze: clean` line ("The analyze passes" in REFERENCE.md), and
  the PR body has the same line in its **Plan comparison**. When only the PR body differs, correct it
  with `gh pr edit`, after "The check of a text" in `SENSITIVE-TEXT.md`.
- Read the issue again. Each of its acceptance criteria is met, with its proof under **Change** or
  **Testing** in the PR body, or has a `Not met:` line that "PR body" in REFERENCE.md allows.
  When only this text is missing in the PR body, correct it with `gh pr edit`, as in the point above.
- The planning files are finished. They are in the folder that the folder line of the issue names. Only a
  plan-mode ticket has no such folder. A file that must be there and is not makes the PR not ready.
  - Spec folder: each task in `tasks.md` is ticked. "Spec Kit" in REFERENCE.md says what to do with one
    that can be done only after the merge.
  - Bug folder: `fix.md` has the status `applied`, and `test.md` has the result `verified`. The result
    `partial` is enough only when a check was skipped or not run, no check failed, and the PR body says why
    ("Results" in `BUG-TRIAGE.md`). An upstream port with verdict `invalid` has neither file.
- No issue that the ticket depends on (`Depends on #n` in the issue body) is open.

**Wait for the checks.** Read `gh pr view <n> --json mergeable` before the wait, and again each
time that an expected check is not listed. When it is `CONFLICTING`, stop the timer and wait no
longer, because GitHub starts no CI for such a PR. The PR is not ready, and "Fix first" is "Bring the
branch up to date" below.

Otherwise run `exec gh pr checks <n> --watch --interval 30` in the background, with one
background `exec sleep 1800` timer ("Background calls" in `REVIEW-LOOP.md`). When the watch ends and an
expected check is not listed, wait with a background `exec sleep 30` and watch again, under the same
timer. Stop the timer when every expected check is listed and no check runs.

When the timer ends first, stop the call that still runs and read `gh pr checks <n>` once more. If a
check is still missing or still runs, the PR is not ready: name each such check, also `CodeQL`. Do not
start a CodeQL scan.

**A failed job that the PR did not cause.** This is a failed CI job with a cause outside the PR, such as
a lost runner, or a test that also fails now and then on `main`. Run only that job again, once for each
head, without asking. Do this only for the jobs of the workflow in "CI" ("Repo" in REFERENCE.md), never
for a CodeQL scan.

1. Start a new background `exec sleep 1800` timer. When the run of the job has not ended, wait for it
   with a background `exec gh run watch <run id>`. Then read the `attempt` from
   `gh run view <run id> --json attempt`. When it is higher than 1, this head had its rerun already,
   maybe in an earlier session: start no other one, and go to point 4.
2. Run `gh run rerun --job <job id>` (the `databaseId` from `gh run view <run id> --json jobs`). When
   both jobs failed for such a cause, run them again together: `gh run rerun <run id> --failed`.
3. Look again after each background `exec sleep 30` until `attempt` is higher. Then wait with a
   background `exec gh run watch <run id> --exit-status`.
4. Read the result of the job from `gh run view <run id> --json attempt,status,conclusion,jobs`. If the
   run has not ended yet, watch it again under the same timer.
5. If the job passed, `gh pr checks <n>` can still show the old failure. Look again after each background
   `exec sleep 30` until it shows the pass, then run the readiness checks again. If the job did not
   pass, also when it was cancelled, the failure is real, and the PR is not ready.

Stop the timer when this wait ends. When the rerun is refused, or the timer ends first, stop the call
that still runs. The PR is then not ready: name the job.

**Bring the branch up to date.** The ruleset on `main` ("Repo" in REFERENCE.md) merges a PR only when
its branch has the latest `main` and its CI passed on that code. When `mergeStateStatus` is `BEHIND`, or
`mergeable` is `CONFLICTING`, "Fix first" is:

1. `git status --porcelain` must be empty. If not, stop and ask.
2. `git fetch origin`. If it fails, stop and report.
3. `git merge --no-commit --no-ff origin/main`, so the merge stays staged for Step 5.
   - If it stops on a conflict, first read what `main` changed in each such file:
     `git log -p HEAD..origin/main -- <file>`. A conflict needs a decision when one side deleted the
     file, when logic or a published contract is in conflict, or when these commits do not explain the
     choice. Then run `git merge --abort`, stop and ask. Resolve any other conflict and stage the
     result.
   - If it says `Already up to date`, read the state again. If it still shows `BEHIND` or
     `CONFLICTING`, stop and report. Otherwise skip point 4 and run the readiness checks again.
4. Step 5 on the staged merge. With bug triage, this is a new run of the bug test too, so first delete
   an old `test.md` ("A later fix" in `BUG-TRIAGE.md`). Stage each fix (`git add -u`, or
   `git add <path>` for a new file).
   Write a message in the "Naming" format, with the description `Merge origin/main`, to a file (as
   `workflow-commit` writes it). Do "The check of a text" in `SENSITIVE-TEXT.md` on that file, and
   commit with `git commit -F <file>`. Git makes the merge commit even when the merge changes no file.
   Then do Steps 7, 8 and 8b on the new head: Step 7 reviews the merge commit with the rest of the
   branch. Run the readiness checks again.

Report the PR URL, the rounds of each loop, any rejected findings, and whether the PR is ready. Then
ask, and say that a merge answer also covers the export PR of the ticket (`EXPORT.md`):

- **If it is ready:** **Merge now (Recommended)** / **I'll review it myself first** / **Stop**.
- **If it is not ready:** say what is missing. There is no "merge anyway": the constitution allows a
  merge only when tests and CI pass, the review loops have finished, and every finding is fixed or
  rejected with its reason. Take the first case that fits:
  - The base is not `main`: do not merge, and do not change the base. Stop and report it.
  - Only a check is missing or still runs after the wait: ask **Wait once more (Recommended)** ("Wait
    for the checks", with a new timer) / **Stop**.
  - Only an issue that the ticket depends on is open: do not merge. Stop and name that issue.
  - Anything else: ask **Fix first (Recommended)** (back to Step 4) / **Stop**.

After the user's own review, ask again: **Merge now (Recommended)** / **More changes** (back to
Step 4) / **Stop**. On **Stop**, leave the PR open and keep the worktree.

**To merge:**

1. Keep the `headRefOid` that the readiness check saw; the user approved that commit. Run the
   readiness checks above again. If one of them does not hold, do not merge. When the base is `main` and
   `headRefOid` changed or a CI check failed, report it, go back to the review loops for the new head (for
   `BEHIND`: "Bring the branch up to date"), and ask again. In any other case, follow "If it is not ready"
   above.
2. Merge with the PR title and the PR body as the commit message. Read both from GitHub, because somebody
   can have edited them. Run each command in its own call:

   ```bash
   gh pr view <n> --json title --jq .title > "<scratchpad>/squash-title-<n>.txt" &&
   grep -q '[^[:space:]]' "<scratchpad>/squash-title-<n>.txt"
   ```

   ```bash
   gh pr view <n> --json body --jq .body > "<scratchpad>/squash-body-<n>.md" &&
   grep -q '[^[:space:]]' "<scratchpad>/squash-body-<n>.md"
   ```

   When one of them fails, which it also does for an empty text, run it once more. If it fails again, stop
   and report. Never merge without these files.

   Do "The check of a text" in `SENSITIVE-TEXT.md` on both files. Do all of it before you change anything:
   - A secret in this text is on GitHub already: stop, as `SENSITIVE-TEXT.md` says, also when one of the
     next points applies too.
   - In the read, also check that the body still has its sections, its rejected findings, the trailer, and
     the proof or the `Not met:` line of each criterion ("PR body" in REFERENCE.md). If not, do
     "Body" and "Create or update" in `workflow-pr`, and start this point again.
   - For any other find, such as a word that skips CI, correct the PR text with `gh pr edit`, and start this
     point again. The head did not change, so no new review round is needed.

   Then merge:

   ```bash
   grep -q '[^[:space:]]' "<scratchpad>/squash-title-<n>.txt" &&
   grep -q '[^[:space:]]' "<scratchpad>/squash-body-<n>.md" &&
   gh pr merge <n> --squash --delete-branch --match-head-commit <approved headRefOid> \
     --subject "$(cat '<scratchpad>/squash-title-<n>.txt') (#<n>)" \
     --body-file "<scratchpad>/squash-body-<n>.md"
   ```

   The shell does not run what `$(cat ...)` prints. GitHub refuses the merge if anything was pushed after
   the approval.
3. Whatever exit code point 2 gave, check that
   `gh pr view <n> --json state,baseRefName,mergeable,mergeStateStatus` shows `MERGED` and the base
   `main`. If it was merged into another base, stop and report: the change is not on `main`, and the
   cleanup does not run. If it is `BEHIND` or `CONFLICTING`, bring the branch up to date and ask again.
   Otherwise, if it is not `MERGED`, stop and report.

**After the merge.** A new merge and a resume of a merged ticket both do points 4 to 10. Skip what is
done already. A resume makes no branch and no worktree for the ticket.

4. `ExitWorktree` with `action: "keep"`.
5. Run the "Cleanup" commands in `workflow-branch`. `git branch -D` is safe only after the check
   in point 3. On a resume, do each part on its own, because the earlier run can have stopped between
   them. Remove the worktree only when its `git status --porcelain` is empty and its head is the
   `headRefOid` of the merged PR. Delete the local branch only when its head is that commit and its
   worktree is gone. If not, keep it, name it in the report, and go on, because there can be work that
   was not merged.
6. Run `git -C "$MAIN" pull --ff-only origin main`. Then check that the ticket's issue is closed, and why:
   `gh issue view <issue number> --json state,stateReason`. If it is open, run
   `gh issue close <issue number> --comment 'Done in PR #<n>, which is merged.'`. If the check or the
   close fails twice, go on, and say in the report that the issue can still be open.
7. If the merge commit raised the plugin version, it is a release: compare the `version` in
   `git -C "$MAIN" show <merge commit>:package.json` with the one in `<merge commit>^:package.json`.
   Only for a release: read `RELEASE.md` and `RELEASE-RECORD.md` before this step. When a
   `release-run-*.md` record in `$WT_ROOT` names this PR, is not finished and has the result
   `ready`, go on with "Record" in `RELEASE-RECORD.md`, and then with point 8. Otherwise do the release
   run ("Release run" in `RELEASE.md`) on the merge commit, without asking. "Record" and "Setup step 1"
   in `RELEASE-RECORD.md` say whether there is anything to run, so no version runs twice.
   Only when its result allows publishing, show the `CHANGELOG.md` summary and the generated notes
   preview, and ask: **Publish (Recommended)** / **Not now**. Keep the `publish answer` line of the
   record as "Record" in `RELEASE-RECORD.md` says. On **Publish**, publish as "Publishing" in
   `RELEASE.md` says, with its checks. Otherwise follow "Result" in "Release run". Whatever stops this
   point, also do points 8 to 10, before the run stops.
8. Tick the acceptance boxes ("Acceptance boxes" under "Tickets" in `docs/development.md`), also on a
   resume that finds the issue closed. When a step below fails twice, stop the ticking, say so in the report,
   and go on.
   - Run `gh issue view <issue number> --json state,stateReason` again, because a later publish comes here
     without point 6. When the issue is closed as `NOT_PLANNED` or `DUPLICATE`, leave it alone.
   - Read the body of the merged PR, and save the issue body. An empty body is a failure:

     ```bash
     gh issue view <issue number> --json body --jq .body > "<scratchpad>/issue-body-<issue number>-old.md" &&
     grep -q '[^[:space:]]' "<scratchpad>/issue-body-<issue number>-old.md" &&
     cp "<scratchpad>/issue-body-<issue number>-old.md" "<scratchpad>/issue-body-<issue number>-new.md"
     ```

   - In the new file, change `- [ ]` to `- [x]` with the file tool. Do it only in the lines under
     `## Acceptance criteria`, up to the next `##` heading, and only for a criterion that the PR body
     shows as met, or that has a `Not met:` line there and was met after the merge, such as by the release
     run.
   - Compare the two files with `diff`. When they are the same, write nothing. When any other line differs,
     that is a failure. Otherwise write the new body, but only when the live one is still the saved one:

     ```bash
     gh issue view <issue number> --json body --jq .body > "<scratchpad>/issue-body-<issue number>-live.md" &&
     cmp "<scratchpad>/issue-body-<issue number>-old.md" "<scratchpad>/issue-body-<issue number>-live.md" &&
     gh issue edit <issue number> --body-file "<scratchpad>/issue-body-<issue number>-new.md"
     ```

     When `cmp` finds a difference, somebody edited the issue: start again with the save. After the write,
     read the body again. Only an empty line at its end can differ from the new file.
   - The issue has at most one comment on open criteria. Its first line is `Acceptance criteria left open:`.
     Below it is one line for each open criterion with its reason (the one of its `Not met:` line, or what the
     PR does not show), or `none`. Look for one by the owner's login on all pages (the command of Step 8, with
     the issue number and `id` added). When the read fails, write nothing.
     - It is there: when its text is not right any more, correct it with
       `gh api -X PATCH repos/tmathura/antigravity-plugin-cc/issues/comments/<id> -F body=@<file>`.
     - It is not there, and a criterion stays open: post it with
       `gh issue comment <issue number> --body-file <file>`.

     Write the text to a file first, and read it as `SENSITIVE-TEXT.md` says.
9. Make the export PR of the ticket, as `EXPORT.md` says, also when the release run failed or the release
   waits. If it fails, the ticket is still done. When a criterion could be met only by the export, do point 8
   again after it. The next export copies that tick.
10. Report the PR URL, the merge commit on `main`, the rounds of each loop, any rejected findings, the
   issue that `Closes #<n>` closed, the release URL if there is one, and the fix ticket for a failed
   release. Report the export PR with its merge commit, or why there is none, a red CI run on `main` for it,
   and each new sensitive find by its kind and place. When a `release-run-*.md` record exists in
   `$WT_ROOT`, read `RELEASE-RECORD.md`, and report each release run record that
   is not finished ("Record" there), with what it asks of the owner. If the
   defect also exists in codex-plugin-cc and upstream has not fixed it ("Tickets", Upstream), say so.
   The owner reports it upstream, or finds the upstream issue. Give the owner the command to run with
   that upstream issue number:
   `gh issue comment <issue number> -R tmathura/antigravity-plugin-cc --body 'Reported upstream: openai/codex-plugin-cc#<m>'` (the ticket's issue, not the PR).
