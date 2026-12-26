# 0006. Write the history of a ticket once, in the PR body

- Status: accepted
- Date: 2026-12-24
- Source: the owner, 2026-11-15, on Claude's advice, for tmathura/copilot-plugin-cc (#162 there);
  taken over from tmathura/claude-runway (commit `baded10`) for this repo in
  [issue #63](https://github.com/tmathura/antigravity-plugin-cc/issues/63). The squash commit part
  was built in [issue #47](https://github.com/tmathura/antigravity-plugin-cc/issues/47).

## Context

Each ticket already writes a PR body with the problem, the change, the testing, the plan
comparison and the review rounds. Until ticket #47, the squash commit did not keep that text:
the repo setting is `squash_merge_commit_message=COMMIT_MESSAGES`, so the commit held the
messages of the branch commits.

## Options considered

- **A history file written by hand for each ticket.** A second copy of the PR text, and a step
  that can be forgotten. Rejected.
- **The PR body as the squash commit message**, and an entry file made by a command after the
  merge. One text, written once. Chosen.
- **The PR title only as the message.** Some projects do this. The commit then gives no reason.
  Rejected.

What other projects do:

- GitHub offers "Pull request title and description" as a default squash message:
  <https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/configuring-pull-request-merges/configuring-commit-squashing-for-pull-requests>.
  The REST values are `squash_merge_commit_title` (`PR_TITLE` or `COMMIT_OR_PR_TITLE`) and
  `squash_merge_commit_message` (`PR_BODY`, `COMMIT_MESSAGES` or `BLANK`):
  <https://docs.github.com/en/rest/repos/repos?apiVersion=2022-11-28>.
- Mergify lists the PR title and description as one of the squash options, and advises it for
  its merge queue:
  <https://articles.mergify.com/how-to-change-the-default-commit-message-on-github>.
- An Apache TVM guideline asks for the PR body in the squash message:
  <https://discuss.tvm.apache.org/t/rfc-v2-commit-message-guideline/13249/3>.
- SSW advises the squash merge for open-source projects, with the PR title and the commit
  details as the message (not the PR description):
  <https://www.ssw.com.au/rules/use-squash-and-merge-for-open-source-projects>.

## Decision

A ticket's history is written once, in its PR body. Nobody writes a history file by hand. The
workflow gives the merge the PR title and the PR body that it checked just before ("To merge" in
`.claude/skills/workflow-manual/pr-and-merge.md`), so the squash commit on `main` holds the PR
body.

The repo settings are `COMMIT_OR_PR_TITLE` and `COMMIT_MESSAGES` on 2026-12-26. A merge by hand
keeps the PR body only with `squash_merge_commit_title=PR_TITLE` and
`squash_merge_commit_message=PR_BODY`. The owner decides about that change. PR #99, of
ticket #47, gives the command.

The PR body therefore holds each rejected finding of the review loops with its reason, says
in `## Testing` what was checked and what was not, and has a `## State` section for what is
left open ("PR body" in `.claude/skills/workflow-common/REFERENCE.md`). It is checked for
sensitive text before each create, each edit and the merge, because it becomes a commit that cannot
be removed.

## Consequences

- The record of a new ticket is in three places that a command makes from the one text: the
  squash commit, the raw copy of the PR, and the entry that points to it.
- Known limits, from the search for the two other repos:
  - The setting is only a default: it gives the text of a merge that sends no message, such as a
    merge by hand. A person who merges in the browser can edit the text.
    <https://github.blog/changelog/2022-08-23-new-options-for-controlling-the-default-commit-message-when-merging-a-pull-request/>
  - The commit holds the body as it is at the merge. Later edits of the PR, and its comments
    and review threads, are only in the raw copy.
  - A PR body can be long, so the commit message is long. (A discussion of merge message
    templates, where this comes up only on the side:
    <https://github.com/orgs/community/discussions/5955>.)
  - No source says how GitHub treats a body line that starts with `#`, or a length limit. Here, commit
    `82081c9` holds such lines, and a message of about 10,000 characters.
- `collect-rejected.mjs` still reads the round commits of the branch before the merge. The
  squash commit no longer holds those commit messages, so the PR body must hold each rejected
  finding.
