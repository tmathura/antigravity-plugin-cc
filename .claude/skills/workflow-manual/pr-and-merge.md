# workflow: manual, Steps 8, 8b and 9

Moved out of `SKILL.md` in this folder, which holds "Input" and Steps 0 to 7. "Reading these files"
in `REFERENCE.md` says when to read this file.

## Step 8. Push and PR

Invoke `workflow-pr`. Before it pushes, it builds, refreshes or removes the planning folder's spec
review page, where that applies ("Spec review page" in REFERENCE.md). The PR body gets a short **Review rounds** section from the Step 7 commit
bodies, and the **Plan comparison** from the issue.

A draft PR needs a check, because online reviewers skip drafts and Step 9 needs a PR that is not a
draft. Read `isDraft` with `gh pr view <n> --json isDraft`, and the comments from all pages with
`gh api --paginate repos/tmathura/antigravity-plugin-cc/issues/<n>/comments --jq '.[] | {login: .user.login, created_at, body}'`
(`gh pr view` gives only the first 100).

- Look only at the comments `workflow-auto: made draft` and `workflow-auto: resumed` that the
  owner's login posted (`gh api user --jq .login`); anyone else can type them. If the PR is
  a draft and the later of these is `made draft`, then `workflow-auto` made the draft. After the
  push, comment `workflow-auto: resumed`, then run `gh pr ready <n>`.
- Leave any other draft as it is: the owner made it. Stop before Step 8b, because online reviewers
  skip drafts and the poll would only time out. Report that the PR is an owner's draft; the owner
  marks it ready by hand. (Under `workflow-auto`, the ticket is Not done.)
- A resume that starts after this step does this check at once.

## Step 8b. PR review loop

Read `PR-REVIEW-LOOP.md` before this step. Run the PR review loop (there) until it ends. Before each
round, read REFERENCE.md "Checking review findings" and `PR-REVIEW-LOOP.md` "PR review loop". The
first check of the findings, the fixes to code and the commands run as "Subagents" in REFERENCE.md
says. With bug triage, also read `BUG-TRIAGE.md` (a later fix updates `fix.md` and runs the test again).

## Step 9. Merge (always ask, unless `workflow-auto` answers)

The PR is ready when all of these are true:

- Both review loops ended by their own rules, and every finding is fixed or rejected with its
  reason. Each `not applied:` line in the plan review record or in a commit of the branch has a later
  fix or `rejected:` entry. Any reviewer marked unavailable is named as not available in the PR body.
- `gh pr checks <n>` shows every check passed, or there are no checks.
- When the branch or `origin/main` has a `plugins/` folder or `.claude-plugin/marketplace.json`,
  `gh pr checks <n>` lists `CI (ubuntu-latest)` and `CI (windows-latest)`, each
  passed on the head commit. A missing job is not ready. Only a PR with neither, on either side, may
  have no checks. Wait for running checks in the
  background with `gh pr checks <n> --watch --interval 30`.
- `gh pr view <n> --json state,isDraft,mergeable,mergeStateStatus,headRefOid` shows `OPEN`, not a
  draft, `MERGEABLE`, `CLEAN`, and a `headRefOid` equal to `git rev-parse HEAD`. Read it after the
  checks have ended: while a required check runs, the state is `BLOCKED`.
- The working tree is clean.

**Bring the branch up to date.** The ruleset on `main` ("Branch rules" in REFERENCE.md) merges a PR
only when its branch has the latest `main` and its CI passed on that code. When `mergeStateStatus`
is `BEHIND` (`main` has moved on), or `mergeable` is `CONFLICTING`, "Fix first" is:

1. `git status --porcelain` must be empty. If not, stop and ask.
2. `git fetch origin`. If it fails, stop and report.
3. `git merge --no-commit --no-ff origin/main`, so the merge stays staged for Step 5. If it
   stops on a conflict that needs a decision, run `git merge --abort`, then stop and ask. Resolve
   any other conflict and stage the result. If it says `Already up to date`, the branch has `main`
   already: read the state again. If it still shows `BEHIND` or `CONFLICTING`, stop and report.
   Otherwise skip point 4 and run the readiness checks again.
4. Step 5 on the staged merge. Stage each fix (`git add -u`, or `git add <path>` for a new file).
   Then commit with `git commit -F <file>`, with a message in the "Naming" format and the
   description `Merge origin/main` (as `workflow-commit` writes it). Git makes the merge commit even
   when the merge changes no file. Then do Steps 7, 8 and 8b on the new head: Step 7 reviews the
   merge commit with the rest of the branch. Run the readiness checks again.

Report the PR URL, the rounds of each loop, any rejected findings, and whether the PR is ready. Then
ask:

- **If it is ready:** **Merge now (Recommended)** / **I'll review it myself first** / **Stop**.
- **If it is not ready:** say what is missing. Ask **Fix first (Recommended)** (back to Step 4) /
  **Stop**. There is no "merge anyway": the constitution allows a merge only when tests and CI pass,
  the review loops have finished, and every finding is fixed or rejected with its reason.

After the user's own review, ask again: **Merge now (Recommended)** / **More changes** (back to
Step 4) / **Stop**. On **Stop**, leave the PR open and keep the worktree.

To merge:

1. Keep the `headRefOid` that the readiness check saw; the user approved that commit. Run the
   readiness checks above again. If `headRefOid` changed, or a check now fails, do not merge: report
   it, go back to the review loops for the new head (for `BEHIND`: "Bring the branch up to date"),
   and ask again.
2. Run `gh pr merge <n> --squash --delete-branch --match-head-commit <approved headRefOid>`. GitHub
   then refuses the merge if anything was pushed after the approval.
3. Whatever exit code point 2 gave, check that `gh pr view <n> --json state,mergeable,mergeStateStatus`
   shows `MERGED`. If it is `BEHIND` or `CONFLICTING`, bring the branch up to date and ask again.
   Otherwise, if it is not `MERGED`, stop and report.
4. `ExitWorktree` with `action: "keep"`.
5. Run the "Cleanup" commands in `workflow-branch`. `git branch -D` is safe only after the check
   in point 3. A squash merge makes the branch look unmerged to `git branch -d`.
6. Run `git -C "$MAIN" pull --ff-only origin main`.
7. If the PR raised the plugin version, it is a release (see "Is this ticket a release?" in
   REFERENCE.md). For a release, read `RELEASE.md` and `RELEASE-RECORD.md` before this step. Do the
   release run ("Release run" in `RELEASE.md`) on the merge commit, without asking. Only when its
   result allows publishing, show the `CHANGELOG.md` summary and the generated notes preview, and
   ask: **Publish (Recommended)** / **Not now**. On **Publish**, run the publish command from
   "Publishing" in `RELEASE.md`. Otherwise follow "Result" in "Release run".
8. Report the PR URL, the merge commit on `main`, the release URL if there is one, and the fix
   ticket for a failed release. When a `release-run-*.md` record exists in `$WT_ROOT`, read
   `RELEASE-RECORD.md`, and report each release run record that is not finished ("Record" there), with
   what it asks of the owner. Report the rounds
   of each loop, any rejected findings, and the issue that `Closes #<n>` closed. If the defect also
   exists in codex-plugin-cc and upstream has not fixed it ("Tickets", Upstream), say so. The owner
   reports it upstream, or finds the upstream issue that already reports it. Give the owner the
   command to run with that upstream issue number:
   `gh issue comment <issue number> -R tmathura/antigravity-plugin-cc --body 'Reported upstream: openai/codex-plugin-cc#<m>'` (the ticket's issue, not the PR).
