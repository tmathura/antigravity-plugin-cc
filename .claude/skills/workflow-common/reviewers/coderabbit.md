# reviewer: CodeRabbit

An online reviewer ("Reviewers" in `REFERENCE.md`). The shared rules are in `PR-REVIEW-LOOP.md`.
Its login is `coderabbitai`.

## Request a review

Pushes start it, until it pauses itself ("Reviews paused" in its summary comment). If CodeRabbit is
paused, post `@coderabbitai review` as a PR comment first. If it is not paused, a new head needs no
command.

## Wait and try again

The shared poll of `PR-REVIEW-LOOP.md` step 2 waits for it.

- Before `@coderabbitai review`, do "Trigger again" in `PR-REVIEW-LOOP.md`.
- A rate-limited CodeRabbit (status "Review rate limited") has not reviewed the head: wait the time its
  summary comment gives (a background `exec sleep`, as "Background calls" in `REVIEW-LOOP.md` says; a
  foreground one is blocked), then post `@coderabbitai review`.
- A push while it works cancels its review ("Pull request base or head changed").
- Exit 1 with `coderabbit` pending: the shared timeout rule at the end of `PR-REVIEW-LOOP.md`.
  `@coderabbitai review` triggers it again. When it is rate-limited, do the wait above first.

## Skip records

In the PR body's **Review rounds**: that CodeRabbit is not available, with the reason, when the owner
chose that after timeouts (the shared timeout rule).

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

- `.claude/skills/workflow-common/poll-reviews.mjs`: its login, its done rule, and the words of a
  paused or limited review.
- `tests/poll-reviews.test.mjs`: the tests of these.
- `.specify/memory/constitution.md`: the merge rule in "Development workflow" covers "every bot
  reviewer", without this name.
- No CI job names it.
