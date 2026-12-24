# reviewer: Copilot (GitHub)

An online reviewer ("Reviewers" in `REFERENCE.md`). The shared rules are in `PR-REVIEW-LOOP.md`.
Its login is `copilot-pull-request-reviewer`.

## Request a review

Every push starts it, so a new head needs no command. It drops a request that arrives while it still
reviews an earlier push; the poll reports that as exit 4.

## Wait and try again

The shared poll of `PR-REVIEW-LOOP.md` step 2 waits for it. Its own exit code and flag:

- Exit 4: Copilot dropped its request: 2 minutes after the poll started, the PR timeline has no
  `copilot_work_started` event since the request (it prints the request time). Trigger Copilot again
  (`gh pr edit <n> --add-reviewer "@copilot"`) and poll again. A second exit 4 for the same head:
  Copilot is not available for this head. Write its skip record (below) right away (`workflow-pr`),
  then poll again with `--no-copilot` until the other online reviewers are done. A new head starts
  with Copilot again. Exit 4 is not a timeout, never asks, and is counted apart from the timeout
  re-trigger.
- `--no-copilot` waits for the other online reviewers only.
- Exit 1 with `copilot` pending: the shared timeout rule at the end of `PR-REVIEW-LOOP.md`. The same
  `gh pr edit` triggers it again.

## Skip records

In the PR body's **Review rounds**: `Copilot: not available (request dropped twice)`, or that Copilot
is not available when the owner chose that after timeouts (the shared timeout rule).

## Read its review

Findings live in threads, and in the "previously missed" list in the review body. It gives no fixed
verdict words. It is clean when it has a review on the head SHA that reports no new finding.

## Outside this file

- `.claude/skills/workflow-common/poll-reviews.mjs`: its login, its done rule, the dropped request
  (exit 4) and `--no-copilot`.
- `tests/poll-reviews.test.mjs`: the tests of these.
- `docs/development.md` step 10 and "Repo" in `REFERENCE.md`: the name of the ruleset on `main`,
  "Protect main + Copilot review". The ruleset itself is on GitHub.
- `.specify/memory/constitution.md`: the merge rule in "Development workflow" covers "every bot
  reviewer", without this name.
- No CI job names it.
