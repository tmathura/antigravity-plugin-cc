# reviewer: Copilot (GitHub)

An online reviewer ("Reviewers" in `REFERENCE.md`). The shared rules are in `PR-REVIEW-LOOP.md`.
Its login is `copilot-pull-request-reviewer`.

## Request a review

Every push starts it, so a new head needs no command. It drops a request that arrives while it still
reviews an earlier push; the poll reports that as exit 4.

## Wait and try again

The shared poll of `PR-REVIEW-LOOP.md` step 2 waits for it. Its own exit code and flags:

- To trigger Copilot again, do "Trigger again" in `PR-REVIEW-LOOP.md` first. Note the time with
  `date -u +%FT%TZ`, then run `gh pr edit <n> --add-reviewer "@copilot"`. When the command is run once
  more, note the time again. Give `--requested-at <time>` to each later poll for this head that still
  waits for Copilot: a dropped request can leave no event on the PR, so the poll cannot find this time.
- Exit 4: Copilot dropped its request. Trigger Copilot again and poll again. A second exit 4 for the
  same head: Copilot is not available for this head. Write its skip record (below) right away
  (`gh pr edit`, as in step 4 of the loop), then poll again with `--no-copilot` until the
  other online reviewers are done. When CodeRabbit is rate-limited, first do "Wait and try again" in
  `reviewers/coderabbit.md`. A new head starts with Copilot again. Exit 4 is not a timeout, never
  asks, and is counted apart from the timeout re-trigger.
- `--no-copilot` waits for the other online reviewers only.
- Exit 1 with `copilot` pending: the shared timeout rule at the end of `PR-REVIEW-LOOP.md`. Trigger
  it as above.

## Skip records

In the PR body's **Review rounds**: `Copilot: not available (request dropped twice)`, or that Copilot
is not available when the owner chose that after timeouts (the shared timeout rule).

## Read its review

Findings live in threads and in the review body. In a body, these are findings:

- an item of a "Previously missed" list;
- a sentence under "Needs a closer look" that names a defect;
- an item of an "open issues" list.

These are no findings:

- a file named only in the summary table or under "Files not reviewed";
- a sentence that only asks a person to look at the change;
- an item of a "resolved since last review" list.

An item that also has a thread is one finding. Copilot gives no fixed verdict words. It is clean when
it has a review on the head SHA that reports no new finding, in a thread or in the body.

## Outside this file

- `.claude/skills/workflow-common/poll-reviews.mjs`: its login, its done rule, the dropped request
  (exit 4), `--requested-at` and `--no-copilot`.
- `tests/poll-reviews.test.mjs`: the tests of these.
- `.claude/skills/workflow-common/reviewers/coderabbit.md`: a rate-limited CodeRabbit is skipped only
  while Copilot is available for the head.
- `docs/development.md` step 10 and "Repo" in `REFERENCE.md`: the name of the ruleset on `main`,
  "Protect main + Copilot review". The ruleset itself is on GitHub.
- `.specify/memory/constitution.md`: the merge rule in "Development workflow" covers "every bot
  reviewer", without this name.
- No CI job names it.
