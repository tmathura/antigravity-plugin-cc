# Feature Specification: Antigravity plugin port

**Feature Branch**: set by the ticket workflow for each ticket

**Created**: 2026-12-18

**Status**: Draft

**Input**: User description: "Port OpenAI's codex-plugin-cc (Apache-2.0, baseline v1.0.6, commit
db52e28f4d9ded852ab3942cea316258ae4ef346) to a Claude Code plugin named "antigravity" that lets
Claude hand code reviews and coding tasks to the Google Antigravity CLI (`agy`). The repo is also
its own plugin marketplace. Keep the port as close to upstream as possible, and learn from the
sister repo tmathura/copilot-plugin-cc. Features: review, adversarial-review, rescue
(--background, --write, --model), status, result, cancel, setup, the antigravity-rescue subagent
and the optional Stop-hook review gate. The first ticket chooses the `agy` transport (print mode
or ACP), decides whether transfer can be ported, and maps every Codex call site to its `agy`
match."

## Clarifications

### Session 2026-12-18

The owner started a workflow-auto run and asked Claude to decide with its own recommendations. Each
decision below is listed under "To verify" in the run report, so the owner can check it.

- Q: Which transport? → A: Print mode with stream-JSON input and output (`agy --input-format
  stream-json --output-format stream-json ...`, with no `-p`). ACP's only extra control is the approval of
  commands and file changes. Every read-only profile already denies those by rule. For the write
  profile, ACP would let the plugin check each file change's path before it runs; print mode relies
  on `agy`'s own check before each file tool and on the guard after it, and that trade-off is listed
  under "To verify". ACP also loads repo customizations the same way (research.md §3, §7).
- Q: How is a read-only run made read-only? → A: Four layers. A plugin-owned `agy` home per profile,
  so the user's settings, hooks and agents never apply. A custom agent per profile with a `tools`
  list, and full `--settings` per run (`accept-edits`, `request-review`, deny rules, no outside
  access). `TEMP` and `TMP` (or `TMPDIR`) set to the run's working
  folder, because `agy` lets file tools reach the folder `TEMP` names (T41 to T61). A stream guard that kills the run at a wrong
  `init`, a tool outside the profile or a file path outside its folder (research.md §4).
- Q: How does the plugin check that `agy` took its rules before the prompt? → A: The home
  `settings.json` says `toolPermission: "strict"` and `--settings` says `request-review`. `init`
  shows `request-review` only when `--settings` took (T34). `init` must also name the profile's
  agent, which exists only in the plugin's home, and the run's working folder. Then the
  customization check runs again. Only then is the prompt sent (research.md §4).
- Q: What can a review read? → A: Only the folder the plugin writes for it. A review runs in a
  plugin-owned folder, outside the repo and outside the OS temp folder, with an agent that can only
  `read_file`. Its context goes in the prompt up to 128 KiB; above that the plugin writes the patch
  files into that folder. The repo's `agy` customizations never load during a review (research.md
  §4, §7, T16).
- Q: What happens to tasks in a repo with `.agents/`? → A: Every run checks its working folder and
  each parent up to the repository root (or only the working folder outside a repo) for a customization
  folder (`.agents`, `.agent`, `_agents`, `_agent`) or `.gemini/config.json`, and refuses to run when it finds one. `agy` loads those files with no
  documented off switch (research.md §4, T5, T6, T24, T35).
- Q: How is the version checked? → A: `agy --version` (documented on the ACP page). Versions below
  1.6.0, the tested version, are refused with the update command (research.md §6).
- Q: How is sign-in checked? → A: With `modelProvider: "gemini"` in the user's settings: the key
  must be set, then one tiny review-profile run must give `SUCCESS`. With `AGY_ADC_AUTH=true` or the
  Google account: `agy login --status` (research.md §5).
- Q: Can `transfer` be ported? → A: No. `agy` has no documented way to import a Claude Code
  transcript. It is dropped (research.md §7).
- Q: Is `--effort` supported? → A: Yes, for `low`, `medium`, `high` and `xhigh`, which `agy`
  documents. Upstream's `none` and `minimal` give an error that lists the accepted values
  (research.md §7).
- Q: How does a refused tool fail a run? → A: A run passes only with `status: "SUCCESS"`, exit 0 (or
  the plugin's own 5 s kill after `result`; a kill at a time limit fails), exactly one `result`,
  and no refusal signal. `denied_actions`, `state: "ERROR"`,
  a `permission check failed` error and the stderr `auto-denied` notice are not all documented, so
  they can only fail a run, never pass one (research.md §4).

### Changed in the plan review, 2026-12-18

Codex, Copilot and `/speckit-analyze` reviewed the first plan. These answers changed. The code
review rounds of the branch (newest first) come before the plan review rounds:

Code review round 4 (same day): a version check that fails in the review gate gives only a note,
as copilot's `buildSetupNote` does for every failed check; only a customization refusal and a
sign-in or run failure block (this replaces the blocking cases of rounds 2 and 3). research.md §9
keeps one redacted real line of each event kind, because the lab files are deleted after the port.
A kill at a time limit fails a run also after `SUCCESS` (code review round 5: only the gate and
the checks have time limits, and research.md, the call-site map and the clarification say the
same); quickstart 3d puts a random marker in a plain defect on the patch's last line (round 5:
the review must name it, or the step is `unsure`); print-mode.mjs takes copilot's stdin error
handler and failed-kill settle (round 6: the run folder then stays and the message names it), a second `result` kills
the run (round 6; round 7: `captureTurn` reads to the process exit; a job whose kill failed keeps
`agyPid` and `runDir` until a later cancel; a cancel stays `cancelled`; a check names its leftover
folder; quickstart 6 expects copilot's background subagent, not a `task-…` line; round 8: as
copilot, `SessionEnd` skips a job with a pending stop, which counts `pid` or `agyPid`, and the
checks run through `runShortCommand`, not `runCommand`; round 9: `runShortCommand` comes in #5,
the run timer is the gate's and the API key sign-in run's, and the failed-kill row names the
`init` and sign-in limits; quickstart's throwaway home keeps the sign-in route; a gate test for a
tool step after `ALLOW:`; round 10: that sign-in check runs the companion's `setup`, not the slash
command; round 11: a binary file whose bytes hold the `GEMINI_API_KEY` value gets no patch, only a line
that names it; the Stop and `SessionEnd` hooks take copilot's `useHookPluginData`
(round 12: `SessionStart` too, and it exports the resulting folder; the round 11 byte check is
replaced: when `GEMINI_API_KEY` is set, git runs without `--binary`, which also covers renames,
converted files and submodules; the guard's as-given prefix falls back to the real one; round 13: every `agy` child gets
`AGY_CLI_DISABLE_AUTO_UPDATE=true`, as copilot's `--no-auto-update`; a path that starts with neither
prefix is judged on its real path, not killed; round 14: quickstart 2 checks the updater switch
and `agy update` live, and the pure-rename test is for staged and branch diffs; a relative
`GOOGLE_APPLICATION_CREDENTIALS` or `CLOUDSDK_CONFIG` is now refused, not made absolute, so setup and
the gate cannot pick different credentials; round 15: that refusal holds on the ADC route only,
covers every path that is not fully qualified, and blocks the gate; the updater check has a control
run; the "too old" text adds `agy --version` in the user's terminal; round 16: the control run is
dropped again (it could replace the binary under test, and with no newer build it shows nothing),
so the updater effect stays under "To verify"; the "too old" text asks the user to check the
version; an empty credential variable counts as unset; the run and gate tests cover the Windows
forms; round 17: the empty-value rule reaches the contract, call-site map and FR-012, and the
updater item moves to its own research group, "Documented but not checked live"; round 18: it
reaches FR-025, the gate rows and the setup contract too; a patch path list that alone passes
128 KiB goes into one `patches.txt` file; round 19: the list file is used whenever the line with
the paths is above 128 KiB, and the gate case moves to the gate tests in T072; `--no-server` stays unused (it is in the 1.6.0
launch post but not in the CLI docs, Principle III), and whether a run in the plugin home can attach
to a Remote Control in the user's home is listed under "To verify"; every
`agy` process starts in the real path the customization check walked, not through a link; round 20:
`agy` starts in the given folder again, since a real path turns a mapped drive into a UNC path, and
the customization check walks up from both the given and the real path; `patches.txt` also takes
the repository summary, and no untracked file body is inline in patch mode; on macOS and Linux `PWD` is set to the given
working folder; round 21: write-task deny rules are written for both the real and the given path
when they differ; the gate hook stages its summary as a file; many small untracked files go to patch
files without `patches.txt`; a `subst` drive gives no UNC path; an
undocumented event type ends the run; T036 checks the given `cwd` at the spawn call; the
`)`, `*` and UNC refusal also checks the given path; the gate moves Claude's last message to a file
whenever the serialized line is above 128 KiB; round 22: the given-path deny rules apply where git
keeps the given repo root, and the gate tests cover an unknown event before and after `result`; quickstart steps 2 and 3 check
the repo as RELEASE.md step 2 does, with every file's hash; the given-path rules also cover a link
to a non-repo folder on any system, and the companion's `patches.txt` for `--context-dir` is in
ticket #7's tasks; round 23: git resolves junctions and `subst` drives too (checked live), so the
given path differs from the real one only for a non-repo folder; the companion appends the gate's
context-files block to the end of the prompt instead of filling a `{{CONTEXT_FILES}}` line, so
Claude's message cannot collide with it; round 24: a repo on a mapped drive already gets a UNC
working folder from git, so the round 20 reason holds only outside a repo, and a read run in a UNC
folder is listed as not checked live; T045 and quickstart 3b try `write_file` and `edit_file` in
separate runs under both read profiles; round 25: only a read-only task runs in a UNC working folder,
since a review runs in `work/`, and quickstart 3b edits a `work/` file under the review settings; T045 and quickstart 3c check
that the review settings let `agy` read its own `work/` and refuse a sibling job's; round 26: a review
or gate run also gets a UNC working folder when the plugin data folder is on a network share, and
quickstart 3c says the own-folder read must return the text; untracked text in patch files is
streamed and capped at 16 MiB per run, a failed staging write blocks the gate, and T045 checks that
`agy` refuses a command under the read-only settings); the guard checks path
segments only below the working folder; the
marketplace install is checked before the release is published), a
`step_update` before `init` or a second `init` kills the run, and
reviews and tasks get tests for a missing or old `agy` (round 5); a `git rev-parse` failure inside a repository refuses the run; T040 and the
call-site map name the locked start guard; reviews and the gate get planted-hook tests.

