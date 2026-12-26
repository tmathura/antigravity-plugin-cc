---
name: workflow-pr
description: Push a antigravity-plugin-cc ticket branch and open its PR against main with the Problem / Change / Testing body, or, if the PR is already open, push and rewrite its body to the current state.
argument-hint: "[draft]"
---

# workflow: pr

First read the repo's `.claude/skills/workflow-common/REFERENCE.md`, as its "Reading these files"
says. Follow its "Commit and push rules".

A case not covered here: stop and ask.

## Checks

Stop and report if one of these fails:

1. `git remote get-url origin` is the remote in REFERENCE.md.
2. `git branch --show-current` is not `main` and matches `<type>/<n>-<slug>`, or is an export branch,
   `export/<n>-history`. Take `<n>` from it. For an export branch, "An export branch" (below) wins over the
   other sections.
3. `gh auth status` shows a login, and `gh api repos/tmathura/antigravity-plugin-cc --jq .permissions.push`
   prints `true`.
4. No change of this ticket is left out of the commits. This skill commits nothing but the spec review
   page ("Push"). Read `git status --porcelain --untracked-files=all`:
   - The `review.md` that the skill built in the ticket's own planning folder: ask **Put it back as
     HEAD has it (Recommended)** (point 2 of "A failed page build" in `RECOVERY.md`) / **Stop**.
   - Any other tracked change, or an untracked file that this ticket made, that is in the planning
     folder, or that you cannot place: stop, and name each file. The caller commits it and runs a
     review round first.
   - Any other untracked file: go on, and name it in the report.
5. After `git fetch origin`, `git log origin/main..HEAD` shows at least one commit.
6. The PR of the branch is known. Leave out a PR from a fork (`isCrossRepository`). A command that
   fails stops the push; it never means "no PR".

   ```bash
   gh pr list --head "<branch>" --state open --json number,url,isDraft,isCrossRepository
   ```

   An open PR is the PR of the branch: use its number in later commands. When there is none, run the
   command again with `--state all` and the field `state` added. If that gives a closed or merged PR,
   report it and ask: **Open a new one** / **Stop**, with no recommended answer. Never edit or reopen
   a closed or merged PR.

## Push

First do "Spec review page" in REFERENCE.md: it builds, refreshes or removes the planning folder's page
where that is needed. If it fails, stop and do not push.

Then run `git push -u origin HEAD`. If the push is rejected, stop and report. Do not rebase or force.
When GitHub refuses it because of a secret, follow "Push protection" in
`.claude/skills/workflow-common/SENSITIVE-TEXT.md`.

## Body

1. Read `git log origin/main..HEAD` (subjects and bodies), `git diff origin/main...HEAD --stat`, the
   diff, and the issue (`gh issue view <n>`). Also read the present body of the open PR, or of the
   newest closed one when none is open: `gh pr view <number> --json body --jq .body`. If that fails,
   stop and report. A branch with no PR in check 6 has no such body.
2. Write the body to `<scratchpad>/pr-body-<n>.md` in the "PR body" shape from REFERENCE.md.
3. Check that **Review rounds** has the number of rounds and each rejected finding of the plan review, and
   each round and each rejected finding of both review loops. Check that **State** has each open
   `not applied:` line and none that a later record closed. Compare them with these four sources, and add
   what is missing:
   - the owner's comments on the issue with the rounds of the plan review, read with the command of "The
     record of a plan review round" in `REVIEW-LOOP.md`;
   - `node .claude/skills/workflow-common/collect-rejected.mjs <n>` ("Code review round" in
     `REVIEW-LOOP.md` explains its exit codes);
   - the round commits of the branch, `Address review round` and `Address PR review round`;
   - the body that point 1 read, if there is one.
4. For a new PR or a new title, write the title to `<scratchpad>/pr-title-<n>.txt`:
   `[#<n>] <Imperative description of the whole change>`.

## Create or update

Run the `--state open` command of check 6 again. If it fails, stop and report. Stop and report also when
the result changed: the open PR is gone, or there is an open PR now and there was none before.

Then do "The check of a text" in `.claude/skills/workflow-common/SENSITIVE-TEXT.md` on the body file, and
on the title file when the command below uses it.

**No open PR:**

```bash
gh pr create --base main --head "<branch>" \
  --title "$(cat '<scratchpad>/pr-title-<n>.txt')" \
  --body-file "<scratchpad>/pr-body-<n>.md"
```

Add `--draft` only when `$ARGUMENTS` says `draft` or the user asked for it. Online reviewers do not review
drafts, so tell the user the review loop starts when the PR is marked ready.

**PR already open:** `gh pr edit <number> --body-file "<scratchpad>/pr-body-<n>.md"`. Change the title
only if the scope changed: add `--title "$(cat '<scratchpad>/pr-title-<n>.txt')"`.

## An export branch

- Check 4: any change that is not committed stops the push.
- Check 6: a closed PR counts as none, with no question, and is never edited: open a new PR. A merged PR stops the
  push, because a ticket has one merged export PR at most.
- Push: leave out "Spec review page".
- Body: read only the present body of an open PR. Use the shape of "The export PR body" in `EXPORT.md`, and keep
  each round and each rejected finding of the PR review. Leave out point 3.
- The title is `[#<n>] Export the history of #<n>`, exactly.

## Output

Name the untracked files that check 4 let pass, and a closed or merged PR of the branch. When this push
holds a new or refreshed `review.md`, tell the owner to look at its diagrams, colours and alert boxes on
GitHub, in the light and the dark theme, because the build does not check them.

End the reply with two lines, the PR URL and then the PR number:

```
https://github.com/tmathura/antigravity-plugin-cc/pull/<number>
<number>
```
