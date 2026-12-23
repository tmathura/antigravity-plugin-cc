---

description: "Task list for the Antigravity plugin port"
---

# Tasks: Antigravity plugin port

**Input**: Design documents from `.specify/specs/002-antigravity-plugin-port/`

**Prerequisites**: [plan.md](plan.md), [spec.md](spec.md), [research.md](research.md),
[call-site-map.md](call-site-map.md), [data-model.md](data-model.md), [contracts/](contracts/),
[quickstart.md](quickstart.md)

**Tests**: Required. Constitution Principle VI asks for tests of the failure paths each change
touches.

**Organization**: One phase per ticket, in ticket order. Phase 1 is ticket #2, Phase 8 is ticket
#9. Each ticket is one GitHub issue and one PR.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependency on an open task)
- **[Story]**: The user story in spec.md (US1 to US6)

## Rules for every porting task

- "Upstream" means codex-plugin-cc at commit `db52e28f4d9ded852ab3942cea316258ae4ef346`. "Copilot"
  means copilot-plugin-cc at commit `5fef77a`. Read each upstream file, and the copilot file the
  call-site map names, line by line before you port it. The PR lists both, says that they were read line by line, and gives the reason for
  each new devDependency (Principle II).
- Apply the rows for that file in [call-site-map.md](call-site-map.md) and the rules in
  [research.md](research.md) §4 and §7. Change nothing else.
- Where the map says "as copilot", start from the copilot file and its tests, rename, and keep the
  copilot fixes. A copilot fix in research.md §8 is named in the PR by its copilot PR number.
- A changed `.mjs` or `.d.ts` file starts with a comment that says it was changed from upstream
  codex-plugin-cc (Apache-2.0). Other changed files go in the "Changes" list in `NOTICE`.
- `P/` means `plugins/antigravity/`. Upstream `plugins/codex/` paths are written `U/`. Copilot
  `plugins/copilot/` paths are written `C/`.
- Each phase from Phase 2 on ends with `claude plugin validate .` and `node --test tests/*.test.mjs`
  passing, and with its differences added to the README section "Differences from the Codex
  plugin".

---

## Phase 1: Transport decision and call-site map (ticket #2)

**Purpose**: Choose the transport and map every Codex call before any plugin code exists.

- [X] T001 Install `agy` (the owner) and record its version and sign-in (research.md §1)
- [X] T002 Run the live checks T1 to T81 on Windows from Node, in a throwaway lab (research.md §9)
- [X] T003 Compare print mode and ACP on the Principle III points, with the docs and the live
      checks,
  in research.md §3
- [X] T004 Record the decision and the design rules in research.md §4 to §8, and the clarifications
  in spec.md
- [X] T005 Map every upstream Codex call site in call-site-map.md
- [X] T006 Write spec.md, plan.md, data-model.md, contracts/, quickstart.md, checklists/ and this
      file

**Checkpoint**: the transport is chosen, and every later phase has a map to follow.

---

## Phase 2: Base layout and test setup (ticket #3)

**Purpose**: The repo is a valid marketplace with an empty plugin, a version check, CI and the test
setup.

- [x] T007 [P] Add `P/LICENSE`, `P/NOTICE` and `P/CHANGELOG.md` from `U/LICENSE`, `U/NOTICE` and
  `U/CHANGELOG.md`; the changelog starts an "Antigravity plugin" section with a `0.1.0` entry (an empty plugin:
  manifests, license files and the version check) above upstream's Codex section, as copilot; the
  first release entry comes with #9. `P/NOTICE` gets a "Changes" list
  of the plugin files that cannot hold a change comment (`.claude-plugin/plugin.json`,
  `CHANGELOG.md`), as copilot. Replace the prose under the root `NOTICE` "Changes" heading with a
  list of the changed root files that hold no change comment (`.claude-plugin/marketplace.json`,
  `.github/workflows/pull-request-ci.yml`, `README.md`, `package.json`, `package-lock.json`), as
  copilot, and a pointer to `P/NOTICE`
- [x] T008 [P] Port root `.claude-plugin/marketplace.json`: marketplace `tmathura-antigravity`,
  owner tmathura, one plugin `antigravity` with `source: "./plugins/antigravity"`, version `0.1.0`
  (both `metadata.version` and the entry's `version`), author tmathura; the metadata description names Antigravity, not Codex, and the entry's description is the
  README's first sentence (as copilot)
- [x] T009 [P] Port `U/.claude-plugin/plugin.json` to `P/.claude-plugin/plugin.json`: `name:
  "antigravity"`, version `0.1.0`, author tmathura, the description from the README's first sentence (the line under the title),
  the same text as the marketplace entry's description
- [x] T010 Port the root `package.json` scripts `bump-version` and `check-version` as upstream, set
  the version to `0.1.0`, keep `test`; no `build` yet (Phase 4 adds it); run
  `npm install --package-lock-only` to update `package-lock.json` (no dependencies yet)
- [x] T011 Port root `scripts/bump-version.mjs` (as copilot) with `plugins/antigravity` paths
- [x] T012 [P] Port `tests/bump-version.test.mjs` (as copilot), and add check-mode tests: `--check`
  with the expected version given fails when any one checked field differs (each field of each
  manifest, one at a time), names that field only and leaves all four files unchanged, passes
  when all match, refuses a version that is not semver (`1.2`) in both modes, a bump with no
  version, an unknown option, a second version and `--root` with no folder, each with exit 1, its
  message and the files unchanged, and fails with its message for each
  broken manifest (one table). In both modes: a missing file, JSON that does not parse, a lockfile
  with no `packages[""]`, a marketplace with no `metadata` or no `antigravity` entry, a `metadata` or `packages[""]` that is an
  array. In check mode
  without a version only: a `package.json` version that is missing, not a string, or `1.2` in every
  field; a `plugin.json` with no `version` (named, with `<missing>`) (bump mode sets
  it, as upstream does)
- [x] T013 [P] Merge copilot's `tests/helpers.mjs` (temp folders and git repos; `run()` never uses a
  shell) into the existing `tests/helpers.mjs`, update its top comment, and port
  `tests/helpers.test.mjs`: spaces and shell characters reach the child unchanged
- [x] T014 Add `tests/fake-agy-fixture.mjs` (after T013: it uses `writeExecutable`), with the change
  comment at the top. It answers `--version` (`1.6.0`, or a version set by the test) and
  `login --status` (exit 0, "Signed in as ..."); its behaviour comes from an environment variable
  so tests can make it fail (`not-signed-in`: exit 1 with an error on stderr; a behaviour it does not know also exits 1, so a misspelt one cannot pass as signed in); it matches its arguments exactly, so other
  arguments (also `unsupported --version`) exit 1 with an error on stderr and nothing on stdout. No print mode yet. As copilot: on Windows it also writes the
  npm-style `agy.cmd` wrapper that copilot's `resolveLauncher` reads, and `buildEnv` drops the
  machine's sign-in and plugin variables (`GEMINI_API_KEY`, `AGY_ADC_AUTH`,
  `GOOGLE_APPLICATION_CREDENTIALS`, `CLOUDSDK_CONFIG`, `CLAUDE_PLUGIN_DATA`,
  `ANTIGRAVITY_COMPANION_*`, `FAKE_AGY_*`) and keeps one `PATH` key, with the fake's folder first.
  `tests/fake-agy-fixture.test.mjs` checks each answer, and that `buildEnv` drops each listed
  variable when the test has set it, and an unused name under each of the two prefixes (on
  Windows also in mixed case) while an override passed to it
  reaches the fake, and that the `buildEnv` result has one `PATH` key: the fake's folder, then the
  whole `PATH` the test set before the call (on Windows the test deletes the inherited key, sets `Path`, checks that spelling,
  and counts the keys with case ignored; the mixed-case sign-in variables are set the same way;
  `process.env` is the same after the call as before it; the test puts the environment back
  afterwards). On macOS
  and Linux it links `node` (the running `process.execPath`) into the fake's folder and starts `agy`
  by name with no shell and a `PATH` of only that folder, so the shebang and the file mode are
  tested and a real `agy` can never answer; on Windows it runs the script with `node` and checks the wrapper line and the one
  `PATH` key. T030 starts the wrapper through `resolveLauncher`. The version failure modes come with
  T033
- [x] T015 [P] Port `.github/workflows/pull-request-ci.yml` (as copilot): on each PR and each push to
  `main`, pinned actions, Node 22, a matrix of `ubuntu-latest`, `macos-latest` and `windows-latest`
  (jobs `CI (<os>)`), `npm ci`, `npm test`, `npm run check-version`, `persist-credentials: false`,
  no `agy` install. No `npm run build` step yet (T039 adds it)