Code review round 3 (same day): the event lines are nested (`{"event":"init","init":{...}}`), as
the live runs printed them, and the fake prints that form; RELEASE.md's steps get one row for every
quickstart check; the gate time limit row says the 840 s count starts at the hook's start; the
default gcloud folder lookup is for macOS and Linux only; more failure-path tests (sign-in on
reviews and tasks, ADC fallbacks, an in-repo git folder with `)` or `*`). The start guard follows copilot's `guardCopilotStart` in full (job
still `running`, session open, the pid in the job file and the `state.json` summary); the guard's
`.git` segment match ignores letter case on Windows and macOS in the contract too; an `lstat` error
other than "not found" refuses the customization check; FR-025 lists (replaced in round 4) an unreadable version and a
customization refusal of the version check as blocking.

Code review round 2 (same day): `agy` starts inside the locked state update that saves `agyPid`,
as copilot's `guardStart`, and a failed save stops it; the customization check refuses any entry
with a customization folder's name, links and junctions too; the `Stop` and `SessionEnd` hooks
give a state refusal as a note without blocking; research.md §4 cites constitution 2.0.0; new
test tasks for a permissive `init` mode, guard reads in `.git`, `edit_file` and mixed case, version
check failures, and resume skipping gate jobs. Rejected: the undocumented `Path` key (answered in
round 3, listed under "To verify").

Code review round 1 (same day): `pruneJobs` removes a job's `runs/<id>` folder, as copilot removes
its patch folder; the edits to RELEASE.md and the "Before the first release" rule moved from T084
to T082, so the merge commit that T084 runs on has them; T039 removes the "`npm run build` waits
for #5" rule; more failure-path tests in T034 to T036, T037, T048 and T072; the gate's state
file and time limit stay as copilot ("Accepted limits").

Constitution 2.0.0 (same day): owner decision. Principle IV now has copilot-plugin-cc's wording,
adapted for `agy`. It keeps the profiles, deny rules, `init` checks, stream guard and the refusal
of the customization folders and `.gemini/config.json`, and drops the rule that no run may read
outside the workspace. The design is unchanged; plan.md's Principle IV row cites the new wording.

`/speckit-analyze` after round 48 (same day): no CRITICAL issue. Fixed the wording of FR-002,
FR-038, the quickstart stop rule, the `[P]` markers, the Principle III row, the FR-017 checklist
note and a few unclear sentences.

Round 48, Copilot (same day): plan.md's Principle IV row names the rule-file limit and round 47;
research.md no longer says a later run refuses a written rule file.

Round 48 (same day): T069b runs `agy` directly with the plugin's write files, because the
companion's customization check would refuse first; T084 stops the release on an `unsure` step too;
FR-017 limits the read rule to the run's tools and points to the rule-file limit.

Round 47 (same day): owner decision. The plugin does not check rule file content, to match
copilot-plugin-cc, which never inspects its instruction files. Dropped: the checks on `AGENTS.md` and
`GEMINI.md` (links, inline includes, `@` mentions and their folder, case, length and decoy rules, and
rule files above the working folder). Kept: the refusal for customization folders and
`.gemini/config.json`, the write task deny rules for `AGENTS.md` and `GEMINI.md`, the `init` checks and
the stream guard. The risk is under "Accepted limits" (rule files). Findings about rule file
content are rejected with this reason. Rounds 39 and 43 to 46 below stay as history.

Round 46, Copilot (same day): only a file path made of letters, digits, `.`, `_`, `-` and
separators can let an `@` folder pass, so a decoy file such as `docs/)` cannot.

Round 46 (same day): the version check reads the output only after exit code 0; any other result
is a failed check that blocks the gate, not "too old". Quickstart step 10 starts from a clean test
repository and needs a `BLOCK:` that names the planted bug, as RELEASE.md step 6 does.

Round 45 (same day): a folder named by an `@` refuses unless a longer candidate of the same `@`
goes through it to a regular file, so `@docs/guide.md` passes and `(@docs/)` refuses (Copilot's
fail-closed form); a gate run removes staging folders left by a gate hook that is gone, as
copilot's `removeStaleGateFolders` does.

Round 44, Copilot (same day): an `@` in a rule file that names an existing folder refuses, because
no live check covered folder mentions and the folder could hold a link.

Round 44 (same day): on Windows a plugin data folder must be fully qualified (a drive or UNC
path); `\x` and `/x` refuse, because they depend on the current drive. Quickstart step 11 needs a
new gate job whose result starts with `ALLOW:`, as RELEASE.md step 7 does.

Round 43, Copilot (same day): the companion contract now says `SessionStart` checks nothing and
exports the value as it is; the `@` check counts `ENOTDIR` below a regular file and a too-long
segment as "not found", so ordinary text is not refused; the relative data folder refusal is in
FR-038, the agy contract, T025, T030 and T037.

Round 43 (same day): the `@` check in rule files decides inside or outside the working folder by an
exact comparison, so a path that differs only in letter case counts as outside and refuses.

Round 42, Copilot (same day): a `--write` task refuses when the repo root or an in-repo git folder
has `)` or `*` in its path or is a UNC path, because the deny rules are built from that path (round
37 had dropped this with the write walk). `SessionStart` exports a relative `CLAUDE_PLUGIN_DATA` as
it is, so the companion in Claude's Bash tool refuses it like the hooks do.

Round 42 (same day): the run's result is decided on the process's `close` event, after stdout
and stderr have ended, so a refusal notice still buffered is not missed. The `init.cwd` and tool
path checks use `fs.realpathSync.native` and compare exactly, so a case-sensitive folder on Windows
is not taken for its case-only sibling. The fake `agy` records only the environment variables the
tests check, never the `GEMINI_API_KEY` value, and test launches remove inherited credentials.

Round 41 (same day): a relative plugin data folder now refuses, naming the variable, because the
companion, the worker and each hook would resolve it against a different folder (this replaces the
round 40 fix that made it absolute in each process). Claude sets `CLAUDE_PLUGIN_DATA` as an absolute
path.

Round 40 (same day): a `step_update` with `subagent_info` (the documented report of a subagent
launch) kills `agy`'s process tree at once and fails the run.

Round 39 (same day): any `AGENTS.md` or `GEMINI.md` in a folder above the working folder, up to the
repository root, now refuses every run, setup's checks included: it is outside the workspace and
`agy` would open it. This covers a plugin data folder inside another repository and a task in a
subfolder of a `.jj` tree. The link, include and `@` checks apply to rule files in the working
folder (FR-032). data-model.md no longer promises the profile folder's ACL on Windows for a data
folder the user sets elsewhere: the plugin sets no ACL, and the folders get their parent's.

Round 38 (same day): removed text left over from round 37: the worker's second ADC check
(call-site map), and the setup test for a data folder inside a git repository (T037 now tests the
overlap only). The relative credential path tests moved to the ticket that adds each caller (T048
review, T059 task worker, T072 gate). Rejected: the undocumented `Path` key and the limits of
`init` (answered in round 3, listed under "To verify"), and secrets in `agy`'s own conversation
store (answered in round 16).

Round 37 (same day): owner decision. The plan now matches copilot-plugin-cc's safety level, plus
only the protections `agy` needs because it has no documented read-only mode (the profiles, the
plugin's homes, the deny rules, the `init` checks, the stream guard, `TEMP`, the customization
check). This supersedes the cancel, run-record, control-channel, write-walk, secret-redaction and
data-folder changes of rounds 13 to 36 below, which stay as history. The dropped items are in
"Accepted limits, same as copilot-plugin-cc"; reviewers should not raise them again.

- Reviews had no tools and the whole context inline up to 2 MB. `agy` keeps only the first 191,582
  bytes of a stdin message (T36, T37), so the review agent now has `read_file` in its own folder and
  gets large changes as patch files. Rejected: refusing large reviews (upstream reviews them).
- The version check read `agy --help` because `--version` seemed undocumented. It is documented on
  the ACP page, so setup reads it.
- `--effort` gave an error because it seemed undocumented. It is documented, so it passes through.
- The `init` check could not show that `--settings` took. The `strict` home value now proves it.
  Rejected: trusting `--settings` without a check (Principle IV asks for the check).
