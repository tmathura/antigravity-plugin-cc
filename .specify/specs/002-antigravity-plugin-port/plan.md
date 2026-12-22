# Implementation Plan: Antigravity plugin port

**Branch**: set by the ticket workflow for each ticket | **Date**: 2026-12-18 | **Spec**:
[spec.md](spec.md)

**Input**: Feature specification from `.specify/specs/002-antigravity-plugin-port/spec.md`

## Summary

Port codex-plugin-cc v1.0.6 to a Claude Code plugin that hands reviews and tasks to the Google
Antigravity CLI (`agy`). The transport is print mode with stream-JSON input and output
([research.md](research.md) §7). The plugin starts `agy` once per run with a plugin-owned home per
profile, its own agent file, full `--settings`, and `TEMP` set to its working folder. It checks the
`init` event (`request-review` shows that `--settings` took, because the home says `strict`) and only then sends the prompt
on stdin. A stream guard kills the run at the first tool or file path outside its profile. Reviews
and the gate run in a plugin-owned folder with an agent that can only read that folder; their
context goes in the prompt up to 128 KiB, and in patch files there above that. So the reviewed
repo's `agy` customizations never load. Every run refuses when its working folder, or a parent up to
the repository root, holds `agy` customization files, or when the plugin data folder and the workspace
overlap. Every upstream call to Codex has an `agy` match or a reason to drop it in
[call-site-map.md](call-site-map.md). The code for shared modules comes from copilot-plugin-cc at
`5fef77a`, which already holds the sister repo's fixes. Ticket #2 delivers this research, the map
and this plan. Tickets #3 to #9 build the plugin in the phases below.

## Technical Context

**Language/Version**: Node.js ESM (`.mjs`), Node 22 or later

