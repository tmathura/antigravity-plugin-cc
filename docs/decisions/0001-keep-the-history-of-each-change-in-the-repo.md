# 0001. Keep the history of each change in the repo

- Status: accepted
- Date: 2026-12-24
- Source: the owner, who asked for it on 2026-12-24, in
  [issue #63](https://github.com/tmathura/antigravity-plugin-cc/issues/63). The owner made this
  decision first on 2026-11-15, for tmathura/claude-runway and tmathura/copilot-plugin-cc. This
  record comes from claude-runway (commit `baded10`).

## Context

Much of the history of this project was stored only on GitHub: the issue text, the PR text of the
tickets before #47, the plan of a ticket that touches no plugin file, and the release run table. A
new session, of a person or an agent, reads only what a clone of the repo holds. It sees the code,
but not always why a thing changed, which idea was dropped, or what was still to try.

For the two other repos, the owner saw the video "Why I Keep a Dev Log When I Code with AI" by
Patrick God (<https://www.youtube.com/watch?v=Al4NWPMXkHo>) and gave its points. This repo already
used the same reason once: the `CHANGELOG.md` summary is in the repo so that it survives a move
away from GitHub.

## Options considered

- **Leave the history on GitHub.** It costs nothing. It is lost when the issues are lost or the
  project moves, and a clone does not hold it. Rejected.
- **Keep the history in the repo.** A clone holds all of it. It costs a step for each ticket and
  a first export of all that was merged before. Chosen.

## Decision

The repo holds, for each change, what changed, why, which options were dropped, what was
checked, and where the work stopped. A reader with only a clone can read it, with no network.
The changes that were already merged are filled in by the first export, from what GitHub holds.
Nothing secret or private is copied.

## Consequences

- The form of the record is in [0002](0002-the-form-of-the-history-record.md).
- Each ticket leaves its record with no step that a person can forget
  ([0006](0006-write-the-history-of-a-ticket-once-in-the-pr-body.md),
  [0007](0007-export-in-its-own-pr-as-the-last-step.md)).
- The repo is public, so each text is checked for sensitive content before its commit.
- A fact that no source gives says `not recorded`. Nobody writes a reason that no source states.