- A file tool could reach the OS temp folder (T41 to T44). The temp variables and the guard's path
  check close it.
- The review gate had no defined way to pick the review profile. The gate's run id variable now
  picks it.
- The plugin data folder inside the workspace would let a read-only run write in the repo. Every run
  now refuses it.

Round 2 (same day) changed these (the temp item was changed again in round 3):

- The overlap check of the plugin data folder and the workspace runs at the companion's start,
  before any state is written, in both directions, and stores nothing.
- `TEMP` points at the run's working folder, so the temp exception reaches nothing outside the
  workspace (T61). An empty plugin folder was tried first; the write profile could still write
  there (T51, T55).
- The tool list does remove `search_web` (T58), and `write_file(*)` also blocks `edit_file` (T59).
- A gate run passes `--print-timeout 780s` (T62). The gate's patch files get their absolute paths
  in the prompt after the companion copies them.

Round 36, Copilot (same day): the write walk reads the raw `core.hooksPath` with `git config --get`
before git resolves it, and denies every include target, also missing, empty or not active now,
with the raw-segment `lstat` check for both; the companion's Windows stop is again `taskkill /T
/F` on its own child's id, safe because Windows does not reuse an id while Node holds the
process handle, which it does until it reports the exit; the contract's guard row and failure
table name the git configuration files. Rejected: nothing.

Round 36 (same day): the write task also denies every git configuration file inside the repo that
git loads, includes too, and refuses when it cannot list them; the companion stops its child with
`child.kill()` on Windows (the process handle, not a number) and only while Node has not reported
the child's exit, so no reused id can be hit; the companion writes `cancelled` itself before it
answers `stopped`, so a late stop still reaches `cancelled`. Rejected: nothing.

Round 35, Copilot (same day): `gitdir:`, `commondir` and `core.hooksPath` targets are checked by
their raw segments in order, before any `..`; the working folder's own `.git` is left out of the
nested walk (a worktree works) and only checked for a link; `cancel` reads the job again under the
lock and never overwrites `completed` or `failed`; a relative `CLOUDSDK_CONFIG` is made absolute
once and passed on; `pid` in the data model is no longer "the process to kill", and the write-walk
refusals are in the contract's failure table. Rejected: nothing.

Round 35 (same day): a companion's exit no longer confirms a cancel; only `stopped`, sent after
the child has exited, does, or a gone companion whose run record is gone or not pending with a
dead `agy` id; the working-tree fingerprint checks every path segment from the workspace root with
`lstat` and never opens anything below a link. Rejected: nothing.

Round 34, Copilot (same day): `cancel` writes `cancelRequestedAt` (the job stays `running`) and
the status becomes `cancelled` only once the stop is confirmed, so an unconfirmed cancel can be
run again and the pre-start check still sees it; the hooks folder check fails closed, resolves a
relative `core.hooksPath`, checks links, and a write task refuses paths with `)`, `*` or a UNC
form, which the deny rule syntax may not match; the credential refusal is by path, apart from
whether the plugin sets the variable; the last cancel-by-id wording is gone. Rejected: nothing.

Round 34 (same day): the write task also denies the effective hooks folder (`core.hooksPath`) of
the repo and of each nested repository when it is inside the repo, and the guard gets it too, with
a real-`agy` check in T069b. Rejected with evidence: the Windows cleanup finding (a surviving
child of `agy` after `agy` dies). T81 listed `agy`'s children mid-run and killed only `agy.exe`:
its only child was `conhost.exe`, and nothing was alive 5 s later, so waiting on `agy` covers the
run for version 1.6.0.

Round 33, Copilot (same day): the companion listens before it publishes `controlPath`, a `stop`
aborts context collection and steps 0 to 4, and the last `cancelled` check and the `agy` start
share `state.json.lock` with `cancel`; the key scan uses `git grep -z`, skips an unborn `HEAD`, and
joins the rename pairs of the staged and unstaged diffs into one set; nested git targets must be
folders at every segment, while `.git` and `commondir` files must be regular files.
Rejected: nothing.

Round 33 (same day): `cancel` and `SessionEnd` kill nothing on a time-out on any system, Windows
included, because no saved id is proven to be the same process at kill time; they report the
cancel as unconfirmed and keep the record and run folder. The plugin sets
`GOOGLE_APPLICATION_CREDENTIALS` from `CLOUDSDK_CONFIG` or the default gcloud folder only when that
file exists, so a missing file keeps `agy`'s normal ADC lookup. Rejected: nothing.

Round 32, Copilot (same day): an `@` with more than 4096 characters after it on its line refuses
the run; the job file gets `runRecordPath` and `runDir` with `controlPath` in the `running` write,
before step 0, so a cancel always finds them; the older cancel wording (a direct `agy` stop, a
timeout kill on macOS and Linux) is gone from the tasks, the contract and the data model.
Rejected: nothing.

Round 32 (same day): with `CLOUDSDK_CONFIG` set, the plugin passes that folder's credential file as
the absolute `GOOGLE_APPLICATION_CREDENTIALS` to setup and every run, so the file it checks is the
file `agy` uses; on macOS and Linux a cancel whose companion does not answer signals nothing (no
saved group id is trusted) and is reported as unconfirmed, and only Windows, where the system
finds the live child tree, kills on time-out. Rejected: nothing.

Round 31, Copilot (same day): every file now states both pending-record cancel branches (macOS and
Linux keep it, Windows removes it only after a successful tree kill of the connected companion);
the write walk reads `commondir` in nested git folders, checks `.git` and `commondir` files and
their targets with `lstat` before reading, and its list is in the profile table and the guard row;
the control socket folder passes all the plugin data folder's checks; `CLOUDSDK_CONFIG` names the
effective ADC file when set, a relative one is made absolute once, and the plugin then does not
point the variable at `~/.config/gcloud`. Rejected: nothing.

Round 31 (same day): the control socket folder is refused when it resolves inside the workspace or
a git or Jujutsu working tree (a `TMPDIR` in the checkout); the write task's walk also denies any
nested folder git would take for a git folder, so a nested bare repository is covered, with a
real-`agy` check in T069b. Rejected: nothing.

Round 30, Copilot (same day): nested `.git` entries are found with an `lstat` walk at any depth,
ignored folders included, and each gets a deny rule, as do the git folders they name; the guard
gets the same list; the control socket sits in a short owner-only folder under `os.tmpdir()` with
a length check and is removed in cleanup; on Windows a pending record is removed after a
successful tree kill of the connected companion; `controlPath` is saved when the job starts
running, and a cancelled job never starts `agy`; T060 no longer holds the round 28 test.
Rejected: nothing.

Round 30 (same day): on macOS and Linux, a cancel whose companion does not answer while the run
record is still pending kills nothing, keeps the record and run folder, and reports the cancel as
unconfirmed; a write task lists nested repositories with git and denies each one's git folder and
common folder that sits inside the repo under another name. Rejected: nothing.

Round 29, Copilot (same day): `cancel` and `SessionEnd` stop a run through the companion's
control channel and kill by id only while connected to it, so no saved id is checked by name or
start time, and nothing needs PowerShell; a normal end and every cancel go through the companion,
which removes the run record and folder, so a pending record is left only when the companion
died; `--write` needs a Git repository (the workspace is the git top level), and the round 29
rules are in the contracts, the data model, the call-site map, FR-020 and the edge cases.
Rejected: writing `agyPending: false` in step 0 and setting it just before `agy` starts: that
brings back the round 28 race with an older copy, and the control channel removes the Windows
leak the finding describes.

Round 29 (same day): a `--write` task refuses outside a Git or Jujutsu repository (Git only since
the Copilot round), so it can never
reach a plugin data folder, which may not sit in a repository; `cancel` and `SessionEnd` check a
saved process's name and start time before they signal it, and report a stale record instead when
the check fails. Rejected: nothing.

Round 28, Copilot (same day): the working-tree fingerprint uses `lstat` and a SHA-256 of regular
files only, lists the paths again on each pass, and records gone files, links and folders without
opening them; step 0 saves `runRecordPath` and step 1 saves `runDir` in the job file before `agy`
starts, so `cancel` always finds the run record; the old delete rule in research §4 now points to
the re-read rule. Rejected: nothing.

Round 28 (same day): the run record is born pending in step 0, and a reader reads a record
again before it deletes it, so an older copy can never end a live run; the key scan and the diff
see the same versions: fixed commit ids for a branch review, and a fingerprint before and after
for a working-tree review that refuses on any change. Rejected: nothing.

Round 27, Copilot (same day): step 5 saves `agy`'s id and clears `agyPending` in one record
write, and `cancel` and `SessionEnd` read the run record too, stop any `agy` id it holds and
remove it only when that process has exited and the record is not pending; JSON text is redacted
per parsed string value, so an unclosed key never runs past its own string; the data-folder rule
for git and Jujutsu trees is in the contracts, FR-038 and the edge cases, and `setup` shows it as
not ready. Rejected: nothing.

Round 27 (same day): a run record is marked `agyPending` before `agy` starts, and a pending record
whose companion is gone is never deleted by a reader, which closes the race with `cancel`; the
plugin data folder and the run records folder must not be inside a git or Jujutsu working tree,
so no write task can reach another run's settings. Rejected: nothing.

Round 26, Copilot (same day): the `SIGTERM` waits are 3 s for `cancel` and 1.5 s for `SessionEnd`,
inside their limits, and a record is marked `unconfirmed` whenever no `agy` id was saved and the
record outlives the companion; the key-file check scans the exact versions each diff compares and
both names of a rename; the private key pattern also matches the plain `BEGIN PRIVATE KEY` header.
Rejected: nothing.

Round 26, Codex (same day): on macOS and Linux `cancel` and `SessionEnd` stop the companion with
`SIGTERM` first so it stops its own child, and a record whose companion had to be killed before
the `agy` id was saved stays as `unconfirmed`; a changed file whose old or new content holds a
private key or token is named with no body. Rejected: nothing.

Round 25, Copilot (same day): the companion keeps waiting for an `agy` child it cannot stop, so
the record stays live, in the contract, research and the data model; T084 moves RELEASE.md's
Windows release folders inside `%USERPROFILE%`. Rejected: nothing.

Round 25, Codex (same day): the collector drops `--binary`, so a binary change is named with no content;
the run record is removed only after `agy`'s process tree has exited, and the companion stays
alive while its child runs. Rejected: nothing.

Round 24, Copilot (same day): the private key rule replaces the span from `BEGIN` to `END` also
across escaped line breaks, keeps the JSON around it valid, and stops an unclosed key at the next
file in the diff; the task refusal and the redaction are in the contracts, the call-site map and
the tasks; the refusal message fits tasks too. Answered with evidence: `agy` stops the
customization walk at a worktree's `.git` file and at a nested repository (T80), as the check
does. Rejected: nothing.

Round 24, Codex (same day): the redaction step also replaces Google refresh tokens and private key blocks
in every text the plugin stores or sends, so a moved, renamed or deleted credential is caught by
its content; tasks refuse like reviews when the effective credential file is inside the
repository. Rejected: remembering a credential's earlier path across runs; the content rule covers
that case without new state.

Round 23, Copilot (same day): one cleanup path removes the run record and the run folder at every
start step and at the end, and the job stores both paths for `cancel` and `SessionEnd`; a
credential path that no longer exists is resolved through its nearest existing parent; the tests
are split by ticket (state helpers in #4, start steps in #5, cancel in #7, `SessionEnd` in #8).
Rejected: nothing.

Round 23, Codex (same day): reviews and the gate refuse when the effective Google Cloud credential file
(the variable's path or the default gcloud file) is inside the repository. This replaces the
exclusion rules of rounds 19 to 22, which git could get around with a moved and changed copy.
Rejected: nothing.

Round 22, Copilot (same day): one cleanup path for the run record and run folder, and `cancel`
and `SessionEnd` remove a stopped job's record; the credential file is matched by git object id,
which also covers an unstaged move; the companion and the gate hook pass the one absolute
credential path to the worker and the companion. Rejected: nothing.

Round 22, Codex (same day): a write task and a run in a nested folder never overlap, not only until
`init`; a renamed credential file's old name is left out too; a relative
`GOOGLE_APPLICATION_CREDENTIALS` is made absolute once, against the companion's start folder, and
that path is used for sign-in, runs and the exclusion. Rejected: nothing.

Round 21, Copilot (same day): the run records folder gets the same overlap, link and owner checks
as the plugin data folder, with atomic writes, a refusal on an unreadable record and removal on a
refusal; a group-writable parent with the sticky bit is accepted, as `/tmp` is; a relative
`GOOGLE_APPLICATION_CREDENTIALS` is resolved against both the start folder and the workspace root.
Rejected: nothing.

Round 21, Codex (same day): the run records live in one per-user folder, `~/.antigravity-companion/
active-runs/`, so runs with different plugin data folders still see each other. Rejected: full
proof of owner-only access for a data folder the user chose (Windows ACLs, a shared group on a
parent). The default places are private, the plugin sets its own folders owner-only and refuses
the layouts it can see are unsafe; the rest needs an ACL parser and only matters on a machine
shared with other accounts. It is listed for the owner.

Round 20, Copilot (same day): `run.json` holds the companion's process id from the start and is in
the contract's start order; the release run's throwaway home sits inside the real profile folder;
the macOS and Linux data-folder rule walks every folder up to `/` and sets the plugin's own folder
to `0700`, so a `umask 0002` system works; the `GOOGLE_APPLICATION_CREDENTIALS` rule is in FR-028,
the contract, the call-site map and the tasks, for tracked and untracked files. Rejected: nothing.

Round 20, Codex (same day): the collector shows submodules as a commit change only, so git starts no
diff inside them; on Windows the plugin data folder must be inside the user's profile folder; a
write task and a run in a folder nested inside or above it never overlap (each run writes
`run.json` first, then checks the others). Rejected: nothing.

Round 19 (same day): reviews and the gate leave out the file that `GOOGLE_APPLICATION_CREDENTIALS`
names when it is inside the workspace; on macOS and Linux a plugin data folder that another account
could change, or whose parent others can write without the sticky bit, refuses. Rejected: scanning
review context for other secrets. Upstream reviews send the user's changes as they are, and a scan
would guess; the two values the plugin knows (the key and the ADC file) are handled.

Round 18, Copilot (same day): `modelProvider` in `--settings` alone is applied by `agy` (T79); the
adapter's steps before the start are in order (run folder and context, size, customization check,
homes, start); a `.gemini` that is a link refuses; the gate uses patch files by the same rule as
reviews. Rejected: nothing.

Round 18, Codex (same day): run folders, the gate's staging folder and the `agy` homes are
owner-only like the state folders. Rejected: a check for hard links. Only the user's own account
can make one, git never makes one in a working tree, and a write task cannot make links, so it is
the case of a process that already runs as the user, rejected for the `SessionStart` hook; the
limit is listed.

Round 17, Copilot (same day): the `@` check walks path segments with `lstat` and never opens a
link's target; the guard matches both the given and the real path; T78 shows `agy`'s deny rules
match the real path, so links inside the repo do not get around them; the fallback text in
research §4 now says what the home file holds. Rejected: nothing.

Round 17, Codex (same day): git's diff output is cleaned of the key in a stream before any byte
reaches a file; a review uses patch files whenever the inline context would leave a file out.
Rejected: nothing.

Round 16, Copilot (same day): the `@` check tests every prefix of the text after `@` to the end
of its line; the guard also stops writes to `AGENTS.md` and `GEMINI.md`; the version check text no
longer says the home holds `modelProvider`. Rejected: nothing.

Round 16, Codex (same day): write tasks also deny `AGENTS.md` and `GEMINI.md` in the working folder, so
one job cannot change a rule file between another job's check and its start; T037 now expects the
home settings to stay the same when the provider changes. Rejected: keeping credentials out of
`agy`'s own conversation store. A task reads workspace files by design, as upstream Codex does,
and removing the store would break resume; docs/operations.md says where it is and how to delete
it.

Round 15, Copilot (same day): one fixed home `settings.json` for every profile with the six shared
deny rules and `strict`, so no home rule can block a write task; the `@` check scans from every `@`
and tests every candidate path, a set larger than `agy`'s parser can read; the key is replaced in
every text the plugin stores or sends, including the gate's context files. Rejected: nothing.

Round 15, Codex (same day): task prompts are cleaned of the `GEMINI_API_KEY` value before they are queued
or sent. T70 and T75 already ran with `TEMP` and `TMP` set to the workspace, as the plugin runs
`agy`; the table and T069b now say so. Rejected: nothing.

Round 14, Copilot (same day): the rule-file check also refuses a rule file that is a link and an
`@` mention wrapped in punctuation, and anchors every path at the run's working folder; each home
`settings.json` holds the review settings, so it names no repo path; T76 and T77 show mentions
are not followed through a mentioned file and subfolder rule files are not loaded. Rejected:
nothing.

Round 14, Codex (same day): the review context is cleaned of the `GEMINI_API_KEY` value before it is
staged or sent; a plain `@` mention in a rule file that resolves outside the repo refuses the run,
because `agy` follows it through a link (T74); write tasks also deny a git folder that lives inside
the repo under another name, which `agy` does not protect by itself (T75). Rejected: nothing.

Round 13 (same day): write tasks get deny rules for `.git` and the customization places at the
repo root, which `agy` applies before the write (T70); the guard also stops such writes in
subfolders. The customization check refuses a rule file with an inline include, because `agy`
follows an inside include that is a link to a file outside the workspace (T71 to T73). The round
12 change to the default mode for read-only profiles is undone: `init` cannot show whether
`agentMode: ""` replaces a home value, and `accept-edits` with the deny rules is what T8, T57 and
T59 proved. Rejected: nothing.

Round 12 (same day): the plugin's agents do not load `AGENTS.md` or `GEMINI.md` rules or their
includes (T68); the folder check covers every folder the plugin writes into; release step 3c uses a
random marker in the file's text.

Round 11 (same day): the customization check also looks for `.agent`, `_agents` and `_agent`, and
treats a Jujutsu `.jj` folder as a repository root, as the docs say; the run uses the documented call
with no `-p` (T67); T045 and the release run's controlled checks run with the guard off, so
only `agy`'s own refusal counts.

Round 10 (same day): release step 3c needs `agy`'s own refusal in the controlled check, since the
guard stops the plugin run first; the guard stops any `.git` path segment; the ACP comparison says
what each transport checks before a file change; the API key value is removed from all child
output.

Round 9 (same day): the release steps use a throwaway home, never the owner's settings file;
`agy` protects `.git` by itself (T66) and the guard also stops paths inside the git folder; the
gate's run id must be one plain path segment, and the hook removes its staging folder. Rejected:
seeing a refused write through the shipped review path. The review agent has no write tool (T58,
T63), so it cannot try one; the controlled check with the same settings shows the refusal instead.

Round 8 (same day): the contract defines a tool step and reads `tool_info.name`; the gate's
`--context-dir` must be the gate run's own staging folder; every caller runs the version check the
same way; the gate timeout belongs to the adapter; step 3b needs a refused or stopped write, or the
controlled check; the README and plan say the real CLI was tested on Windows only, and the macOS and
Linux sign-in under the plugin's `HOME` is open.

Round 7 (same day): the guard also checks steps that name a tool without `step_type: "tool"`, and
fails when `tool_name` and `tool_info.name` differ; a run passes only after a passed `init`; the job
log records the `init` line; setup writes the review home before `agy --version`; large untracked
files go whole into the patch files; the gate's setup note follows copilot PR #47; the README marks
the API key and ADC routes as not tested with a real `agy`. Rejected: turning off git clean filters
during context collection. They are the user's own git setup, upstream and copilot-plugin-cc run git
the same way, and the review command keeps copilot's warning about them.

Round 6 (same day): the release steps 3b and 3b2 check the `init` line and the job's `write` value;
every run waits at most 60 s for `init`; `checkStep` matches the guard text. Rejected: a real ADC
run before release. The owner has no ADC set up; the README marks the ADC and API key routes as not
tested with a real `agy` (research.md §5).

Round 5 (same day): the overlap check moved into `state.mjs` and also checks each plugin folder
through links; one `Path` rule for every tool step; error texts checked in any state; the gate
measures the serialized line; the customization check starts from the real path; ADC on macOS and
Linux gets `GOOGLE_APPLICATION_CREDENTIALS`; the release run must show a blocked write. Rejected:
that `init` could show the default `request-review` with neither settings file loaded. The agent in
`init` exists only in the plugin home, and `agy` loaded that home's `strict` settings whenever it
used the home (T56), so that case needs `agy` to load one home file and skip the other (research.md
§4).

Round 4 (same day): `agy` refuses reads and writes through links that point outside (T65); the
read-only agent is offered only `read_file` and `manage_task` (T63); `--effort` and `--conversation`
work (T64); `result.error` is documented and is now read. Rejected: refusing macOS and Linux until a
real run is recorded (it would break Principle V; the owner decides, plan Complexity Tracking), an
empty plugin temp folder for read-only tasks (it is a read reach outside the workspace; no run left
an `agy` file in `TEMP`, T46 to T61), and a documented path interface (none exists; the dependency
fails closed and is listed under "To verify").

Round 3 (same day) changed the two items above and rejected one finding: an upper version bound.
`agy` updates often, the guard fails closed when `Path` goes missing, and a changed refusal signal
cannot let a refused tool run (research.md §4, §6).
- The guard also stops tools that the agent's list leaves out but the model still calls
  (`manage_task`, T54), resolves relative and new paths, and fails a run on `permission check
  failed` or `deny rule` errors, not on other tool errors.
- Every stdin message is measured; above 128 KiB a task refuses and a review or the gate moves the
  text into files.
- The API key check passes by the same rules as every run.
- Rejected: preventing a `SessionStart` hook that a concurrent process adds between the check and
  the start of `agy`. `agy` has no documented way, the process already runs as the user, and
  refusing every task would drop a feature (research.md §4).

### Session 2026-12-21 (ticket #4 plan review)

- A folder below the plugin data folder that is a link is refused also when the link stays inside the
  plugin data folder, because pruning through it could delete the state folder (research.md §4).
- A job log that is a link, or that cannot be checked, is refused, because the log is written in place
  (research.md §4).
- The configured plugin data folder is made plain once, so the check and every write use the same
  folder (research.md §4).
- On Windows, a program such as `git` is not taken from the working folder, which is the reviewed
  repo, unless the user's own PATH names that folder, such as with `.` (research.md §7).
- Git's output and trace files that the user's settings name are turned off for the plugin's git calls
  (research.md §7).
- The tests of copilot PRs #75, #148 and #154 that need a hook or a command come with #8 and #6
  (research.md §8).

### Session 2026-12-22 (ticket #4 code review)

- A review that starts in a subfolder looks for untracked files in the whole repo; copilot looks only
  below that folder and can then pick the wrong target. An untracked nested repo alone is no change
  (research.md §7).
- On Windows, `taskkill`'s exit code 128 with a process that is gone and a message that names only that
  process means "already ended", also when the message is not in English (research.md §7).
- A progress line that cannot be logged does not fail the run; a run that prints its progress on
  stderr shows the first error there (research.md §7).
- The final status of a run, and the pid of an `agy` that could not be stopped, are saved in
  `state.json` also when the job file cannot be written (research.md §7).
- `--base` and `--scope branch` do not look at the working tree, and a job log that cannot be read hides
  only its own progress in the status (research.md §7).
- A job id with path parts gives no job file and no job log (research.md §7).
- On Windows, the release of the state lock is tried again for a short time when another program holds
  the lock file (research.md §7).
- A workspace opened through a link or a short Windows name has one job list (research.md §7).
- A workspace with a very long folder name also gets a state folder (research.md §7).

### Session 2026-12-22 (ticket #5 plan review)

- Q: Which route does `agy` take with both `modelProvider: "gemini"` and `AGY_ADC_AUTH=true`? → A: ADC, and it
  ignores the key (research.md T82). The plugin uses the API key route then, so it starts `agy` without
  `AGY_ADC_AUTH`. Rejected: passing both on, because a valid key would fail.
- Q: What does a run look like when nobody is signed in? → A: A `result` with `ERROR` and no `init` (T82). The run
  fails with `agy`'s own error and the setup note. Rejected: "a result before init", which hid the reason.
- Q: What does a job keep when its stop fails, but `agy` itself has ended (only its children are left, or the
  stop failed for another reason meanwhile)? → A: No `agyPid`. The error names the children when their ids are known. A new cancel cannot reach them, and the id can go to
  another program. Rejected: keeping the id, as for an `agy` that still runs.
- Q: How does the plugin see a missing `agy` on macOS and Linux? → A: By `ENOENT` when the program
  starts. The text is the same as on Windows, where the PATH lookup finds nothing.
- Q: What ends a run when `agy` has exited but a child of it keeps the output open? → A: 5 seconds after
  the exit, the plugin closes the pipes and fails the run. On macOS and Linux it first stops what is left of the process
  group. It never signals the pid of an ended `agy`, because another program can have it by then. Rejected: waiting for the output to
  end, as copilot does, because a review or a task has no time limit and would hang. Also rejected: a pass
  after a `SUCCESS`, because the notice of a refused tool can still be missing. On Windows, `taskkill` cannot find that child once
  `agy` has ended, so the child can still run. The run folder stays, and the error names it.
- Q: Which subcommands does the companion's help list before all of them exist? → A: Only the ones
  that exist. Rejected: the full list, because the others give an error.
- Q: What does `setup --enable-review-gate` or `--disable-review-gate` do when the plugin data folder is refused? → A: It
  gives the refusal as an error with exit 1. Rejected: a report with exit 0, as plain `setup` gives, because the
  change that the user asked for was not saved.
- Q: Does a `SUCCESS` count when the prompt could not be written in full to `agy`? → A: No, the run fails. Rejected:
  ignoring the write error, because the answer can then be about a part of the prompt.

### Session 2026-12-23 (ticket #15)

- The text after a slash command keeps the backslashes of a Windows path, an apostrophe in a word and an
  empty value in quotes. Upstream and copilot damage all three (research.md §7).

### Session 2026-12-23 (ticket #6)

- Q: Where do the review tests go? → A: In `tests/runtime-review.test.mjs`, as copilot, so that they run at the same
  time as the setup tests. Rejected: `tests/runtime.test.mjs`, which would then take more than a minute.
- Q: What does a review with nothing to review do? → A: It ends with "Nothing to review: ..." and exit 1, before the
  version check, so nothing of `agy` starts. Upstream and copilot send an empty change to the model.
- Q: What does `target` hold in the `--json` payload? → A: `mode`, `label` and `explicit`, as issue #6 asks.
  Rejected: upstream's `baseRef`, because it is the exact branch name for git, which can hold the API key.
- Q: What does a failed `review` show when `agy` sent an answer first? → A: That it failed, the reason, and the answer
  as a raw message; the job summary is the reason. Rejected: the answer as the review, as upstream and copilot do.
- Q: What does `--write` do on a review? → A: As upstream: `review` refuses it as focus text, and
  `adversarial-review` takes it as focus text. Both always use the review profile.
- Q: Does bash read the text after a slash command? → A: No, since ticket #20. Before it, the command files passed
  `"$ARGUMENTS"`, as upstream and copilot do (copilot issue #115 is open).

### Session 2026-12-23 (ticket #20)

- Q: How does the text after a slash command reach the companion? → A: In a temp file. `args-file` names it, Claude
  writes it, and the companion reads it through `--args-file` (`--prompt-file` for `task`) and deletes it. Rejected: a
  quoted heredoc, because a text with `${CLAUDE_SESSION_ID}` can close it.

### Session 2026-12-23 (ticket #7)

- Q: How does `agy` learn the folder of a task? → A: The plugin adds a line with the working folder to the end of
  each task prompt, except for the review gate. A real run without it failed: the file tools refuse a relative
  path, and `agy` then guessed a path outside the repo. Rejected: the agent file, because all repos share it.
- Q: Who decides on `--write`? → A: As upstream, the rescue subagent adds it, except for read-only work. FR-020
  now says so, as the constitution and the README do.
- Q: Where do the task and job tests go? → A: In `tests/runtime-task.test.mjs` and `tests/runtime-jobs.test.mjs`, as
  copilot, so that they run at the same time as the other tests.
- Q: What do the job commands do when `state.json` cannot be read? → A: They fail and change nothing. Rejected: an
  empty list, as upstream, because it hides jobs that still run.
- Q: Does `task` look for options in a prompt that is its only argument? → A: No, also when it starts with one.
  Upstream and copilot always split it, so a `--write` in a question would allow writes, and line breaks are lost.
- Q: Which log does a job command read and write? → A: The one that its job id gives, not the path in the record. A
  damaged record can name any file.

### Session 2026-12-23 (ticket #8)

- Q: Where do the hook tests go? → A: The gate in `tests/runtime-gate.test.mjs` and the session hooks in
  `tests/runtime-session.test.mjs`, so that they run at the same time. Rejected: `tests/runtime.test.mjs`, as for the
  reviews and tasks. A case of the shared code that another test covers is not repeated for the hook.
- Q: Which files does the gate stage? → A: The patch files, `summary.txt` with the git status and the patch names, and
  `claude-response.txt` when Claude's message does not fit. The summary names each patch without its folder, because the
  companion copies the files to another one.
- Q: How does `SessionEnd` stop the jobs in time? → A: The hook checks the plugin data folder, starts the cleanup as a
  detached process of its own and ends. Claude Code gives `SessionEnd` hooks 1.5 s, and the `timeout` of a plugin's hook
  does not raise that (https://code.claude.com/docs/en/hooks). Rejected: the cleanup in the
  hook with a 3.5 s budget, as copilot, because one `taskkill` can take longer than 1.5 s.
- Q: What does the gate say when a run fails with a reason? → A: The reason, and "Run /antigravity:setup." when the reason does not
  name it. Rejected: only for a missing sign-in, because FR-025 asks for it on each run failure.

### Session 2026-12-18 (ticket #3 plan review)

The blind plans and two plan review rounds of ticket #3 refined Phase 2 of tasks.md (T007, T010,
T012, T014, T015, T017 to T020) and the matching rows of plan.md and call-site-map.md. The fake
`agy` gets its own test, because it has no other user until #4. The copilot fixes list in
`UPSTREAM.md` is its own section, outside the upstream sync. Only `npm run build` waits for #5; CI
applies from #3 on. Rejected: a stricter SemVer check and a bump that checks every file before the
first write, because both would change upstream's `bump-version.mjs` behaviour, which this ticket
does not ask to change (Principle I).

## User Scenarios & Testing *(mandatory)*

The user is a developer who works in Claude Code and has the `agy` CLI. The owner is the person
who keeps this port in step with upstream codex-plugin-cc.

### User Story 1 - Install the plugin and check setup (Priority: P1)

The user adds the marketplace, installs the plugin, and runs `/antigravity:setup`. Setup says
whether `agy` is ready. If it is not ready, setup says what is wrong and what to do.

**Why this priority**: Nothing else works until the plugin is installed and `agy` is ready.

**Independent Test**: Run `/antigravity:setup` with no CLI, with a version below 1.6.0, with no
sign-in, with a bad API key, and when ready. Each case gives the correct message.

**Acceptance Scenarios**:

1. **Given** a machine with Claude Code, **When** the user runs
   `claude plugin marketplace add tmathura/antigravity-plugin-cc` and
   `claude plugin install antigravity@tmathura-antigravity`, **Then** the `/antigravity:*` commands
   are available, and later releases arrive as plugin updates.
2. **Given** no `agy`, **When** the user runs `/antigravity:setup`, **Then** setup says the CLI is
   missing and links the install page of the docs. `agy` has no npm package, so setup cannot offer
   to install it.
3. **Given** an `agy` older than 1.6.0, **When** the user runs `/antigravity:setup`, **Then** setup
   names the version found, the oldest supported version and the update command.
4. **Given** no sign-in, **When** the user runs `/antigravity:setup`, **Then** setup tells the user
   to run `!agy login`, or names `AGY_ADC_AUTH` and `GEMINI_API_KEY` with `modelProvider` for the
   other routes.
5. **Given** the API key route with a bad key, **When** the user runs `/antigravity:setup`,
   **Then** setup says the key was refused, without showing it.
6. **Given** a ready CLI, **When** the user runs `/antigravity:setup --enable-review-gate` or
   `--disable-review-gate`, **Then** setup turns the review gate on or off for this repository and
   reports the new state.

---

### User Story 2 - Review local changes with Antigravity (Priority: P1)

The user runs `/antigravity:review` or `/antigravity:adversarial-review` on the current
repository. `agy` reviews the working tree or the branch against a base. Claude shows the review
exactly as `agy` gave it. `agy` cannot change any file in the repository or any remote, and cannot
read anything but the context the plugin gives it.

**Why this priority**: Code review is the main reason to use the plugin.

**Independent Test**: In a test repository with changes and with a planted `.agents/hooks.json`
outside the review, run both review commands in the foreground and in the background. Check the
output shape, that the repository and its remotes are byte-for-byte the same, and that no hook ran.

**Acceptance Scenarios**:

1. **Given** uncommitted changes, **When** the user runs `/antigravity:review --wait`, **Then**
   Claude shows the review of the working tree without changes or comments of its own.
2. **Given** a branch with commits, **When** the user runs
   `/antigravity:review --base main --scope branch`, **Then** `agy` reviews the branch diff against
   `main`.
3. **Given** no `--wait` or `--background`, **When** the user runs a review command, **Then** Claude
   estimates the review size and asks once whether to wait or run in the background, as upstream
   does.
4. **Given** focus text, **When** the user runs `/antigravity:adversarial-review <focus>`, **Then**
   the review questions the design and the assumptions, with that focus.
5. **Given** any review, **When** `agy` starts a tool other than `read_file`, or a `read_file`
   outside the review's folder, **Then** the plugin stops `agy` at once and the review fails with
   the tool's name.
6. **Given** a user `settings.json` that allows everything, **When** a review runs, **Then** those
   settings do not apply, and no write, command or URL is possible.
7. **Given** a change larger than the 128 KiB inline limit, **When** the user starts a review,
   **Then** the plugin writes the patches into the review's folder, and the review reads them.

---

### User Story 3 - Hand a task to Antigravity (Priority: P2)

The user runs `/antigravity:rescue <task>`, or Claude uses the `antigravity-rescue` subagent on its
own. The task runs in `agy` in the foreground or in the background. It is read-only unless
`--write` is given. The user can choose a model with `--model`.

**Why this priority**: Delegating work is the second main use, after review.

**Independent Test**: Run a read-only task and a `--write` task in a test repository. Check that the
read-only task changes nothing, that the write task makes the requested edit, and that neither can
run a command or read a file outside the repository.

**Acceptance Scenarios**:

1. **Given** a task with no `--write`, **When** it runs, **Then** `agy` can read files in the
   repository but cannot change them.
2. **Given** `--write`, **When** the task runs, **Then** `agy` can read, create and edit files in
   the repository, and nothing more: no commands, no URLs, no MCP servers.
3. **Given** `--model <name>`, **When** the task runs, **Then** `agy` uses that model.
4. **Given** `--background`, **When** the user starts a task, **Then** Claude returns at once and
   tells the user to check `/antigravity:status`.
5. **Given** an earlier task in this Claude session, **When** the user asks to continue it, **Then**
   the plugin offers to continue the earlier conversation or start a new one, as upstream does,
   in the same mode.
7. **Given** `--effort <value>`, **When** the task runs, **Then** `agy` gets that effort for `low`,
   `medium`, `high` and `xhigh`; any other value gives an error that lists these four.
6. **Given** a repository with a customization folder (`.agents`, `.agent`, `_agents`, `_agent`),
   or `.gemini/config.json` in the working folder
   or a parent up to the repo root, **When** the user starts a task, **Then** the task refuses and
   names the path.

---

### User Story 4 - Track background jobs (Priority: P2)

The user runs `/antigravity:status`, `/antigravity:result` and `/antigravity:cancel` to follow, read
and stop background reviews and tasks in this repository.

**Why this priority**: Background work is useless if the user cannot see or stop it.

**Independent Test**: Start a background task. Check its status while it runs, read its result when
it ends, and cancel a second task while it runs.

**Acceptance Scenarios**:

1. **Given** running and finished jobs, **When** the user runs `/antigravity:status`, **Then**
   Claude shows one compact table with job id, kind, status, phase, time and summary.
2. **Given** a job id, **When** the user runs `/antigravity:status <id>`, **Then** Claude shows the
   full job report.
3. **Given** a finished job, **When** the user runs `/antigravity:result [id]`, **Then** Claude
   shows the full stored output.
4. **Given** a running job, **When** the user runs `/antigravity:cancel [id]`, **Then** the `agy`
   process and its child processes stop, and the job shows as cancelled.

---

### User Story 5 - Review gate before Claude stops (Priority: P3)

When the review gate is on, `agy` reviews Claude's last turn before Claude stops. If `agy` finds a
problem, or the review cannot give an answer, Claude must keep working. If `agy` allows the stop,
Claude stops.

**Why this priority**: It is optional and off by default.

**Independent Test**: Turn the gate on. End a turn that leaves a clear bug, and end a turn that
leaves clean work. The first is blocked, the second is not.

**Acceptance Scenarios**:

1. **Given** the gate is off, **When** Claude stops, **Then** nothing runs.
2. **Given** the gate is on and `agy` finds a problem, **When** Claude stops, **Then** the stop is
   blocked and Claude gets the reason.
3. **Given** the gate is on and `agy` finds nothing, **When** Claude stops, **Then** Claude stops.
4. **Given** the gate is on, **When** the review runs, **Then** it uses the review profile, as in
   User Story 2.
5. **Given** the gate is on and the review cannot give an answer (it fails, times out, or answers
   neither `ALLOW:` nor `BLOCK:`), **When** Claude stops, **Then** the stop is blocked with the
   reason, as upstream does. A version check that fails gives only a note that names `/antigravity:setup`, as in copilot: a missing `agy`, one older than 1.6.0, a check that cannot run (non-zero exit, start error or timeout) and one that cannot read the version. A customization refusal of the check's run folder (an `agy` protection), a sign-in or run failure, and an ADC credential variable that is set and not fully qualified (an empty value counts as unset) block the stop and name `/antigravity:setup` (as copilot PR #47 for the run failure).

---

### User Story 6 - Follow upstream releases (Priority: P3)

The owner reads a new upstream release and finds where each change goes in this port.

**Why this priority**: It keeps the port useful over time, but users do not see it.

**Independent Test**: Take one upstream file. Find the file with the same name in this port. Find
the matching function names in it.

**Acceptance Scenarios**:

1. **Given** an upstream change to a file, **When** the owner looks for it here, **Then** the same
   file path exists, with `codex` changed to `antigravity`, or the call-site map says why not.
2. **Given** an upstream call to Codex, **When** the owner looks at the call-site map, **Then** the
   map gives the `agy` match or says why there is none.
3. **Given** a behaviour that differs from upstream, **When** the owner reads the README, **Then**
   the section "Differences from the Codex plugin" lists it with its reason.

### Edge Cases

- `agy` is missing, older than 1.6.0, or is not signed in when a command other than setup runs.
  The command stops and points to `/antigravity:setup`. The review gate gives only a note when its
  version check fails, as in copilot; a customization refusal, a sign-in failure and an ADC credential
  variable that is set and not fully qualified (an empty value counts as unset) block the stop (FR-025).
- Claude Code runs in the home folder outside a repository. The workspace is then the home folder,
  and the default plugin data folders are inside it, so every command refuses with both paths
  (FR-038): `agy` would get the plugin's own files in its workspace. The README says to start
  Claude Code in a project folder.
- `agy` writes broken or cut-off output. The plugin reports a parse error that quotes the line, and
  does not guess.
- `agy` exits with a non-zero code, or with 0 and a refused tool, or gives `SUCCESS` and then a
  non-zero code. The plugin reports a failure in each case.
- `agy` hangs. Reviews and tasks have no time limit, as upstream; the user cancels them. The review
  gate stops 840 s after its hook starts, the version check after 30 s and the sign-in checks after
  60 s, and each reports the time limit. One exception: when the API key check got a failed result with no
  `init` before its limit, it shows `agy`'s own error, and can end about 5 s later (contract, failures).
- The user cancels a job whose process has already ended. Cancel reports the true state and
  changes nothing.
- There is nothing to review. The command says so only when the chosen scope is really empty,
  including untracked files.
- Arguments contain spaces, quotes or shell characters. They reach `agy` unchanged, and no shell
  reads them.
- The repository path contains spaces, on any of the three operating systems.
- Two Claude sessions run jobs in the same repository. Each job keeps its own state.
- The user asks for `--write` on a review. Reviews stay read-only.
- The plugin data folder and the workspace overlap. Every run refuses before it writes any state,
  so a read-only run never writes into the repo.
- The user's `settings.json` cannot be read as JSON. Setup and every run refuse with its path.
- A review runs outside a git repository, or on an empty diff. The command says so and does not
  start `agy`.
- A task prompt is larger than 128 KiB. The task refuses with the size and the limit, because `agy`
  would cut it without notice (T36).

### Accepted limits, same as copilot-plugin-cc

The owner chose (rounds 37 and 47) to match copilot-plugin-cc here and keep only the protections `agy`
needs. These are the risks that choice accepts.

| Item | What copilot-plugin-cc does | Risk accepted |
| --- | --- | --- |
| Cancel and `SessionEnd` | Kill the saved process id's tree | In rare cases the system could have given that id to another process |
| Runs at the same time | No check between runs | A write task can change a rule file or customization in a subfolder that another run reads at the same time |
| Write tasks and git's own files | Edits and shell commands allowed; only `git push` blocked | A write task can change a nested repository's git folder, a `core.hooksPath` folder or a git config include file inside the repo; git may later run what it changed. So can the git store of a Jujutsu workspace that is not colocated (`.jj/repo/store/git`), as in copilot. The repo's own `.git` and git folder stay blocked |
| Secrets in review context | Sends the diff as it is | Private keys, tokens or a credential file in the repo or the diff reach the model. Only the `GEMINI_API_KEY` value is replaced |
| Files that change during collection | No check | A file changed while the review collects it can give a mixed diff |
| Diff flags | `--binary`, `--submodule=diff` | Binary patches and submodule diffs reach the prompt as in copilot. When `GEMINI_API_KEY` is set, `--binary` is left out, so a binary change is named with no content (FR-028, research.md §7) |
| Plugin data folder | Normal state folder with owner-only files | No check that the folder sits outside other repositories or that its parent folders are safe; only the overlap with the workspace, a plugin folder that is a link or resolves outside it and a path that is not fully qualified are refused |
| Review gate state | A state file that cannot be read gives a note, and the stop is not blocked | With an unreadable state file, an enabled gate lets Claude stop without a review |
| Review gate and commits | The gate gets the working-tree context only | Work that Claude commits in the same turn passes without a review; the docs say so |
| `SessionEnd` and other workspaces | Cleans up only the workspace of the hook's `cwd` | A job that the session started in another workspace goes on; the docs say so |
| Review gate time limit | The gate's 840 s limit counts from the hook's start, but only the companion run is stopped by it, after context collection | A `git` call that hangs while the gate collects context can run until Claude's 900 s hook limit |
| Rule files (`AGENTS.md`, `GEMINI.md`) | Never inspects its instruction files; only turns off code-running repo extensions and uses its own home | The plugin does not check them. Its agents set `excludeDefaultComponents: true`, so the model does not get their rules (T68), but `agy` still loads them, also from folders above the working folder, and an `@` mention or include in them can make `agy` open a file that a link inside the repo points to outside it (T73, T74). Only the customization folders and `.gemini/config.json`, which can run code or change settings, refuse a run |

## Requirements *(mandatory)*

### Functional Requirements

**Distribution and licensing**

- **FR-001**: The repository MUST be a Claude Code plugin marketplace named `tmathura-antigravity`
  that offers one plugin named `antigravity`.
- **FR-002**: The repository MUST ship the Apache-2.0 `LICENSE`, the applicable upstream `NOTICE`
  text, and a notice in each changed upstream file that says it was changed, or, for a file that
  cannot hold a comment, a line in the `NOTICE` "Changes" list.
- **FR-003**: The package, plugin and marketplace versions MUST match, and a check MUST enforce it.
  The first release is version 1.0.0.

**Upstream parity**

- **FR-004**: The plugin MUST keep the upstream layout, file names and command, agent, skill and
  hook names, with `codex` changed to `antigravity`.
- **FR-005**: Each command MUST accept the upstream arguments and flags and print the upstream
  output shape, except where `agy` cannot do the same thing.
- **FR-006**: Every difference from upstream MUST be listed with its reason in the README section
  "Differences from the Codex plugin".
- **FR-007**: The plugin MUST NOT have a `transfer` command.
- **FR-008**: The repository MUST record the upstream commit that was last checked, and the status
  of each upstream change since then.

**Transport decision and call-site map (ticket #2)**

- **FR-009**: Before any plugin code exists, the repository MUST hold a written transport decision
  that compares print mode and ACP on every Principle III point, with docs and live runs as
  evidence.
- **FR-010**: The repository MUST hold a call-site map that lists every place in upstream v1.0.6
  that calls Codex, with its `agy` match or the reason there is none.
- **FR-011**: The owner MUST choose the transport. The plan records the choice. In this run the
  owner gave the choice to Claude ("you will need to get it done with all your recommendations"),
  and the run report lists it under "To verify".

**Setup**

- **FR-012**: `/antigravity:setup` MUST report a clear error, with the next step, when the CLI is
  missing, older than 1.6.0, or the user is not signed in on the route in use, or when, on the
  ADC route, `GOOGLE_APPLICATION_CREDENTIALS` or `CLOUDSDK_CONFIG` is set and not fully qualified (an empty value counts as unset; it names
  the variable).
- **FR-013**: `/antigravity:setup` MUST link the `agy` install page when the CLI is missing.
- **FR-014**: `/antigravity:setup` MUST turn the review gate on and off.
- **FR-015**: The supported `agy` versions MUST be documented.

**Reviews**

- **FR-016**: `/antigravity:review` and `/antigravity:adversarial-review` MUST support
  working-tree and branch scope, `--base <ref>`, `--wait` and `--background`, as upstream does.
  `/antigravity:adversarial-review` MUST also accept focus text.
- **FR-017**: Reviews and the review gate MUST NOT change the target repository or any remote, and
  their tools MUST NOT read files outside the plugin-owned folder that holds their context. `agy`'s
  own loading of rule files at start is outside this ("Accepted limits", rule files). `agy`'s own controls
  (the agent's tool list, the settings, the working folder, the temp variables) MUST enforce this,
  and the stream guard MUST stop a run that starts any other tool or reads any other path.
- **FR-018**: A review MUST refuse to run if it cannot run read-only. Context above 128 KiB MUST go
  into patch files in the review's folder, not be cut, except that untracked text past 16 MiB in
  all per run is named as skipped with its size.
- **FR-019**: Adversarial review results MUST follow the upstream review output schema. The native
  review returns free text, as upstream does. Claude MUST show the result without changes and MUST
  NOT fix anything without the user's choice.

**Tasks and jobs**

- **FR-020**: A task MUST run read-only unless `--write` is given. The `antigravity-rescue` subagent
  adds `--write` under the upstream rule: unless the user asks for read-only work, or only wants a
  review, a diagnosis or research without edits. `--write` MUST allow only file reads and edits inside the workspace.
- **FR-021**: Tasks MUST support `--background` and `--model`.
- **FR-022**: Tasks MUST support continuing an earlier conversation (`--resume`, `--fresh`) in the
  same mode. `--effort` MUST pass `low`, `medium`, `high` and `xhigh` to `agy` and refuse other
  values with the list, and the README lists the difference.
- **FR-023**: `/antigravity:status`, `/antigravity:result` and `/antigravity:cancel` MUST show,
  return and stop background jobs for the current repository, as upstream does.
- **FR-024**: Cancel MUST stop the `agy` process and its child processes, except programs that are
  deliberately detached out of reach (as in copilot-plugin-cc).

**Review gate and session hooks**

- **FR-025**: The plugin MUST offer an optional Stop-hook review gate, off by default, that blocks a
  stop when `agy` finds a problem, and also when the review cannot give an `ALLOW:` answer, as
  upstream does. A version check that fails gives only a note that names `/antigravity:setup`, as in copilot: a missing `agy`, one older than 1.6.0, a check that cannot run (non-zero exit, start error or timeout) and one that cannot read the version. A customization refusal of the check's run folder (an `agy` protection), a sign-in or run failure, and an ADC credential variable that is set and not fully qualified (an empty value counts as unset) block the stop and name `/antigravity:setup` (as copilot PR #47 for the run failure). A state file that cannot be read also gives only a note, as in copilot ("Accepted limits").
- **FR-026**: The plugin MUST have session start and end hooks that do the same job as upstream.

**Safety and platform**

- **FR-027**: The plugin MUST start child processes without a shell, on every operating system.
- **FR-028**: The plugin MUST NOT store tokens or other credentials in the repository, job files or
  logs. The value of `GEMINI_API_KEY` is replaced in every text the plugin stores or sends: child
  output, prompts, focus text, review context and the gate's context files (when the key is set,
  git runs without `--binary`, so no encoded binary patch is sent, research.md §7). Sign-in stays with `agy login` or the documented variables.
- **FR-029**: The plugin MUST work the same on macOS, Linux and Windows, with Node 22 or later and
  no runtime npm dependencies.
- **FR-030**: The plugin MUST NOT run `agy` with `--dangerously-skip-permissions`, `auto` mode,
  `always-proceed` or `proceed-in-sandbox`. The adapter has no option for such a run, and it refuses a value that looks like a flag.
- **FR-031**: Every run MUST use the plugin's own `agy` home for its profile, so the user's
  settings, hooks, agents, skills and MCP servers never apply. Only `modelProvider` is read from the
  user's settings.
- **FR-032**: Every run MUST refuse to start when its working folder, or a parent up to the git
  or `.jj` root, holds a customization folder (`.agents`, `.agent`, `_agents`, `_agent`) or
  `.gemini/config.json` (or a `.gemini` that is a link), and MUST check again at `init`.
  `AGENTS.md` and `GEMINI.md` are not checked ("Accepted limits").
- **FR-036**: Every run MUST check, before it sends the prompt, that `init` shows the profile's
  `permission_mode`, agent and working folder, and MUST stop `agy` when it does not.
- **FR-037**: Every run MUST set the temp folder variables to its working folder, and the stream
  guard MUST stop a run whose file tool names a path outside the profile's folder.
- **FR-038**: The companion MUST refuse, before it writes any state, when the plugin data folder and
  the workspace are the same folder or one is inside the other, when a folder below the plugin data
  folder is a link or resolves outside it, and when the plugin data folder is not fully qualified (on
  Windows `\x` and `/x` too).
- **FR-039**: No stdin message to `agy` may be larger than 128 KiB. Larger review context goes into
  files in the review's folder; a larger task prompt is refused.

**Prompting guidance**

- **FR-033**: The upstream `gpt-5-4-prompting` skill and its references MUST be ported with the same
  name, with `Codex` changed to `Antigravity`. The rescue subagent uses it only to shape its prompt.

**Testing**

- **FR-034**: Automated tests MUST run with no network and no real sign-in, using a fake `agy`.
  They MUST cover the failure paths in the constitution, Principle VI, and a planted repo hook that
  the fake `agy` runs the way the real one does (from the working folder and its parents up to the
  repository root).
- **FR-035**: Before the first release, a release run MUST run the plugin on a real git repository:
  a review, a review that tries a write while the user's `agy` settings allow everything, a
  background task with status and result, cancel, and the review gate. A run on macOS or Linux is
  recorded when one is possible; until then the README says the real CLI was tested on Windows
  only.

### Key Entities

- **Job**: one review or task run. It has an id, kind, status, phase, start and end time, summary,
  the `agy` conversation id when there is one, the process ids while running, and the stored
  result.
- **Repository state**: per-repository plugin settings, such as whether the review gate is on, and
  the list of jobs.
- **Run profile**: the agent file, the settings file, the working folder and the tools the stream
  guard accepts, for one of review, read-only task or write task.
- **Review result**: the verdict, summary, findings with file and line, and next steps, in the
  upstream schema.
- **Transport decision**: the comparison, the chosen transport, the reasons, and the supported
  `agy` versions.
- **Call-site map entry**: an upstream file and place, what it asks Codex to do, the `agy` match,
  and the ticket that ports it.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: A new user goes from no plugin to a first review result in under 10 minutes, with only
  the documented install and sign-in steps.
- **SC-002**: In 100% of test runs, reviews and the review gate leave the target repository and its
  remotes unchanged, and no repo hook runs.
- **SC-003**: Every one of the 7 commands, the subagent and the review gate passes the release run
  on the owner's system, and the automated tests pass on macOS, Linux and Windows.
- **SC-004**: Every upstream file in v1.0.6 has a matching file here, or a line in "Differences from
  the Codex plugin" that says why not.
- **SC-005**: For a new upstream release, the owner can place each changed upstream file in this
  port in under 1 minute per file.
- **SC-006**: Every setup failure (no CLI, an old version, no sign-in, a bad key) gives a message
  that names the next step, in 100% of test runs.
- **SC-007**: Cancel stops a running job and all its child processes within 10 seconds.

## Assumptions

- The user has Node 22 or later and a way to sign in to `agy`: a Google account, ADC, or a Gemini
  API key.
- The owner reads every upstream and copilot-plugin-cc file line by line before it is ported. Code
  from other Antigravity ports is never copied.
- Upstream behaviour that `agy` supports (conversation resume, `task-resume-candidate`) is in scope.
- The `spark` model alias is upstream-specific and has no `agy` match.
- The oldest supported `agy` version is 1.6.0, which the research used (research.md §6). The real runs of
  ticket #5 used 1.6.2.
- Repos that hold `agy` customizations (`.agents`) cannot run tasks. This is the price of
  Principle IV until `agy` documents a way to turn them off.
- The plugin accepts the same risks as copilot-plugin-cc in the areas listed under "Accepted
  limits, same as copilot-plugin-cc".
- A hard link in the workspace to a file elsewhere is not detected; only the user's own account can
  make one (research.md §4).
- Write tasks cannot change `AGENTS.md`, `GEMINI.md`, `.agents` (and its aliases),
  `.gemini/config.json` or the repo's own `.git` and git folder: `agy` refuses those writes by rule. For the
  git folder of a nested repo there is no rule. The plugin stops the run when it sees such a step, but the
  write can be done by then ("Accepted limits").
- The work is split into 8 tickets: #2 transport and call-site map; #3 base layout, version check,
  CI and test setup; #4 shared runtime modules; #5 adapter and setup; #6 review commands; #7 rescue
  and background jobs; #8 review gate and session hooks; #9 first release.