**Primary Dependencies**: none at runtime. `agy` 1.6.0 or later is an external program (the research used 1.6.0, the real runs of ticket #5 used 1.6.2).
devDependencies for the type check only: `typescript` and `@types/node`

**Storage**: JSON files per workspace under `<plugin data>/state/`, as copilot-plugin-cc
`state.mjs`. `<plugin data>` is `ANTIGRAVITY_COMPANION_PLUGIN_DATA`, then `CLAUDE_PLUGIN_DATA`,
then `~/.antigravity-companion` (every hook first replaces the first one with `CLAUDE_PLUGIN_DATA` or
drops it, copilot's `useHookPluginData`, and `SessionStart` exports the result). The plugin's `agy` homes are `<plugin data>/agy-home/<profile>`,
and each run has its own folder under `<plugin data>/runs/<id>` (the settings file, and for a
review the working folder with its context files), removed at the end of the
run, except in the cases that contracts/agy-cli-usage.md names (2026-12-22)

**Testing**: `node --test tests/*.test.mjs` with a fake `agy`; `claude plugin validate .`; a
release run with `claude --plugin-dir` before release

**Target Platform**: Claude Code on macOS, Linux and Windows

**Project Type**: Claude Code plugin and marketplace (commands, agent, skills, hooks, Node scripts)

**Performance Goals**: none beyond upstream. Cancel stops a job within 10 seconds (spec SC-007)

**Constraints**: no shell for child processes; every run with the plugin's `agy` home, agent and
`--settings`; no bypass mode; the customization check before every run; the stream guard on every
run; prompts go over stdin; one stdin message stays under 128 KiB (`agy` cuts it at 191,582 bytes,
T36)

**Scale/Scope**: about 5,000 lines of upstream code to port, 7 commands, 1 agent, 3 skills, 3 hooks

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | Status | Planned proof |
| --- | --- | --- |
| I. Upstream parity | Met | Same layout, file names and command, agent, skill and hook names with the rename rules (call-site map). Every change and drop in the map has a reason the principle allows: `agy` cannot do it (native reviewer, broker, protocol client, interrupt, output schema, `spark`, the `none` and `minimal` effort values, session names, transfer, npm install, the stdin size limit), security (no shell, the plugin `agy` homes, the profiles, the customization check, the temp folder, reviews in a plugin folder), correctness (no trust in exit code 0), or platform support (Windows home variable, CI on three systems). Each ticket adds its differences to the README. |
| II. Only reviewed code | Met | Code is written here, ported from upstream at `db52e28`, or ported from copilot-plugin-cc at `5fef77a`. yuting0624/antigravity-for-claude-code was read for ideas only (research §2). No runtime dependencies; `typescript` and `@types/node` for the type check only, as upstream. Each porting PR lists the files and the commit and says they were read line by line. |
| III. Documented interfaces only | Met, with two points listed under "To verify" (the `Path` key; whether a run can attach to a Remote Control in the user's home) | Print mode, `--input-format stream-json`, `--output-format stream-json`, `--settings`, `--agent`, `--print-timeout`, `--conversation`, `--model`, `--effort`, `agy --version`, the agent file fields, `agentMode`, `toolPermission`, `allowNonWorkspaceAccess`, `disableSlashCommands`, the permission rules, `agy login --status` and the sign-in variables are in the docs (research §2, §4, §6). Undocumented output fields only fail a run, and so does an event type other than the three the headless docs name, except the `Path` key inside the documented `tool_info.parameters`: file steps need it to go on, so runs depend on it. No documented way to read the path exists. It fails closed with a clear message if it goes missing (research §4). `--no-server` is not used: it is not in the CLI docs, only in the 1.6.0 launch post; whether a run in the plugin home can attach to a Remote Control in the user's home is listed under "To verify" (research §7). Only `scripts/lib/antigravity.mjs` builds `agy` arguments, settings and agent files and decides permissions; only it imports `scripts/lib/print-mode.mjs`. Transport comparison in research §3. Supported versions in research §6. Setup errors per sign-in route (research §5, spec FR-012). The "ready" answers of the ADC and API key routes are proven against the fake only and listed under "To verify". |
| IV. Safe by default | Met, with one reading (the job files, research §4) and one documented dependency (`AGY_CLI_DISABLE_AUTO_UPDATE` stops the self-updater: named in Google's docs, not proven live, and no ticket can prove it, since a proof needs a newer build on offer; quickstart 2 records that the binary did not change; research "Documented but not checked live") listed under "To verify"; a run in a UNC working folder (a read-only task in a repo on a mapped network drive, or a review with the plugin data folder on a network share) is not checked live (research §9) and T045 runs it when such a drive is set up | Constitution 2.0.0 (2026-12-18, owner decision): Principle IV now has copilot-plugin-cc's wording, adapted for `agy`. It keeps the `agy` protections below and drops the rule that no run may read outside the workspace. The design below is unchanged; it still keeps reviews in their own plugin folder. Profiles in research §4: a plugin `agy` home per profile (user settings, hooks, agents and skills off; T4, T8, T49), the agent `tools` list, full `--settings` with `accept-edits`, `request-review`, deny rules for `.git` and the customization places in write tasks (T70), `allowNonWorkspaceAccess: false` and deny rules (T3, T19 to T21, T50), `TEMP` set to the working folder (T61), and the stream guard with its path check. Before the prompt (T9) the plugin checks that `init` shows `request-review` (which proves `--settings` took over the home's `strict`, T34), the profile's agent (which proves the plugin home) and the working folder, and runs the customization check again. These checks meet "check in the run's `init` event that `agy` took the plugin's rules". Reviews and the gate read only their own plugin folder (T15, T16). The customization check refuses runs where repo hooks would load (T5, T6, T24, T35); tests prove it with a harmless repo hook that the fake runs as `agy` does. The companion refuses, before it writes any state, when the plugin data folder and the workspace overlap. `TEMP` is the run's working folder, so `agy`'s temp exception reaches nothing outside the workspace (T61). Reading: a read-only run writes only under the plugin data folder (job files, the run folder, and `agy`'s conversation and log for that run in the profile home); these are "the plugin's own job files". Where the plan matches copilot-plugin-cc instead of adding more (cancel, runs at the same time, git's own files in write tasks, secrets in review context, the data folder, rule files), the risks are listed in spec.md "Accepted limits, same as copilot-plugin-cc" (owner decisions, rounds 37 and 47). No bypass mode; the adapter has no option for one and refuses a value that looks like a flag. Credentials stay with `agy`; names only in output. `process.mjs` uses `shell: false`; tests cover spaces and shell characters. |
| V. Cross-platform | Met | Node 22 ESM with `node:path`. The home variables are `USERPROFILE` and `HOME` on Windows and `HOME` elsewhere (T18); the temp variables are `TEMP` and `TMP` on Windows and `TMPDIR` elsewhere. CI runs the tests on Ubuntu, macOS and Windows. The real `agy` was checked on Windows only; the README says so until a run on another system is recorded (research §9). A gate or check that passes its limit is killed and reported (Principle V: "say so and stop, not hang"); reviews and tasks have no limit, as upstream, and the user cancels them. Repo scripts use bash. |
| VI. Tested, including failure paths | Met | The fake `agy` covers each failure path of the principle in the ticket that touches it (see Phases), plus a planted repo hook and each customization path. `claude plugin validate .` and `node --test` pass at the end of every ticket from #3. #9 runs the release run in [quickstart.md](quickstart.md). |
| Licensing (section 4 of Apache-2.0) | Met | `LICENSE` and the upstream `NOTICE` text exist from #1. Changed `.mjs` and `.d.ts` files carry a header comment that says they were changed from upstream. Files that cannot hold a comment, or where a comment would reach the model (JSON, command, agent, skill and prompt Markdown), are listed in `NOTICE` under a "Changes" heading (as copilot). |
| Versioning | Met | #3 ports `scripts/bump-version.mjs` as the check script. #9 sets 1.0.0. |
| Features | Met | The plugin has exactly the listed features. The port spec decides `transfer`: dropped (research §7). |

Re-check after Phase 1 design: no principle is "not met". Complexity Tracking holds one open point
for the owner.

## Project Structure

### Documentation (this feature)

```text
.specify/specs/002-antigravity-plugin-port/
├── spec.md              # what the port must do
├── research.md          # live checks, transport comparison and decision, design rules
├── call-site-map.md     # every upstream Codex call and its agy match
├── plan.md              # this file
├── data-model.md        # job, state and run profile records
├── quickstart.md        # end-to-end validation run
├── contracts/
│   ├── companion-cli.md # companion subcommands, flags and outputs
│   └── agy-cli-usage.md # the agy arguments, settings, agent files and events the plugin uses
├── checklists/
│   └── requirements.md
└── tasks.md             # one phase per ticket
```

### Source Code (repository root)

```text
.claude-plugin/marketplace.json
.github/workflows/pull-request-ci.yml
package.json
package-lock.json
tsconfig.print-mode.json
scripts/bump-version.mjs
LICENSE
NOTICE
README.md
UPSTREAM.md
plugins/antigravity/
├── .claude-plugin/plugin.json
├── CHANGELOG.md
├── LICENSE
├── NOTICE
├── agents/antigravity-rescue.md
├── commands/{review,adversarial-review,rescue,status,result,cancel,setup}.md
├── hooks/hooks.json
├── prompts/{adversarial-review,review,stop-review-gate}.md
├── schemas/review-output.schema.json
├── skills/
│   ├── antigravity-cli-runtime/SKILL.md
│   ├── antigravity-result-handling/SKILL.md
│   └── gpt-5-4-prompting/{SKILL.md,references/*.md}
└── scripts/
    ├── antigravity-companion.mjs
    ├── session-lifecycle-hook.mjs
    ├── stop-review-gate-hook.mjs
    └── lib/
        ├── print-mode.mjs
        ├── print-mode-protocol.d.ts
        ├── antigravity.mjs    # adapter: profiles, agent files, settings, guard, checks
        ├── args.mjs
        ├── fs.mjs
        ├── git.mjs
        ├── job-control.mjs
        ├── process.mjs
        ├── prompts.mjs
        ├── render.mjs
        ├── state.mjs
        ├── tracked-jobs.mjs
        └── workspace.mjs
tests/
├── fake-agy-fixture.mjs
├── helpers.mjs
└── *.test.mjs
docs/
├── conventions.md       # exists
├── development.md       # exists
├── configuration.md     # #5
├── operations.md        # #7
└── architecture.md      # #9
```

**Structure Decision**: the upstream layout, with the renames and drops in the call-site map. The
new files are `prompts/review.md`, `UPSTREAM.md` and the three docs files, as in copilot-plugin-cc,
and `tests/fake-agy-fixture.test.mjs` and `tests/helpers.test.mjs` (#3).
The agent and settings files for the profiles are not shipped files: the adapter writes them into
each profile's `agy` home before each run (through a temp file and a rename, only when the content
differs), from constants in `antigravity.mjs`, so the agent text and the guard's tool list come from
one place.

## Phases

Phase 0 (research) and Phase 1 (design) are ticket #2. Each later phase is one ticket. Each ticket
ends with `claude plugin validate .` (from #3) and `node --test tests/*.test.mjs` passing, and
adds its differences to the README.

| Phase | Ticket | Scope | Failure-path tests (Principle VI) |
| --- | --- | --- | --- |
| 0, 1 | #2 | `agy` live checks, transport research and decision, call-site map, design files. No plugin code. | none (no code) |
| 2 | #3 | Base layout: marketplace and plugin manifests, `UPSTREAM.md`, `package.json` scripts, `scripts/bump-version.mjs`, the PR CI workflow on three systems, `tests/helpers.mjs`, a fake `agy` that answers `--version` and `login --status`, with its own test, the README layout. Changes the "before the plugin exists" rule in REFERENCE.md, `CLAUDE.md` and `docs/development.md` so that only `npm run build` waits for #5, and removes the CI skip from `workflow-auto/SKILL.md` and step 10. | version check mismatch for each checked field, a bad version, a missing plugin entry, each broken manifest; the fake's signed-out answer |
| 3 | #4 | Shared runtime modules from copilot-plugin-cc with the copilot fixes in research §8: `args`, `fs`, `git`, `process`, `state`, `tracked-jobs`, `job-control`, `workspace`, `render`, `prompts`, and `antigravity.mjs` with only `getSessionRuntimeStatus`. | non-zero exit, spaces and shell characters in arguments, process tree kill, concurrent state updates, each ported copilot fix |
| 4 | #5 | Adapter and setup: `antigravity.mjs` (profiles, agent files, settings, the customization check, the stream guard, availability, sign-in), `print-mode.mjs` and its types, the print-mode fake, the companion `setup` subcommand, `/antigravity:setup`, the `antigravity-cli-runtime` skill, the type check, `docs/configuration.md`. | missing CLI, a version below 1.6.0, no sign-in per route, a missing and a bad API key, malformed user settings, broken JSON, JSON without `event`, output cut off before `result`, non-zero exit, `SUCCESS` then a non-zero exit, a refused tool with exit 0, a wrong `permission_mode`, agent or cwd in `init` (no prompt sent), a tool or path outside the profile (killed; also `manage_task`, a relative path and a new file), a file step without `Path`, a permission error step alone, a timeout of the start, of a check and of the sign-in run (the gate's own timeout is tested in #8), a task prompt above 128 KiB, a planted repo hook in the working folder and in a parent (refused), a planted hook in a non-repo parent (runs nothing), plugin data and workspace overlapping in either direction (refused, nothing written), a hang after `result`, a child of `agy` that outlives it (with its output open: the run fails), a prompt that could not be written in full, a stop that fails (also when only children of `agy` are left) |
| 5 | #6 | Review commands: `/antigravity:review`, `/antigravity:adversarial-review`, `prompts/review.md`, `prompts/adversarial-review.md`, the schema, `antigravity-result-handling`. | a tool other than `read_file`, or a read outside the review folder (killed), a context above 128 KiB (patch files, read by the fake), broken review JSON, JSON with text around it, a review outside git, an empty scope; a real `agy` review of a change above 128 KiB that finds a marker at the end of its patch |
| 6 | #7 | Rescue and background jobs: `/antigravity:rescue`, the `antigravity-rescue` agent, `gpt-5-4-prompting`, `task` and `task-worker` with `--background`, `--write`, `--model`, `--resume`, `--fresh`, `task-resume-candidate`, `/antigravity:status`, `/antigravity:result`, `/antigravity:cancel`, `docs/operations.md`. | cancel with the child process stopped, cancel of an ended job, a read-only task blocked from writing, a write task blocked from commands and from paths outside the repo, `--effort` passed for the four values and refused for others, resume with no earlier conversation, resume across modes refused, a task in a repo with `.agents` (refused), the gate's run id picks the review profile, `--context-dir` refused without it and copying only regular files |
| 7 | #8 | Review gate and session hooks: `hooks/hooks.json`, `stop-review-gate-hook.mjs`, `session-lifecycle-hook.mjs`, `prompts/stop-review-gate.md`. | gate blocks a stop, gate lets Claude stop, gate with `agy` missing, gate run past its limit, `SessionEnd` inside its budget |
| 8 | #9 | First release: full README, `docs/architecture.md` from the real code, the release run in [quickstart.md](quickstart.md), version 1.0.0, the install commands. | release run (Principle VI); a failed release run step stops the release |

## Complexity Tracking

No principle is "not met". The ADC and API key "ready" answers are proven against the fake only
(research §9); #5 records a real run if the owner sets one up. One open point needs the owner: the real `agy` was checked on Windows
only. On macOS and Linux a read or write in the real temp folder could finish before the guard stops
the run, and the Google sign-in may not be found under the plugin's `HOME` (research §4, §9). The
run report asks the owner to accept this or to run the check on another system.