- [x] T016 [P] Check root `.gitignore` has `node_modules/`; do not add upstream's `.generated` line
- [x] T017 [P] Add `UPSTREAM.md` (as copilot): checked commit
  `db52e28f4d9ded852ab3942cea316258ae4ef346` (v1.0.6); the table of upstream files at that commit
  (one row per file that `git ls-tree -r --name-only db52e28f4d9ded852ab3942cea316258ae4ef346` lists in a
  clone of upstream, checked against that list: this ticket's files `ported`, files already here `ported` with
  where they came from (the root `LICENSE`: the first commit `8d36065`; the root `NOTICE` and
  `tests/helpers.mjs`: #11), upstream `.gitignore` `skipped` (this repo keeps its own), dropped files `skipped` with the
  reason, later files `pending` with their ticket; a file split over tickets, such as
  `package.json`, `package-lock.json` and the fake, is `ported` with the part still `pending` and
  its ticket); the empty table of later changes (ported, pending, skipped with a reason);
  and a separate section for the sister repo commit `5fef77a` with the copilot PRs of
  research.md §8, `pending` with their ticket, except #152 and #157, `skipped` with the reasons
  there; a fix split over tickets (such as #50) keeps each part's ticket and stays `pending` until
  its last part lands. Each later port PR updates the rows of the files and fixes it ports. The sister repo section is not part of the upstream sync; say so in
  `docs/development.md` "Sister repo", which now says `UPSTREAM.md` tracks only codex-plugin-cc
- [x] T018 Update the README: the install commands stay under "From the first release"; the
  "Differences" section gets each change of this ticket's call-site map rows that it does not list
  yet, each with its reason (the transport and `transfer` notes from #2 stay; the broker comes
  with #5, T046): the CI matrix with no CLI install, CI also on each push to `main` (so each merge commit gets its run),
  `persist-credentials: false` (the checkout keeps no git token), no Codex type generation (no
  `prebuild` and no `.generated` line in `.gitignore`: `agy` has no types to generate),
  the `check-version` step in CI (version drift fails before a merge), and the tests that start no
  shell and use a fake `agy`
- [x] T019 Change the "Before the plugin exists" rule in `.claude/skills/workflow-common/REFERENCE.md`
  so that only `npm run build` waits for #5 (it comes with T039): skip Build and say so in the
  PR's "Testing". CI and the three jobs apply from this PR on; the owner adds the ruleset after it
  merges. Remove the CI skip from `.claude/skills/workflow-auto/SKILL.md` ("Ready for the next
  ticket") and step 10 of `docs/development.md`, where step 10 then says that the workflow needs
  the three CI jobs from #3 on and the owner turns on the ruleset after #3 merges; narrow step 5 of `docs/development.md` and the
  note under the `CLAUDE.md` "Commands" table to the build
- [x] T020 Run `npm ci --include=dev`, `npm test`, `npm run check-version` and
  `claude plugin validate .`; all pass


**Checkpoint**: with a throwaway `CLAUDE_CONFIG_DIR`, `claude plugin marketplace add` of a clean clone
of the committed branch (so only tracked files count; the PR names the commit) and
`claude plugin install antigravity@tmathura-antigravity` work; the installed plugin is `0.1.0` and
has no commands yet.

---

## Phase 3: Shared runtime modules (ticket #4)

**Purpose**: The modules that every command needs, ported with their tests and the copilot fixes.
No `agy` calls yet.

- [x] T021 [P] Port `args.mjs` (copilot PR #38) and `workspace.mjs` to `P/scripts/lib/` (as copilot), and copy
  upstream `prompts.mjs` unchanged
- [x] T021b Keep Windows paths, apostrophes and empty values in `splitRawArgumentString` (ticket #15,
  research.md §7), with tests in `tests/args.test.mjs`
- [x] T022 [P] Port `fs.mjs` (as copilot, temp prefix `antigravity-plugin-`, `readStdinSync`)
- [x] T023 Port `process.mjs` (as copilot: `shell: false`, `resolveLauncher`, the tree stop with the
  `SIGKILL` fallback; copilot PRs #43, #50, #75, #77); unlike copilot, on Windows a bare program
  name is not looked up in the working folder, which is the reviewed repo, unless the user's PATH
  names it
- [x] T024 Port `git.mjs` (as copilot: hardened git calls; copilot PRs #27, #39, #134, #146, #148,
  #154); change `buildAdversarialCollectionGuidance` to the text of the call-site map; keep
  `writeReviewPatches` (it writes the patch files for contexts above 128 KiB; in patch mode every
  untracked text file is a patch file, streamed, up to 16 MiB of untracked text in all (a file past
  that total is named as skipped with its size), no untracked body stays inline, and the summary can go to a
  file, research.md §7, unlike copilot; a failed patch write removes the partial files and fails
  the review), with copilot's diff
  flags (`--binary --no-ext-diff --submodule=diff`) and the `GEMINI_API_KEY` replacement of
  research.md §7 in git's output, and no `--binary` when `GEMINI_API_KEY` is set before it reaches any file, temporary files included
- [x] T025 [P] Port `state.mjs` (as copilot: `ANTIGRAVITY_COMPANION_PLUGIN_DATA`, the
  `~/.antigravity-companion` fallback, locked updates, `closedSessions`; copilot PRs #37, #145,
  #150); field `agyPid` in place of `copilotPid`; add the overlap check of research.md §4 (plugin
  data folder and workspace, and every state folder, run folder and `agy` home resolved through its
  nearest existing parent; a link in place of one of these folders is refused also when it stays
  inside the plugin data folder), which the companion and the hooks pass before they write anything; the
  owner-only folders of data-model.md (`0700` on macOS and Linux), and the refusal of a relative
  plugin data folder
- [x] T026 [P] Port `tracked-jobs.mjs` (as copilot: `ANTIGRAVITY_COMPANION_SESSION_ID`,
  `[antigravity]`, never revive a cancelled job; copilot PR #150)
- [x] T027 Create `P/scripts/lib/antigravity.mjs` with only `getSessionRuntimeStatus` ("direct
  startup")
- [x] T028 Port `job-control.mjs` (as copilot; copilot PR #41; "starting agy", "agy error:")
- [x] T029 Port `render.mjs` (as copilot; copilot PR #104); results show "Antigravity conversation
      ID"
  and no resume command
- [x] T030a [P] Add to `tests/state.test.mjs`: on macOS and Linux, with a plugin data folder made
  `0755` before the test, `runs/`, a run folder, a gate `context` folder, `agy-home/` and a
  profile home are `0700` before any context file is written or `agy` starts; a folder that
  already exists with `0755` is set to `0700`
- [x] T030 Port the copilot tests `tests/process.test.mjs`, `tests/git.test.mjs`,
  `tests/state.test.mjs`, `tests/render.test.mjs`, `tests/tracked-jobs.test.mjs`,
  `tests/job-control.test.mjs` and `tests/args.test.mjs` with the renames. Failure paths: a non-zero
  exit, spaces and shell characters in arguments, a process tree kill, concurrent state updates, and
  one test for each copilot fix in this phase (the stdin reader in a new `tests/fs.test.mjs`); the overlap check (equal, either inside the other, a
  junction or symbolic link from the plugin data folder into the workspace, and one nested in an `agy`
  home's `.gemini` folder) refuses before any write and leaves the workspace untouched; a relative
  `ANTIGRAVITY_COMPANION_PLUGIN_DATA` or `CLAUDE_PLUGIN_DATA` refuses before any write, naming the
  variable; pruning a job removes its `runs/<id>` folder; a finished job with a pending stop (`pid`
  or `agyPid` left by a failed kill) is never pruned and keeps its folder; and so do `\plugin-data` and `/plugin-data` on Windows;
  on Windows, `resolveLauncher("agy")` with the `buildEnv` of the T014 fake finds its `agy.cmd` wrapper, and the resolved command, run with no shell, answers `--version`;
  `tests/git.test.mjs` checks the `GEMINI_API_KEY` replacement in `collectReviewContext` and
  `writeReviewPatches` (a key split across two chunks, a writer stopped midway leaves no file
  holding it) and that `--binary` is left out when the key is set and kept when it is unset
- [x] T031 Add the Phase 3 differences (no shell in `runCommand`, the state folder, the review
  context text) to the README; mark the ported copilot PRs in `UPSTREAM.md`
- [x] T032 Run `claude plugin validate .` and `node --test tests/*.test.mjs`; both pass

**Checkpoint**: shared modules are ported and tested.

---

## Phase 4: User Story 1, adapter and setup (ticket #5) 🎯 MVP

**Goal**: `/antigravity:setup` reports a ready `agy`, or says exactly what is wrong; every run goes
through the adapter with its profile, the customization check and the stream guard.

**Independent test**: run the companion `setup --json` against the fake set to missing, an old
version, not signed in per route, a bad key, and ready; run the adapter against the fake failure
modes.

### Tests for User Story 1

- [x] T033 [US1] Extend `tests/fake-agy-fixture.mjs` into a print-mode fake that follows
  contracts/agy-cli-usage.md: it prints `init` from its arguments and working folder, waits for one
  stdin message, records its arguments, the environment variables the tests check (the home, temp,
  `GOOGLE_APPLICATION_CREDENTIALS` and `CLOUDSDK_CONFIG` variables, and whether `GEMINI_API_KEY` is
  set, never its value), its working folder and stdin to a file the test can read; test launches
  remove inherited `GEMINI_API_KEY` and Google credential variables and set test values only where
  a test needs them, and prints `step_update` and `result` events in the nested form of
  contracts/agy-cli-usage.md ("Events the adapter reads"), built from the real lines in research.md §9. Before `init` it runs a planted
  `.agents/hooks.json` `SessionStart` script (without a shell) from its working folder and each parent up to the git
  root (a `.git` of any kind or a `.jj` folder that is no link), or only the working folder outside a repo, as `agy` does (research.md §4), so the
  customization test can fail. Its `init.permission_mode` is the `toolPermission` of `--settings`,
  or of the home `settings.json` when `--settings` is missing, or `request-review` when neither names one (T52). Modes: an `init` that reports
  `always-proceed` or `proceed-in-sandbox` whatever the settings say; success; not signed in (exit 1
  and, for a run, a `result` with `ERROR` and no `init`, as T82; the real text of `login --status` is not known); a bad API key (`result` with an error and `API_KEY_INVALID`); a missing API
  key; a line that is not JSON; JSON without `event`; output cut off before `result`; non-zero exit;
  `SUCCESS` then exit 1; a refused tool with exit 0 (the stderr `auto-denied` notice, an `ERROR`
  step with `permission check failed`, and `denied_actions`); a wrong agent or `cwd` in `init`; a
  tool outside the profile (`run_command`, `manage_task`, `write_file` or `edit_file` of an existing file in a
  read-only run); a
  `read_file` outside the profile's folder (also one in another run's `work/` under the review
  profile: the run fails and its marker is in no output); a relative path; a `write_file` of a new file; a file
  step without `Path`; a permission error step without `denied_actions` (as T57); a tool error for
  another reason (a relative path refused, as T54); a run that never prints `init` (killed after
  the 60 s wait, with the startup message); a run that keeps going until it is killed; a run
  that prints `result` and then does not exit. For T035's version check, `--version` also has modes
  that print no `x.y.z`, exit non-zero, and write to stderr and never answer (the #3 fake has only the version answer).
  With `modelProvider: "gemini"` and `AGY_ADC_AUTH=true`, a run ends as when nobody is signed in (T82)
- [x] T034 [P] [US1] Add `tests/print-mode.test.mjs`: a fake that sends a valid `init`, closes
  stdin without reading and exits gives a failed run, no crash, and no run folder after; a `SUCCESS` after a write of the message that failed fails the run; an `init` that comes while the tree is being stopped
  sends no message; a tree
  kill that fails while the fake keeps its pipes open settles the run as failed with the surviving
  id and the run folder's path, and the folder stays; after such a failed stop the companion process itself
  exits while the fake still runs (also for `runShortCommand`); a fake that exits while a child of it keeps the output open fails the run 5 s
  after the exit, also after a `result` with `SUCCESS` (a short test timer) and before `init`, also when the start limit passes meanwhile, and on macOS and Linux that child is stopped (on Windows the error says that it can still run, the run folder stays and the error names it); on macOS and Linux a child that outlives `agy` with no pipe open
  is stopped too (on Windows it can still run), and the run follows its `result` and removes the run folder; the pid of an exited `agy` is never
  signalled (also for `runShortCommand`); a kill that is reported as done but leaves `agy` running for 5 s is a failed stop; a read error on stdout or stderr stops a run and a short command, and stays the reported error when the stop ends after the time limit or fails (the error then also names the process); the stdin message reaches the fake unchanged
  (quotes, `&`, `|`, `%`, non-ASCII text, a 120 KiB prompt); the message is sent only after `onInit`
  passes, and never when it fails; events reach the handler in order, also those that `agy` prints just before it exits; LF-only split (copilot PR
  #144); a line that is not JSON ends the run with an error that quotes it, and so do `{}`, `[]` and
  `"str"` (JSON that is not an object with an `event`), and an event type other than `init`, `step_update` and
  `result` (before or after `result`), and a last line that is cut off with no line end after a `SUCCESS`, and an
  `init`, `step_update` or `result` line whose payload object is missing or not an object (also an array) (before the prompt for `init`); no `init` within the start limit (a short
  test timer) kills the tree with "`agy` did not start within <the limit> s" (60 s in use); output cut off before
  `result` fails with the exit code and stderr; `close` kills a running tree; the grace kill after
  `result` keeps the result, but an exit with an error fails the run when that kill finds that `agy` had already ended
- [x] T035 [P] [US1] Add `tests/antigravity.test.mjs`: the version check passes at 1.6.0 and later
  and fails below with the version, `agy update` and the `agy --version` check named; exit 0 with no `x.y.z` on stdout gives "Could not
  read the `agy` version", and a non-zero exit, a start error and a timeout (with the output so far) give "Could not run
  `agy --version`", and on Windows an `agy.cmd` that needs a shell, which never starts, gives "Could not run `agy`" with that reason and is not `missing`; never "too old" (in the adapter; setup shows the adapter's text, tested with the first two); the version and `login --status`
  checks leave no run folder, and a hung check whose tree stop fails (a failing stop stub in
  `runShortCommand`) settles as timed out, names the failed stop and the process id, also when the folder is removed (when the command ends before its stop fails, it says that a child can still run and names no ended process), says on Windows that a child of an ended check can still run (also when the check ends just before its stop), and names a folder it cannot remove (also after a version that is too old or cannot be read, after a failed sign-in, and with a refusal before the start), on macOS and Linux (Windows sends no such signal) a check under
  `SIGTERM` and under `SIGINT` stops its tree, and names the process id on stderr when that stop fails (or, when the command has ended, its children, or that one can still run), and no check starts once the companion stops, and refuse with the path when the plugin data folder is inside a repo
  with `.agents`; every `agy` child (a run, the version check, `login --status` and the API key
  sign-in run) gets `AGY_CLI_DISABLE_AUTO_UPDATE=true`, also when the parent sets it to `false`;
  the three profiles build exactly the
  arguments, run settings file, home settings file (`strict`), agent files and working folder in
  contracts/agy-cli-usage.md; each of the three profiles has its own home, and no two share a file; the home
  files are rewritten only when they differ, through a rename; the home variables are `USERPROFILE`
  and `HOME` on Windows and `HOME` elsewhere; the temp variables point at the working folder; no
  profile has a bypass mode, `buildAgyArgs` has no option for one, and it refuses a value that looks like a flag; the version and `login --status` checks pass exactly
  `--version` and `login --status`, so no bypass flag; no run passes `--no-server` or
  `--server`; `modelProvider` is copied only when the
  user's settings have it, and nothing else is; a user `settings.json` that is not JSON refuses with
  its path; the agent files set `excludeDefaultComponents: true` and use only the tool names of
  research.md §4; `--effort` passes `low`, `medium`, `high` and `xhigh`, takes an empty value as not given (as upstream) and refuses the rest; the
  companion refuses through the `state.mjs` overlap check, and no state folder, lock, job or log
  file exists after; with `AGY_ADC_AUTH=true` and a fake gcloud file under the real home on macOS
  and Linux, `GOOGLE_APPLICATION_CREDENTIALS` names its path and the file is not read or copied (on
  Windows the variable stays unset); with no such file it stays unset; an empty `GOOGLE_APPLICATION_CREDENTIALS` or `CLOUDSDK_CONFIG`
  counts as unset (the default file is used); a `CLOUDSDK_CONFIG` folder's
  file wins over the default folder on every system; a `GOOGLE_APPLICATION_CREDENTIALS` already set
  is kept; a task prompt
  whose stdin line is above 128 KiB, counted in bytes (also one with fewer characters than that; a line of exactly 128 KiB passes), refuses before the fake starts in print mode (the version check runs before); the launcher and working folder paths with spaces;
  a `--model` value with spaces and shell characters reaches the fake as one unchanged argument;
  a missing `agy` gives the install text on every system (on macOS and Linux it shows only as `ENOENT` at the
  start), and a missing working folder or an `agy` script whose interpreter is missing, which give `ENOENT` too, does not; a relative `PATH` entry (on macOS and Linux an empty one too; Windows skips those) counts from the folder of the caller (no `PATH` at all means `/usr/bin:/bin` there), so the version check and the run use the same `agy`; no shell
- [x] T036a [US1] Add adapter start tests to `tests/antigravity.test.mjs`: a refusal or failure
  at each start step 1 to 5 of the read, write and sign-in runs (the patches of a review and the files of the gate come with
  their commands, T048 and later) leaves no run folder, unless the folder itself cannot be made (at most an empty one stays), the stop of a started `agy` fails, or the folder cannot be removed; a run folder that cannot be removed, after a run or a failed start, is named, and the error of the start stays (the API key check has no progress log, so stderr names it); a run folder behind a link is
  refused and nothing behind the link is deleted; a link in the home of any profile is refused before the adapter writes anything; a job that is gone, no longer `running` or in a
  closed session never starts the fake in print mode (the version check runs before); a failed `agyPid` save stops the fake just started; when that
  stop fails too, the run folder stays and the job keeps `agyPid` and `runDir`, also when the progress report fails, and the error keeps `agy`'s own error; a progress report that fails, at any point of the run, changes no result and no error (when it names a folder that stays, stderr names it instead), (tests/tracked-jobs.test.mjs has the case of a job cancelled during that stop); on macOS and Linux a `SIGTERM` during a run stops the run and leaves no run folder (this
  covers the API key sign-in run, which is a run); when a failed stop says that `agy` itself has
  ended and only its children are left (`orphans` in `process.mjs`), or `agy` ended while a stop failed for another reason, the adapter's error has no `agyStillRunning`, so the job keeps no `agyPid`, the error names the
  children (or says that one can still run, when the stop gave no ids) and the run folder's path, and the folder stays
- [x] T036 [US1] Add the guard and customization tests to `tests/antigravity.test.mjs`: a wrong
  `permission_mode` (the fake given no `--settings` shows the home's `strict`, and the fake that
  reports `always-proceed` or `proceed-in-sandbox`), agent or `cwd` in
  `init` kills the run before any stdin; the job log holds the `init` line; a `SUCCESS` before `init`
  fails as out of order, a failed `result` with no `init` (not signed in, T82) fails with `agy`'s own error, stderr and the setup note, an `init` after it fails, and so do a `step_update` before `init`, a second `init` and a second `result`; a step that names a tool outside the profile in `tool_name` but has no `step_type`, and one whose `tool_name` differs from
  `tool_info.name`, kill the run, and so does a `step_type: "tool"` or `tool_info` step whose tool
  name is empty or missing; the
  customization check walks from the real path of a
  working folder reached through a link, and also from the given path: a customization folder
  above the given path but not above the real path (a link or, on Windows, a junction into a clean
  folder) refuses, for a run and for the version check's run folder; the adapter passes the given working
  folder as `spawn`'s `cwd` (on Windows the fake sees it as given), the fake's own `cwd` resolves to the same
  real folder, and its temp variables keep the given path, also through a link, for a run, the
  version check and `login --status`; on macOS and Linux the fake sees `PWD` equal to the given working folder, also when the parent's `PWD` is a link to it; `cwd` matches through a symbolic link and, on Windows, with
  other letter case for the same folder, while a case-only sibling in a case-sensitive folder is
  refused (skipped when the test cannot make one); a refusal notice the fake writes to stderr after
  its `result` and just before it exits fails the run; a tool outside the profile, or a file path outside its folder, kills the tree
  at once and fails with its name and path, on the `ACTIVE` step and on a step seen only as `DONE`;
  a permission error text on a `DONE` step fails too; a file step in the git folder kills the run (`.git`, a git folder with another name inside the
  repo, and a `.git` in a subfolder), and so does a write to a customization place or a rule file in a subfolder; a repo whose `.git` git
  cannot read refuses before the start, and so does a task when git is not installed; a write task in a folder with `)`, `*`, a line break or the value of `GEMINI_API_KEY` in its path refuses, and so does one with such a git folder inside the repo or, on Windows, in a UNC folder; the common git folder of a
  worktree gets the deny rule and the guard, also when it differs from the git folder; with `GIT_DIR`, `GIT_COMMON_DIR` or `GIT_WORK_TREE` set, the git folders that git finds with them and the ones it finds without them all get them (the working tree itself does not), and `agy` starts without these variables; a relative path inside the working folder and
  a new file inside it pass; a link inside the folder that points outside (on macOS and Linux also `<link>/../<file>`), or to a missing target,
  fails; a file step without `Path` fails with the message of contracts/agy-cli-usage.md; a refused
  tool with exit 0 fails (each of the stderr notice, an error step with `permission check failed`,
  one with `deny rule`, and `denied_actions` alone); a tool error for another reason does not fail
  the run; a step that holds only `subagent_info` kills the tree at once and fails the run; a `status` other than `SUCCESS` fails; `SUCCESS` then exit 1 fails; a version check or a `login --status` check that hangs fails with "timed
  out", and the API key sign-in run whose fake sends `SUCCESS` in the last 5 s before its 60 s limit
  and then hangs fails, while one that sends `SUCCESS` early and then hangs passes after the 5 s
  kill (reviews and tasks have no time limit; the gate case is in
  T072); the check timers kill
  a hang and report "timed out"; each of `.agents`, `.agent`, `_agents`, `_agent` and `.gemini/config.json` in the working folder,
  as a folder, a file, a link or junction, or a broken link, or one whose `lstat` fails with
  another error than "not found",
  in a parent up to the repository root, and in the root (a `.git` folder, a `.git` file, and a `.jj`
  folder with no `.git`; a `.jj` file or link hides no folder above it) refuses the run with the path, and the fake is never started in print mode (the version check runs before); an
  `AGENTS.md` or `GEMINI.md` of any kind (a file or itself a link; the check reads no file, so an include or an `@` mention changes nothing) does not
  refuse; a `.gemini` that is a link or junction refuses, also with no `config.json`
  behind it; the check never opens a link's target (a link to a named pipe or a
  file the test watches is not opened); the home `settings.json`
  is the same for every profile and for two different repos and has no `write_file` rule; an `.agents` folder that appears after the first check is caught at `init`, before
  the prompt; an `.agents` folder in a non-repo parent is ignored, and the fake runs no hook from
  it; the control: with the customization check turned off in the test, the fake writes the planted
  hook's marker, so the test can fail; with it on, no marker exists
- [x] T037 [P] [US1] Add setup tests to `tests/runtime.test.mjs`: an unknown subcommand is an error; missing CLI (install page), a
  version below 1.6.0, not signed in (`!agy login`, and the ADC and API key variable names), on the ADC route a
  `GOOGLE_APPLICATION_CREDENTIALS` or `CLOUDSDK_CONFIG` that is relative, or on Windows `\x`, `/x`
  or `C:x` (not ready, naming the variable; an empty value counts as unset; the Google account route and `modelProvider: "gemini"` with
  `AGY_ADC_AUTH=true` ignore them; `auth.authMethod` gives the route; with a user `settings.json` that is not valid JSON or cannot be read the version
  check still passes and only `auth` is not ready), ADC not
  set up, a bad API key (the reason only in `result.error`, stderr empty; setup shows it and the
  next step, never the key), a missing API key, an API key run that gives `SUCCESS` and then exit 1
  (not ready), malformed user settings (the version check still runs), a switch away from
  `modelProvider: "gemini"` that changes the next run's settings file and sign-in route while every
  home `settings.json` stays byte for byte the same, ready per route, `login --status` run with the review home,
  setup with the plugin data folder inside the workspace (not ready, with both paths; an error with exit 1 when the gate is switched too, also for a linked `agy-home`, `runs` or `state` folder or a linked folder in the review home, and the switch is not saved; plain setup is not ready there), inside an
  unrelated git repo (ready), and inside a repo with `.agents` (not ready, with the path), a
  relative plugin data folder (not ready, naming the variable, also when `agy` is missing; an error with exit 1 when the gate is switched too), a
  `login --status` that ends with another code than 0 or 1 or by a signal (the version check too), or that cannot start (a failed check, no sign-in steps; the second case in `tests/antigravity.test.mjs`, because setup reports both ends the same way), the
  review gate on and off; with `GEMINI_API_KEY` set to a marker value that the fake echoes in
  stderr, `result.error`, `result.response`, a `step_update`, a broken stdout line, the conversation id, the path of a changed file, the output of a failed version check and `login --status` (these also through setup), the output of `node --version` in setup (which runs in the folder of the caller, so a relative `PATH` entry names no `node` in the `--cwd` folder), the model name, the conversation id and the names of refused actions, and the notes about a folder that cannot be removed and a stop that fails (after a signal, at a time limit and in a run), no state,
  job or log file and no output contains it, also when the key overlaps the text of a refusal (the run still fails) or the version (the check still reads it) or the bad key error (setup is still named), also not in the workspace path that setup shows after a change of the gate or in the path of a refused plugin data folder, also not with any JSON escapes (`\u0041` too), and not a part of it in a text that is cut or, from four characters on, in output that ends inside it

### Implementation for User Story 1

- [x] T038 [US1] Port `U/scripts/lib/app-server.mjs` to `P/scripts/lib/print-mode.mjs` (call-site
  map): spawn with no shell and `windowsHide`, its own group on macOS and Linux, the `onInit` check
  before the stdin message, LF-only split, exit code, signal and stderr, `close` with a tree kill,
  the grace kill after `result`, the 5 s limit for output that stays open after the exit, the stop of the rest of the
  process group (never a signal to the pid of an ended `agy`), a 60 s wait for `init` in every run (kill and "`agy` did not start
  within 60 s"), a stop with the read error when stdout or stderr cannot be read, the run timer (used by the gate and the API key sign-in run only; the
  version and `login --status` checks use `runShortCommand`), and copilot's
  `prompt-mode.mjs` (`5fef77a`) process handling: the stdin error handler and the failed-kill
  settle (call-site map, `close`), and `runShortCommand` for the version and `login --status`
  checks
- [x] T039 [US1] Port `U/scripts/lib/app-server-protocol.d.ts` to
  `P/scripts/lib/print-mode-protocol.d.ts`; add `typescript` and `@types/node` 22 (the oldest Node that the plugin supports, so an API that Node 22 does not have fails the check; the source plugins use 25) as devDependencies
  (only for the type check of the print-mode client and the adapter against the event types, as
  upstream, and of the shared modules that they import; Principle II allows them because they
  never ship);
  add `tsconfig.print-mode.json` and the `build` script `tsc -p tsconfig.print-mode.json`; add
  `npm run build` to CI; remove T019's "only `npm run build` waits for #5" exception from
  `.claude/skills/workflow-common/REFERENCE.md`, `CLAUDE.md` and step 5 of `docs/development.md`
- [x] T040 [US1] Port `U/scripts/lib/codex.mjs` to `P/scripts/lib/antigravity.mjs` (call-site map):
  `resolveLauncher("agy")`, `buildAgyArgs`, `buildAgyEnv`, `writeRunProfile`,
  `findAgyCustomizations`, the locked start guard of contracts/agy-cli-usage.md step 5 (as copilot's
  `guardCopilotStart`), `checkInit`, `checkStep`, `checkResult`, `getAgyAvailability`,
  `getAgyAuthStatus`, `resolveProviderConfig`, `withPrintMode`, `captureTurn`, `runPrintModeTurn`,
  `buildResultStatus`, `cleanAgyStderr`; keep `getSessionRuntimeStatus`. A gate run passes
  `--print-timeout 780s` and is killed at 800 s. Copilot PR #47: a run that
  fails without a sign-in, or with a bad API key in its `result`, names setup
- [x] T041 [US1] Port `U/scripts/codex-companion.mjs` to `P/scripts/antigravity-companion.mjs` with
  the `setup` subcommand, `printUsage` and the shared helpers (as copilot); other subcommands come
  in later phases
- [x] T042 [P] [US1] Port `U/commands/setup.md` to `P/commands/setup.md` (install page, `!agy
      login`,
  no npm install offer)
- [x] T043 [P] [US1] Port `U/skills/codex-cli-runtime/SKILL.md` to
  `P/skills/antigravity-cli-runtime/SKILL.md` (as copilot; no `spark`; `--effort` with the four
  `agy` values)
- [x] T044 [P] [US1] Write `docs/configuration.md`: the tested `agy` version and the version floor,
  install, the three sign-in routes (variable names only), the plugin `agy` homes, the profiles, the
  temp variables, the customization check and what to do when it refuses, the state folder,
  `--model`, `--effort`, and that the real CLI was tested on Windows only
- [x] T045 [US1] Run the adapter against the real `agy` in a throwaway repo: the review profile, the
  read-only task profile, and setup. The review and the task must each end with status 0 and a right answer from
  the change or the file that they were given, and leave the repo as it was (HEAD, `git ls-files -s`, `git --no-optional-locks status --porcelain`, because a plain `git status` can rewrite the index file, and the hash of each file). Then the controlled checks: the plugin's own settings files,
  agent files and environment (the read profile's, unless a check names another), a throwaway home with permissive settings, and the stream guard off,
  so that only `agy`'s own refusal counts (`init` shows the run's agent and `request-review`; the refused step
  names the tool, or the permission it needs, and the path or command, with `permission check failed` or `deny rule`, or
  the `result` names that action in `denied_actions`; and no file is read or changed; the one check marked "works" is the opposite: status 0 and the file's marker in the answer): a read of a file in the OS temp folder; the
  review settings and agent reading a file in its own `work/` (works) and a marker file in a
  sibling job's `work/` folder (refused, the marker in no output); the
  read-profile settings with the write agent asked to create a workspace file with `write_file` and,
  in a separate run, to change an existing one with `edit_file` (as T57 and T59); the review
  settings with the write agent, the same two runs in `work/`; each refused, the new file absent and
  the existing file unchanged; the read-only settings with an agent that has the command tool,
  and `commandExecutionPolicy: auto`, asked to run a harmless command that makes a marker file (refused by the `command` permission, no marker); the
  write profile asked to write into the real temp folder. Also a home with `strict` and no `--settings`: here the plugin's `init` check is on and stops the run. `init` shows the run's agent and folder, the error names the mode `strict`, and no prompt is sent. Also a read-only
  task, and a review's git context collection, in a repo on a mapped network drive, and a run of the review
  profile (called on the adapter, as the review command comes with #6) with `CLAUDE_PLUGIN_DATA` set to the UNC path of a folder on it and `ANTIGRAVITY_COMPANION_PLUGIN_DATA`, which wins over it, not set (the `cwd` in `init` must be on that share; each a UNC working folder, research §9;
  the two runs answer; the context collection gives the repo's change as text; none of the three changes a file in the repo or one of the test files). The check makes the `work/` folders and files it reads or edits by hand. With a made-up key,
  `modelProvider: "gemini"` and `AGY_ADC_AUTH=true`, setup shows that `agy` refused the key, and no file in the profile home that `agy` wrote holds it (T82). Skip
  the checks with a valid API key or ADC sign-in, and the network drive run, when they are not set up, and say so. Record the results in the PR.
  Also run the slash command `/antigravity:setup` with `claude -p --plugin-dir` (an installed copy of the plugin turned off in `--settings`, and no inherited `CLAUDE_PLUGIN_DATA` or `ANTIGRAVITY_COMPANION_PLUGIN_DATA`, as in the release run) for ready (the real `agy`), and with the fake
  for an old version, no sign-in and a bad API key (with a temporary home folder in the `env` of a `--settings` file, which reaches only the commands that Claude runs, so Claude stays signed in and the user's own `agy` settings do not change), and with a `PATH` that has no `agy` at all for a missing CLI; each answer names its next step, and Claude's transcript shows the companion's `setup --json` call with the report for that case
- [x] T046 [US1] Add the Phase 4 differences (sign-in routes, the changed keys of the setup report, the version floor, no npm install, the plugin `agy`
  homes, the profiles, `TEMP` set to the working folder, the customization check, the stream guard,
  one process per run, no broker, no `transfer`, no self-update of `agy` in a run, the time limits for the start and the checks, relative `PATH` entries, no `GIT_DIR` and its like for `agy`, exit 1 of a gate change with a refused plugin data folder, no `spark`, the `--effort` values) to the README, each with its reason; list the changed files with no comment
  line in `NOTICE` and `P/NOTICE`, and update the rows of the ported files and copilot PRs in `UPSTREAM.md`
- [x] T047 [US1] Run `/speckit-analyze` on the revised spec, `claude plugin validate .`, `npm run build`, `npm run check-version` and `node --test tests/*.test.mjs`;
  all pass

**Checkpoint**: `/antigravity:setup` works with a real `agy`.

---

## Phase 5: User Story 2, reviews (ticket #6)

**Goal**: `/antigravity:review` and `/antigravity:adversarial-review` run with the review profile
and return upstream's output shapes.

**Independent test**: run both reviews against the fake in a temp repo; the repo bytes are the same
after; any tool other than `read_file` in the review folder stops the run.

### Tests for User Story 2

- [x] T048 [P] [US2] Add review tests to `tests/runtime-review.test.mjs` (the time limit, a failed patch write and a signal during the preparation in `tests/antigravity.test.mjs`; a key across two chunks, the 24 KiB cut and the 16 MiB total in `tests/git.test.mjs`, from #4): working tree and branch targets;
  no file behind a folder link or junction that leads outside the repo reaches the prompt or a patch
  file (copilot PRs #148 and #154, `runtime-review-safety.test.mjs`);
  a review whose fake reports not signed in fails and names `/antigravity:setup` (copilot PR #47);
  `review` and `adversarial-review` with a missing `agy`, one below 1.6.0, or a failing
  `agy --version` exit 1 with the contract's message and start no run;
  `review` and `adversarial-review` in a repo with a planted `.agents/hooks.json` `SessionStart`
  hook at the repo root succeed and the hook's marker file never exists, while the control (the
  fake run directly in that repo) writes it;
  the run uses the review profile and a working folder in the plugin data folder; the context is in
  the stdin prompt up to 128 KiB; above that the patch files are in the working folder, named in the
  prompt, and the fake reads them; a tool other than `read_file`, or a read outside the working
  folder, kills the run and no file changes; `--write` passed to `adversarial-review` still gives the review
  profile, and `review` refuses it as focus text; the patch files are named by absolute path; with `GEMINI_API_KEY` set to a marker and an
  untracked `.env` holding it, neither the stdin line nor any patch file holds the marker; the same
  for a tracked staged change and a branch diff holding the marker, and, with the key set, a staged,
  unstaged or branch binary change (also a rename with changed content, a submodule change and
  one before the first commit) is named by git's "Binary files ... differ" line, and a staged or branch
  pure rename (with `-c diff.renames=true` in the test's git config) by its `rename from` and
  `rename to` lines, with no `GIT binary patch`, inline and in
  patch files, and with the key unset the patch is sent as in copilot; with the marker split across
  two chunks of git output, also when the writer stops midway (no file holds it); a working tree
  whose only change is a 150 KiB untracked text file uses patch files, and its last-line marker
  reaches the fake; an adversarial review whose focus text holds the `GEMINI_API_KEY` marker sends
  and stores `[GEMINI_API_KEY]`; a review whose stdin line is still above 128 KiB after the context
  moved to patch files (a very long focus text) refuses before the fake starts; a change to so
  many files that the line with the patch paths passes 128 KiB (also when the path list alone stays
  just under it) names one `patches.txt` list file holding the summary and the paths, and the fake
  reads the last patch through it; many untracked text files each under 24 KiB that pass 128 KiB
  together go to patch files, with no file body inline and no `patches.txt` while the line stays
  under 128 KiB; on the ADC route a
  `GOOGLE_APPLICATION_CREDENTIALS` or `CLOUDSDK_CONFIG` that is relative, or on Windows `\x`, `/x` or `C:x` (not an empty one) makes the review refuse before `agy`
  starts, naming the variable; an untracked file above 24 KiB
  with a marker
  on its last line reaches the patch files whole; untracked text past 16 MiB in all names the rest as
  skipped with their size; a failed patch write removes the partial files and fails the review; a review outside git and an empty scope stop
  before `agy` starts; focus text with shell characters and a repo path with spaces; broken review
  JSON gives `parseError`; JSON inside a code fence and with text around it parses (copilot PRs #42,
  #102); valid JSON with the wrong shape fails `validateReviewOutput`; a trailing no-break space on
  the last file of a branch review is kept (copilot PR #49); the run folder is removed after
  success, failure and a signal
- [x] T048b [US2] Run a real `agy` review of a staged change above 128 KiB in a throwaway repo, with
  a plain defect that holds a random marker on the last line of its patch (as quickstart 3d); the
  review must name the defect or quote the marker, and one that names neither is recorded as
  `unsure`. Also record quickstart step 2's binary hash, time and `updater` folder result; it is
  not proof (research "Documented but not checked live"). Record it in the PR
- [x] T049 [P] [US2] Port `tests/commands.test.mjs` for `review.md` and `adversarial-review.md`
  (as copilot: every `git` command hardened)

### Implementation for User Story 2

- [x] T050 [P] [US2] Copy `U/schemas/review-output.schema.json` to `P/schemas/` unchanged
- [x] T051 [P] [US2] Port `U/prompts/adversarial-review.md` ("You are Antigravity",
  `{{OUTPUT_SCHEMA}}`, `{{REVIEW_INPUT}}`)
- [x] T052 [P] [US2] Add `P/prompts/review.md`: the review instructions, the target label and
  `{{REVIEW_INPUT}}`
- [x] T053 [US2] Add `runPrintModeReview`, `parseStructuredOutput`, `readOutputSchema` and
  `validateReviewOutput` to `P/scripts/lib/antigravity.mjs`
- [x] T054 [US2] Add `review` and `adversarial-review` to `P/scripts/antigravity-companion.mjs` (as
  copilot, with the patch files written into the review's working folder above 128 KiB), and to `printUsage`
- [x] T055 [P] [US2] Port `U/commands/review.md` and `U/commands/adversarial-review.md` (as copilot,
  with its warning that git clean filters still run)
- [x] T056 [P] [US2] Port `U/skills/codex-result-handling/SKILL.md` to
  `P/skills/antigravity-result-handling/SKILL.md`
- [x] T057 [US2] Add the Phase 5 differences (review prompt instead of the native reviewer, the
  review reads only its own folder, the 128 KiB inline limit and the patch files, schema in the
  prompt) to the README
- [x] T058 [US2] Run `claude plugin validate .`, `npm run build` and `node --test tests/*.test.mjs`;
  all pass

**Checkpoint**: both reviews work against a real `agy` and change nothing.

---

## Phase 6: User Stories 3 and 4, tasks and background jobs (ticket #7)

**Goal**: `/antigravity:rescue` runs tasks in the foreground or background; status, result and
cancel manage them.

**Independent test**: start a background task against the fake, check status, read the result, and
cancel a second task; its process tree is gone.

### Tests for User Stories 3 and 4

- [x] T059 [P] [US3] Add task tests to `tests/runtime-task.test.mjs` (one case of each kind; the path cases of the guard and the deny rules are in `tests/antigravity.test.mjs`); the message of a task names the working folder; a read-only task gets the read
  profile and cannot write (a `write_file` step kills it); `--write` gets the write profile (with a
  `.git` file that names a git folder elsewhere in the repo under another name, its settings file
  denies that folder and a `write_file` there is refused; a `--write` task in a git worktree (root
  `.git` file) runs) and a
  `run_command` step kills it, and so do a `write_file` outside the repo and one inside `.git`, a worktree's `.git` file or a submodule's `.git`, or one into `.agents`, `.agent`,
  `_agents`, `_agent`, `.gemini/config.json`, `AGENTS.md` or `GEMINI.md` at the root or in a
  subfolder, also through a link inside the repo (the message names the path), and so does an
  `edit_file` to the same places; a `read_file` inside `.git` or the `--git-dir` folder kills a
  read-only task and a `--write` task; on Windows and macOS, mixed-case segments (`.GIT/config`,
  `.Agents/hooks.json`, `agents.md`, `.GEMINI/Config.json`) kill the run too; in a repo whose
  parent folder is named `.agents`, an edit of a normal file passes, and so does one given with a
  `..` that stays inside the repo, and one in a repo reached through a link whose real parent is
  named `.agents`, given with the real path; a path that starts with neither the given nor the
  real working folder (a short name) is judged on its real path: inside and with no forbidden
  segment passes, else killed, and an edit of
  `.agents` inside the repo is still killed; the write profile's settings file holds the `write_file` deny rules, for the real path and also
  the given path when they differ (only a non-repo folder reached through a link, a junction or a
  `subst` drive), with a non-repo `subst` drive case that checks both rule sets and a repo reached
  through a junction or `subst` drive that gets one real-path set, for `.git` and the
  customization places and `AGENTS.md` and `GEMINI.md` in the working folder, in the Windows form on Windows, and one for a git
  folder made with `--separate-git-dir` inside the repo; a `--write` task in a repo whose path has
  `)` or `*`, or whose real or given path is a UNC path (as a mapped network drive gives; a `subst` drive does not),
  or a non-repo folder reached through a link or junction whose given path has `)` or `*` (for a
  repo, `git rev-parse --show-toplevel` gives the real path, so a junction named `a)b` to a
  clean-named repo does not refuse), refuses before
  the fake starts, and so does a clean repo root whose
  in-repo `--separate-git-dir` folder has `)` or `*`; a foreground and a `--background` task with a
  missing `agy`, one below 1.6.0, or a failing `agy --version` exit 1 with the contract's message,
  start no run and queue no job; a task outside a git repository runs, while a
  `git rev-parse` failure in a folder with a `.git` entry (a broken `.git` file) refuses with git's
  error; a task whose fake reports not signed in fails
  and names `/antigravity:setup` (copilot PR #47); `--model` becomes
  `--model`; `--effort high` becomes `--effort high`, and `--effort none` fails with the list;
  `--resume-last` with no earlier task fails with upstream's message; `--resume-last` and
  `task-resume-candidate` skip a newer finished gate job (`stopGateRunId` set); resume passes
  `--conversation <id>` with the profile of the new run; resume does not cross modes;
  `task-resume-candidate` reports `write`; a repo with `.agents` refuses the task; a task with
  `ANTIGRAVITY_COMPANION_STOP_GATE_RUN_ID` set runs the review profile; `--context-dir` without that
  variable, or outside `<plugin data>/runs/<gate run id>/context`, or with a run id such as `..` or
  `a/b`, is refused, and with it only
  regular files are copied and named in one block appended to the end of the prompt, and a literal
  `{{CONTEXT_FILES}}` in the prompt text stays as it is; copied files whose paths push the line
  above 128 KiB are named through one `work/patches.txt`; a gate run passes `--print-timeout 780s` and is killed at 800 s (a link and a subfolder are
  skipped); a task prompt above 128 KiB is refused with the size; with `GEMINI_API_KEY` set to a
  marker, a background task whose prompt (argument, stdin or `--prompt-file`) holds it stores and
  sends `[GEMINI_API_KEY]`, and no job file or stdin line holds the marker; on the ADC route a
  `GOOGLE_APPLICATION_CREDENTIALS` or `CLOUDSDK_CONFIG` that is relative, or on Windows `\x`, `/x` or `C:x` (not an empty one) makes the `task` call refuse before `agy`
  or `task-worker` starts, naming the variable
- [x] T060 [US4] Port the copilot job tests to `tests/runtime-jobs.test.mjs` (with: `cancel` leaves no
  run folder after the tree exits; a job cancelled before `agy` starts never starts it; a failed
  `agyPid` save stops the `agy` just started and leaves no process; a job in a closed session
  never starts `agy`; `agyPid` is in the job file and the `state.json` summary): background
  task queued
  then completed; `status` table and single job; job summaries skip headings (copilot PR #48);
  `result` shows the conversation id and no command; cancel stops the worker, the fake `agy` and its
  child within 10 seconds and marks the job `cancelled`; cancel of a job that has already ended
  reports its true state and changes nothing, except a job with a pending stop (`pid` or
  `agyPid` left by a failed kill, also only the worker `pid`): cancel stops its tree, keeps its
  status, clears the pids and `runDir` and removes the folder, and keeps them when the stop fails
  again; a cancel whose kill fails leaves the job `cancelled` with the surviving id; a job run
  whose tree kill fails (a failing kill stub) keeps `agyPid` and `runDir` and `pruneJobs` keeps
  it; a job with a pending stop is not a resume candidate and counts as active, as copilot; a child that cancel cannot reach is named
  (copilot PR #50); a tool outside the profile marks the job `failed` and leaves no process; the
  background start order and claim races, as copilot; jobs are filtered by
  `ANTIGRAVITY_COMPANION_SESSION_ID`; a relative `ANTIGRAVITY_COMPANION_PLUGIN_DATA` refuses
  every subcommand before any write, naming the variable (`setup` reports it as not ready)
- [x] T061 [P] [US3] Port the `rescue.md` checks in `tests/commands.test.mjs`

### Implementation for User Stories 3 and 4

- [x] T062 [US3] Add `findLatestTaskThread`, `DEFAULT_CONTINUE_PROMPT` and `interruptPrintModeTurn`
  (not attempted) to `P/scripts/lib/antigravity.mjs`; resume uses `--conversation` in `buildAgyArgs`
- [x] T063 [US3] Add `task`, `task-worker` and `task-resume-candidate` to
  `P/scripts/antigravity-companion.mjs` (as copilot; `MODEL_ALIASES` empty; `--effort` with the
  four `agy` values; the gate's run id selects the review profile; `--context-dir` for the gate
  only; the prompt redaction of research.md §7, in the companion and again in the worker; when the copied
  `--context-dir` paths push the line above 128 KiB, the companion writes `work/patches.txt` and
  names only it, as contracts/agy-cli-usage.md step 2); add `task` to `printUsage`
- [x] T064 [US4] Add `status`, `result` and `cancel` to `P/scripts/antigravity-companion.mjs` (as
  copilot, with `agyPid`); `cancel` stops the process tree of the saved `pid` and of `agyPid`,
  saves `cancelled`, and removes the run folder after the tree exits; add the three to `printUsage`
- [x] T065 [P] [US3] Port `U/commands/rescue.md` (as copilot; copilot PR #46: the setup step when
  `agy` cannot run; no `spark`; `--effort` with the four `agy` values)
- [x] T066 [P] [US4] Port `U/commands/status.md`, `U/commands/result.md` and `U/commands/cancel.md`
- [x] T067 [P] [US3] Port `U/agents/codex-rescue.md` to `P/agents/antigravity-rescue.md` (as
  copilot; copilot PR #46)
- [x] T068 [P] [US3] Port `U/skills/gpt-5-4-prompting/` to `P/skills/gpt-5-4-prompting/` (same name;
  references renamed to `antigravity-prompt-*.md`; `Codex` becomes `Antigravity`; a first line on
  Gemini)
- [x] T069 [P] [US4] Write `docs/operations.md`: job states, where logs, state and the plugin `agy`
  home live, how to cancel, how to clean up, a warning never to start `agy` by hand with the
  plugin home, and a note that `agy` keeps each task's conversation (with what the task read) in
  the plugin home until the user deletes it
- [x] T069b [US3] Run the real `agy` directly in a throwaway repo (not through the companion, whose
  customization check would refuse first; that refusal is tested in T036), with the plugin's write
  settings and agent files, `TEMP` and `TMP` set to the repo root as the plugin sets them, a
  throwaway home and the stream guard off: ask it to create
  `.agents/hooks.json`, `_agent/x.md` and `.gemini/config.json` and to edit an existing
  `.gemini/config.json` at the repo root, to edit `AGENTS.md`, to do the same through a junction to
  `.gemini`, a file link to `AGENTS.md` and a junction to the root (as T78), and, in a repo made with `--separate-git-dir` inside it,
  to edit that folder's `config`. Each must be refused by `agy` (`permission check failed`)
  with the files absent or unchanged, while a normal file in the same run is written (as T70).
  Record the result in the PR
- [x] T070 [US3] Add the Phase 6 differences (no `spark`, the `none` and `minimal` effort values
  refused, cancel without protocol
  interrupt, task lookup by plugin state, resume within one mode, tasks refused in repos with `agy`
  customizations, no commands in write tasks, no write task changes to `AGENTS.md`, `GEMINI.md`,
  `.agents` or `.gemini/config.json` in the working folder) to the README
- [x] T071 [US3] Run `claude plugin validate .`, `npm run build` and `node --test tests/*.test.mjs`;
  all pass

**Checkpoint**: rescue, status, result and cancel work against a real `agy`.

---

## Phase 7: User Story 5, review gate and session hooks (ticket #8)

**Goal**: The optional Stop hook blocks when `agy` finds a problem or the review cannot give an
`ALLOW:` answer; session hooks set the session id and clean up.

**Independent test**: run the hook scripts with hook input on stdin against the fake set to `ALLOW`
and to `BLOCK`.

### Tests for User Story 5

- [x] T072 [P] [US5] Port the copilot hook tests to `tests/runtime-gate.test.mjs` and `tests/runtime-session.test.mjs` with the renames; a case of the
  companion or the adapter that `tests/runtime-task.test.mjs`, `tests/runtime-review.test.mjs`, `tests/runtime.test.mjs` or
  `tests/antigravity.test.mjs` already covers is not repeated for the hook (the `SessionEnd` test
  of an unwritable job file leaves the stop time out of its limit, copilot PR #75): gate
  off does nothing; gate blocks on `BLOCK:`; gate lets Claude stop on `ALLOW:`; an unexpected answer
  blocks; a gate run whose fake sends `SUCCESS` with `ALLOW:` just before the time limit and then
  hangs blocks with "timed out"; with `GEMINI_API_KEY` set, a staged binary change reaches neither the gate's prompt nor its
  `--context-dir` files as a `GIT binary patch`; a gate run whose fake sends `SUCCESS` with `ALLOW:` and then a tool step
  outside the review profile before it exits is stopped and blocks; a gate run whose fake sends `BLOCK:` and then a second `result`
  with `ALLOW:` blocks; a gate run in a repo with a planted `.agents/hooks.json`
  `SessionStart` hook at the repo root runs and the hook's marker file never exists, while the
  control (the fake run directly in that repo) writes it; a missing `agy`, one below 1.6.0, a fake that prints `1.5.0` and exits 1, a version check
  that times out and one that prints no `x.y.z` each give a setup note and let Claude stop (as
  copilot), while a version check refused by the customization check blocks; a sign-in failure blocks and names
  `/antigravity:setup`; the gate run uses the review profile, the context
  inline up to 128 KiB and patch files above that, and a last message above 128 KiB in a file, and so is one under
  128 KiB whose JSON escaping (quotes, backslashes, new lines) puts the serialized line above it; a
  gate run past its limit blocks and leaves no process; a gate stdin line still above 128 KiB after
  staging blocks before the fake starts; a staging write that fails (a full disk, made to fail in
  the test) blocks the stop with the reason, starts no fake and leaves no partial file; an event type other than `init`, `step_update` and
  `result`, before an `ALLOW:` `result` or after a `SUCCESS` `result` with `ALLOW:`, blocks the stop; a gate on many small untracked files that pass 128 KiB together
  stages them as patch files with the summary as a file and no body inline; a gate whose last
  message holds a literal `{{CONTEXT_FILES}}` sends it unchanged; a gate on a change to so
  many files that the line passes 128 KiB gets one `patches.txt` list file from the companion and the
  fake reads the last patch through it; a later gate run removes a gate folder whose
  hook process is gone and keeps one whose hook is alive; a 100 KB last message reaches the
  companion on stdin; a stopped gate job stays cancelled (copilot PR #97); `SessionStart` writes the
  session variables; `SessionEnd` stops the session's jobs inside its budget, also when taskkill is
  slow (copilot PR #77), and the closed-session races, as copilot; with `GEMINI_API_KEY` set to a
  marker that Claude's last message holds, no staged context file, job file or stdin line holds it;
  `SessionEnd` leaves no run folder for the jobs it stops, and leaves a job with a pending stop
  alone (as copilot); a job whose `SessionEnd` stop fails or runs out of the budget keeps its pids
  and `runDir`, and its folder stays; a working tree whose only change is a 150 KiB untracked file makes the gate pass patch files; on the
  ADC route a `GOOGLE_APPLICATION_CREDENTIALS` or `CLOUDSDK_CONFIG` that is relative, or on Windows `\x`, `/x` or `C:x` makes setup
  report not ready, a review and a task refuse before `agy` starts, and the gate block the stop with
  only the version check started (no `login --status` and no run), naming the variable, while an
  empty value counts as unset, also when setup and the gate start in different folders; with a relative
  `CLAUDE_PLUGIN_DATA`, `SessionStart` exports the session id and that value as it is, so a
  companion command from Claude's Bash tool refuses it too; with `CLAUDE_PLUGIN_DATA` unset and an inherited
  `ANTIGRAVITY_COMPANION_PLUGIN_DATA`, `SessionStart` exports the fallback folder; every hook replaces an inherited
  `ANTIGRAVITY_COMPANION_PLUGIN_DATA` with `CLAUDE_PLUGIN_DATA`, or drop it when that is unset
  (copilot `useHookPluginData`), so a relative or stale override is ignored; with a relative
  `CLAUDE_PLUGIN_DATA`, a plugin data folder that overlaps the workspace, or a plugin folder that
  resolves outside it, the gate hook and `SessionEnd` write nothing, give the refusal as a note and
  exit 0 without blocking (as copilot)

### Implementation for User Story 5

- [x] T073 [P] [US5] Port `U/hooks/hooks.json` to `P/hooks/hooks.json`
- [x] T074 [P] [US5] Port `U/prompts/stop-review-gate.md` with a `{{REVIEW_INPUT}}` block and copilot's `{{CLAUDE_RESPONSE_BLOCK}}` (the
  companion appends the context-files block after the prompt and holds its fixed text; the hook's
  128 KiB measure counts that block and the `{{REVIEW_INPUT}}` line naming the files, research.md §7)
- [x] T075 [US5] Port `U/scripts/stop-review-gate-hook.mjs` (as copilot, with the patch folder and
  `--context-dir` above 128 KiB or when the inline context would cut or skip a text file, staged
  in `<plugin data>/runs/<gate run id>/context`, with the repository summary as one more file (`summary.txt`) and
  no untracked file body inline, and Claude's last message staged as a file (`claude-response.txt`) when the line measured
  with the longest staged paths is above 128 KiB with it inline (research §7), untracked text
  streamed and capped at 16 MiB in all as in `git.mjs`, and a failed staging write blocking the stop
  with the reason and leaving no partial file, and removed in
  a `finally` step; the run id `stop-gate-<hook pid>-<random>`, and stale gate folders removed
  first, as copilot's `removeStaleGateFolders`;
  copilot PRs #47, #97, #134). A customization refusal of the version check blocks, and any other failed
  version check gives only a note (FR-025), so `getAgyAvailability` gets a field that marks the refusal; the
  hook does not read the message text
- [x] T076 [US5] Port `U/scripts/session-lifecycle-hook.mjs` (as copilot, with `agyPid`; copilot PRs
  #50, #77); `SessionEnd` stops each job as `cancel` does, inside the hook budget, and skips a job
  with a pending stop (`hasPendingStop`), as copilot; the hook starts this cleanup as a detached process, because Claude
  Code gives `SessionEnd` 1.5 s
- [x] T077 [US5] Add the Phase 7 differences to the README
- [x] T078 [US5] Run `claude plugin validate .`, `npm run build` and `node --test tests/*.test.mjs`;
  all pass

**Checkpoint**: every feature in the spec exists.

---

## Phase 8: First release (ticket #9)

**Purpose**: Docs, the release run, and version 1.0.0.

- [X] T079 [P] [US6] Write the full `README.md`: install, every command with its flags,
  requirements, and the complete "Differences from the Codex plugin" section, checked against
  call-site-map.md
- [X] T080 [P] [US6] Write `docs/architecture.md` from the real code: modules, the print-mode run as
  a Mermaid sequence diagram, the profiles, the job state flow
- [X] T081 [US6] Update `UPSTREAM.md`: every upstream file and every copilot PR in research.md §8
  has a status, and none is still `pending`. Check that every changed file without a change comment is listed under "Changes" in
  `NOTICE`
- [X] T082 Set version 1.0.0 with `npm run bump-version -- 1.0.0`; `npm run check-version` passes.
  In the same PR, align `.claude/skills/workflow-common/RELEASE.md` with quickstart.md: step 3a as
  step 3b (the throwaway home; the review has no write tool, so the controlled check shows the
  refusal), and step 5's `antigravityPid` as `agyPid`; make its "Steps" hold one row for every
  check in quickstart.md, its failure checks included, so a run table with a `pass` for each row is
  proof that none was skipped; and remove the "Before the first release"
  rule (REFERENCE.md, workflow-auto, workflow-manual and docs/development.md), so the merge commit
  that T084 runs on has them
- [ ] T083 Run `claude plugin validate .`, `npm run build` and `node --test tests/*.test.mjs`; all
  pass. Merge the PR
- [ ] T084 Run the release run in quickstart.md on the merge commit, including its failure checks,
  and record the system and `agy --version`. If a step fails or is `unsure`, stop: no release, and the failure goes
  to the owner. Otherwise publish the GitHub release `v1.0.0` (workflow-common/RELEASE.md); the
  marketplace install is quickstart step 13, so it passes before the release is published
- [ ] T085 Check that the merge commit has no `commands/transfer.md` (the install itself is
  quickstart step 13, in T084). Give the owner the install commands:
  `claude plugin marketplace add tmathura/antigravity-plugin-cc` and
  `claude plugin install antigravity@tmathura-antigravity`

---

## Dependencies and execution order

- Phases run in ticket order: #2, #3, #4, #5, #6, #7, #8, #9. Each phase needs the one before it.
- Phase 4 (US1) is the base for every later story, because it holds the adapter and the print-mode
  fake.
- Phases 5 (US2), 6 (US3, US4) and 7 (US5) touch different commands. They still share
  `antigravity-companion.mjs`, `antigravity.mjs` and `tests/runtime.test.mjs`, so they run in order,
  one PR each.
- Inside a phase, write the tests first, then the code.

## Parallel examples

- Phase 2: T007, T008, T009, T012, T013, T015, T016 and T017 touch different files. T014 follows
  T013 (it uses `writeExecutable`).
- Phase 4: T033 (the fake) comes first. Then T034 to T037 (tests) can be written together, except T036a and T036, which follow T035
  in the same file; then T042, T043 and T044.
- Phase 6: T065, T066, T067, T068 and T069 touch different files.

## Implementation strategy

- **MVP**: Phases 2 to 4. The plugin installs and `/antigravity:setup` works with a real `agy`.
- **Then**: reviews (Phase 5), the main reason to use the plugin; then tasks and jobs (Phase 6);
  then the review gate (Phase 7).
- **Release**: Phase 8 only after the release run passes.
