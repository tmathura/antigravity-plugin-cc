# reviewer: CodeRabbit

An online reviewer ("Reviewers" in `REFERENCE.md`). The shared rules are in `PR-REVIEW-LOOP.md`.
Its login is `coderabbitai`.

## Request a review

First read its check run on this head, as "Wait and try again" says. A CodeRabbit that is skipped for
this head gets no request.

Pushes start it, until it pauses itself ("Reviews paused" in its summary comment). If CodeRabbit is
paused, post `@coderabbitai review` as a PR comment first. If it is not paused, a new head needs no
command.

## Wait and try again

The shared poll of `PR-REVIEW-LOOP.md` step 2 waits for it, unless it is skipped for a rate limit.

- Before `@coderabbitai review`, do "Trigger again" in `PR-REVIEW-LOOP.md`.
- **Before the poll,** once for each head, read its check run on the head:

  ```bash
  gh api "repos/tmathura/antigravity-plugin-cc/commits/<head sha>/check-runs?check_name=CodeRabbit" --jq '.check_runs[] | select(.app.slug == "coderabbitai") | [.status, .completed_at, .output.title, (.output.summary // "" | split("\n")[0])] | @tsv'
  ```

  When it prints nothing, or a run that is not `completed`, wait 1 minute and read it once more. Each
  wait here is a background `exec sleep` (`exec sleep 60` for this one), as "Background calls" in
  `REVIEW-LOOP.md` says; a foreground one is blocked. When the command fails twice, go on as if
  CodeRabbit is not limited.
- **Limited** means that the title or the first line of the summary (the last two values) says "rate
  limit" or "limit reached". A limited CodeRabbit has not reviewed the head. A paused one is not limited.
- **Limited, and Copilot (GitHub) is available for this head:** skip CodeRabbit for this head. Do not
  wait for the limit, and do not post `@coderabbitai review`. Write its skip record (below) right away
  (`gh pr edit`, as in step 4 of the loop). Give `--no-coderabbit` to each poll for this head, also to
  the one after a first exit 4, next to `--requested-at`. A new head starts with CodeRabbit again.
- **Limited or skipped for a limit, and Copilot (GitHub) is not available for this head:** no online
  reviewer has read the head, so CodeRabbit is not skipped. Do this once for each head:
  1. Take its skip record out, and read its check run again.
  2. Only when it is limited now, wait until the time that its summary comment gives (1 hour when it
     gives none) is over. Count from `completed_at` of that run. With no time left, go on at once.
  3. Post `@coderabbitai review`, and poll with `--no-copilot`. When that poll times out, it is a
     timeout, also when the check run is still limited.

  A CodeRabbit that the user marked unavailable stays so, and its record stays. Then no poll runs.
- `--no-coderabbit` waits for the other online reviewers only. The poll refuses it next to
  `--no-copilot`, because it would wait for nobody.
- A push while it works cancels its review ("Pull request base or head changed").
- Exit 1 with `coderabbit` pending: read its check run first, because a limit can show only after the
  poll started. After point 3 above, a timeout for this head is always a timeout: go to "Not limited".
  - Limited: it was no timeout of CodeRabbit. Do the point above that fits. When only `coderabbit` was
    pending and it is skipped now, Copilot has reviewed the head already: go on with step 3 of the loop,
    with no new poll. When `copilot` was pending too, its timeout counts, and it still needs its review.
  - Not limited: the shared timeout rule at the end of `PR-REVIEW-LOOP.md`. `@coderabbitai review`
    triggers it again.

## Skip records

In the PR body's **Review rounds**: `CodeRabbit: not available (rate limited)` when it is skipped for a
limit, or that CodeRabbit is not available, with the reason, when the owner chose that after timeouts
(the shared timeout rule).

## Read its review

Findings live in threads, in the "outside diff range" comments in the review body, and in the summary
comment. It gives no fixed verdict words.

A clean CodeRabbit review can be only a success status, or a successful `CodeRabbit` check run whose
summary starts "Result: Success - Review completed", with no review object. A run whose summary starts
"Result: Success - Prior review carried forward" is a review of the head too: the earlier review still
holds, and so does each thread of it that is open. A status, or a run's title
or summary, that says "paused", "rate limit" or "limit reached" is not a review of the head. A review
with no text is only a reply in a thread, not a review of the head.

## Outside this file

- `.claude/skills/workflow-common/poll-reviews.mjs`: its login, its done rule, the words of a paused or
  limited review, and `--no-coderabbit`.
- `tests/poll-reviews.test.mjs`: the tests of these.
- `tests/reviewers.test.mjs`: the test of the rate limit rule.
- `.claude/skills/workflow-common/reviewers/copilot-github.md`: a second exit 4 points to this file.
- `.claude/skills/workflow-manual/pr-and-merge.md` Step 9: the check of a skipped CodeRabbit.
- `.specify/memory/constitution.md`: the merge rule in "Development workflow" covers "every bot
  reviewer", without this name.
- No CI job names it.
