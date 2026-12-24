# Upstream

This repo ports [codex-plugin-cc](https://github.com/openai/codex-plugin-cc). This file records the
last upstream commit that was checked, the status of each upstream file at that commit, and the
status of each upstream change after it. The steps are in [docs/development.md](docs/development.md),
"Upstream sync".

## Checked commit

`db52e28f4d9ded852ab3942cea316258ae4ef346` (v1.0.6).

## Files at the checked commit

Each upstream file has one row. The status is one of:

- **ported**: the file is in this repo. Give the file here, if its name changed, and the ticket or
  PR. A file that is split over tickets names the part that is still pending, and its ticket.
- **pending**: the file is not in this repo yet. Give the ticket.
- **skipped**: the file does not apply. Give the reason.

Each port PR updates the rows of the files it ports. The details of each change are in
[.specify/specs/002-antigravity-plugin-port/call-site-map.md](.specify/specs/002-antigravity-plugin-port/call-site-map.md).
`P/` is `plugins/antigravity/` here, and `plugins/codex/` upstream.

| Upstream file | Status | File here, ticket, PR or reason |
| --- | --- | --- |
| `.claude-plugin/marketplace.json` | ported | ticket #3 |
| `.github/workflows/pull-request-ci.yml` | ported | ticket #3; the `npm run build` step in ticket #5 |
| `.gitignore` | skipped | This repo keeps its own `.gitignore`. Upstream's only plugin line ignores the generated Codex types, and nothing is generated here. |
| `LICENSE` | ported | first commit `8d36065` |
| `NOTICE` | ported | PR #11; its "Changes" list in ticket #3 |
| `README.md` | ported | Written for `agy`. It lists every difference from upstream. |
| `package-lock.json` | ported | ticket #3; the devDependencies in ticket #5 |
| `package.json` | ported | ticket #3; the `build` script in ticket #5 |
| `P/.claude-plugin/plugin.json` | ported | ticket #3 |
| `P/CHANGELOG.md` | ported | ticket #3 |
| `P/LICENSE` | ported | ticket #3 |
| `P/NOTICE` | ported | ticket #3 |
| `P/agents/codex-rescue.md` | ported | `P/agents/antigravity-rescue.md`, ticket #7 |
| `P/commands/adversarial-review.md` | ported | ticket #6 |
| `P/commands/cancel.md` | ported | ticket #7 |
| `P/commands/rescue.md` | ported | ticket #7 |
| `P/commands/result.md` | ported | ticket #7 |
| `P/commands/review.md` | ported | ticket #6 |
| `P/commands/setup.md` | ported | ticket #5 |
| `P/commands/status.md` | ported | ticket #7 |
| `P/commands/transfer.md` | skipped | `agy` has no documented way to import a Claude Code transcript. |
| `P/hooks/hooks.json` | ported | ticket #8 |
| `P/prompts/adversarial-review.md` | ported | ticket #6 |
| `P/prompts/stop-review-gate.md` | ported | ticket #8 |
| `P/schemas/review-output.schema.json` | ported | ticket #6, unchanged |
| `P/scripts/app-server-broker.mjs` | skipped | Print mode has no long-lived server to share. |
| `P/scripts/codex-companion.mjs` | ported | `P/scripts/antigravity-companion.mjs`, tickets #5 (`setup`), #6 (the reviews) and #7 (the tasks and jobs) |
| `P/scripts/lib/app-server-protocol.d.ts` | ported | `P/scripts/lib/print-mode-protocol.d.ts`, ticket #5 |
| `P/scripts/lib/app-server.mjs` | ported | `P/scripts/lib/print-mode.mjs`, ticket #5 |
| `P/scripts/lib/args.mjs` | ported | tickets #4 and #15 |
| `P/scripts/lib/broker-endpoint.mjs` | skipped | No broker. |
| `P/scripts/lib/broker-lifecycle.mjs` | skipped | No broker. |
| `P/scripts/lib/claude-session-transfer.mjs` | skipped | No `transfer` command. |
| `P/scripts/lib/codex.mjs` | ported | `P/scripts/lib/antigravity.mjs`, tickets #4 to #7 |
| `P/scripts/lib/fs.mjs` | ported | tickets #4 and #5 |
| `P/scripts/lib/git.mjs` | ported | tickets #4 and #5 |
| `P/scripts/lib/job-control.mjs` | ported | tickets #4 and #7 |
| `P/scripts/lib/process.mjs` | ported | tickets #4 and #5 |
| `P/scripts/lib/prompts.mjs` | ported | ticket #4, unchanged |
| `P/scripts/lib/render.mjs` | ported | tickets #4 and #7 |
| `P/scripts/lib/state.mjs` | ported | tickets #4, #5 and #7 |
| `P/scripts/lib/tracked-jobs.mjs` | ported | ticket #4 |
| `P/scripts/lib/workspace.mjs` | ported | ticket #4 |
| `P/scripts/session-lifecycle-hook.mjs` | ported | ticket #8 |
| `P/scripts/stop-review-gate-hook.mjs` | ported | ticket #8 |
| `P/skills/codex-cli-runtime/SKILL.md` | ported | `P/skills/antigravity-cli-runtime/SKILL.md`, ticket #5 |
| `P/skills/codex-result-handling/SKILL.md` | ported | `P/skills/antigravity-result-handling/SKILL.md`, ticket #6 |
| `P/skills/gpt-5-4-prompting/SKILL.md` | ported | ticket #7 |
| `P/skills/gpt-5-4-prompting/references/codex-prompt-antipatterns.md` | ported | `.../antigravity-prompt-antipatterns.md`, ticket #7 |
| `P/skills/gpt-5-4-prompting/references/codex-prompt-recipes.md` | ported | `.../antigravity-prompt-recipes.md`, ticket #7 |
| `P/skills/gpt-5-4-prompting/references/prompt-blocks.md` | ported | ticket #7 |
| `scripts/bump-version.mjs` | ported | ticket #3 |
| `tests/broker-endpoint.test.mjs` | skipped | No broker. |
| `tests/bump-version.test.mjs` | ported | ticket #3 |
| `tests/commands.test.mjs` | ported | tickets #6 (the review commands) and #7 |
| `tests/fake-codex-fixture.mjs` | ported | `tests/fake-agy-fixture.mjs`, ticket #3 (`--version` and `login --status`) and ticket #5 (print mode) |
| `tests/git.test.mjs` | ported | ticket #4 |
| `tests/helpers.mjs` | ported | PR #11; the other helpers in ticket #3 |
| `tests/process.test.mjs` | ported | ticket #4 |
| `tests/render.test.mjs` | ported | ticket #4 |
| `tests/runtime.test.mjs` | ported | ticket #5 (the setup tests) and ticket #6 (the review tests, in `tests/runtime-review.test.mjs`) and ticket #7 (`tests/runtime-task.test.mjs`, `tests/runtime-jobs.test.mjs`) and ticket #8 (`tests/runtime-gate.test.mjs`, `tests/runtime-session.test.mjs`) |
| `tests/state.test.mjs` | ported | ticket #4 |
| `tsconfig.app-server.json` | ported | `tsconfig.print-mode.json`, ticket #5 |

## Changes since the checked commit

Each upstream change gets one row. The status is one of:

- **ported**: the change is in this repo. Give the PR.
- **pending**: the change is not in this repo yet. Give the ticket.
- **skipped**: the change does not apply. Give the reason.

Move the checked commit forward only when every row has a status.

| Upstream commit | Change | Status | PR, ticket or reason |
| --- | --- | --- | --- |
| | None yet | | |

## Fixes from the sister repo

The port starts from copilot-plugin-cc at commit `5fef77a`, which has fixes that upstream does not
have. This section is not part of the upstream sync. It lists those fixes, from
[research.md §8](.specify/specs/002-antigravity-plugin-port/research.md), so that each port PR can
mark the ones it brings in. A fix that is split over tickets keeps each part's ticket, and stays
pending until its last part is in. A later fix of the sister repo that a ticket ports gets a row at the
end.

| Copilot PR | Fix | Status | Ticket, PR or reason |
| --- | --- | --- | --- |
| tmathura/copilot-plugin-cc#27 | Show non-ASCII file names unquoted in the review context | ported | ticket #4 |
| tmathura/copilot-plugin-cc#37 | Create the state lock with its owner already written | ported | ticket #4 |
| tmathura/copilot-plugin-cc#38 | Keep equals signs in long option values | ported | ticket #4 |
| tmathura/copilot-plugin-cc#39 | Keep the leading status column in the review context | ported | ticket #4 |
| tmathura/copilot-plugin-cc#41 | Match an explicit result reference against all jobs first | ported | ticket #4 |
| tmathura/copilot-plugin-cc#42 | Get a verdict when a review ends without valid JSON | ported | ticket #6 |
| tmathura/copilot-plugin-cc#43 | Accept a taskkill failure for children that already exited | ported | ticket #4 |
| tmathura/copilot-plugin-cc#46 | Show the setup step when rescue cannot run the CLI | ported | ticket #7 |
| tmathura/copilot-plugin-cc#47 | Name setup when a run fails without a login | ported | ticket #5 (companion and adapter), ticket #6 (the signed-out test of the review commands), ticket #7 (the one of the task command), ticket #8 (gate hook) |
| tmathura/copilot-plugin-cc#48 | Skip headings and label lines when picking a job summary | ported | ticket #7 |
| tmathura/copilot-plugin-cc#49 | Keep a trailing no-break space on the last file of a branch review | ported | ticket #6 |
| tmathura/copilot-plugin-cc#50 | Name a child that a cancel cannot reach after its parent exits | ported | ticket #4 (process), ticket #7 (cancel), ticket #8 (session hook) |
| tmathura/copilot-plugin-cc#75 | Run Windows stops at the same time; three timing tests | ported | ticket #4 (process and state), ticket #8 (the SessionEnd test) |
| tmathura/copilot-plugin-cc#77 | Keep the SessionEnd hook inside its timeout when taskkill is slow | ported | ticket #4 (process and state), ticket #8 (session hook) |
| tmathura/copilot-plugin-cc#97 | Keep a stopped gate job cancelled when it was saved as failed | ported | ticket #8 |
| tmathura/copilot-plugin-cc#102 | Read the review verdict when the model writes text around the JSON | ported | ticket #6 |
| tmathura/copilot-plugin-cc#104 | Escape backslashes in status table cells | ported | ticket #4 |
| tmathura/copilot-plugin-cc#134 | Give reviews the whole diff of a large change | ported | ticket #4 (`git.mjs`), ticket #6 (the reviews), ticket #8 (gate hook) |
| tmathura/copilot-plugin-cc#144 | Split JSON events at LF only | ported | ticket #5 |
| tmathura/copilot-plugin-cc#145 | Go past a reclaim lock whose owner is dead | ported | ticket #4 |
| tmathura/copilot-plugin-cc#146 | Use the remote branch when the default branch has no local ref | ported | ticket #4 |
| tmathura/copilot-plugin-cc#148 | Skip untracked files whose real path is outside the repo | ported | ticket #4 (`git.mjs`), ticket #6 (the review safety test) |
| tmathura/copilot-plugin-cc#150 | Make the state folders and job files owner-only | ported | ticket #4 |
| tmathura/copilot-plugin-cc#152 | Keep the session name free of characters the CLI refuses | skipped | Not needed: `agy` takes no session name |
| tmathura/copilot-plugin-cc#154 | Show an untracked folder link once, with nothing behind it | ported | ticket #4 (`git.mjs`), ticket #6 (the review safety test) |
| tmathura/copilot-plugin-cc#157 | Copy the logged-in account names into the plugin's CLI folder | skipped | Not needed: the Google sign-in is in the key store (T4) |
| tmathura/copilot-plugin-cc#263 | Tell a stopped process from a new one with the same pid, in the SessionEnd test | ported | ticket #62 |
| tmathura/copilot-plugin-cc#265 | Stop a stored pid only while it still belongs to the job, and check the state lock's owner the same way | ported | ticket #62 |
