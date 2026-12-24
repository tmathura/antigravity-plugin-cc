# workflow: release run and publishing

Moved out of the "Release" section of `REFERENCE.md`. Its "Reading these files" section says when
to read this file. "Is this ticket a release?" stays there. `workflow-manual` Step 9 is in
`.claude/skills/workflow-manual/pr-and-merge.md`.

### Release run

The run that Principle VI asks for before a release is published. The owner or Claude does it after
the merge, on the owner's system, on the merge commit. It covers what Principle VI lists, nothing
more. Claude does it with the steps below, with no new script in the repo. copilot-plugin-cc PR #24 ("Manual run
(T083)") shows a run.

**Where.** Only on the owner's system, which is Windows today. If `node -p process.platform` does
not print `win32`, the run is `unsure`: claim the version and write the record (Setup steps 1 and
2, but create no path), with the result `waits`, so the release waits for the owner and later runs
see it. Such a record (no paths, result `waits`) is the one record the owner may delete, so that a
run on the owner's system can claim the version.

**Safety.** Use the real `claude` and `agy` CLIs and the logins already there. Never print or
store a token. Never print the environment (`env` or `printenv` with no command, `set -x`). The
table notes are short summaries in your own words, not raw output.

**Record.** Keep a record in `$WT_ROOT/release-run-X.Y.Z.md`. The record and the three paths below
are under `$WT_ROOT`, not in a session's scratchpad, so a new session can find them. The record is
the version's claim and its history, so it is never deleted. It holds:

- the PR and its ticket, the version and the merge commit;
- the three paths, each marked `created` once this run made it, or `existed before` when Setup
  found it there; and the throwaway repo's first commit;
- the companion session id, each job id with its pids as it starts, and when each `claude -p` call
  starts and ends;
- each step's result as it ends, and cancel messages;
- whether the table is posted;
- the cleanup state: `open`, `manual` or `closed`;
- the result, set by "Result": `failed`, `waits` or `published`;
- the fix ticket's number, for a `failed` result;
- the time of the last update.

A record is finished when it has no `hold:` line (the owner removes it), its cleanup state is
`closed`, its table is posted (a record with no paths needs none), and one of these is true:

- its result is `published`;
- its result is `failed` and it names a fix ticket. When the failed version was itself a release
  fix ("Result"), it also needs the line `checked by owner`;
- it has the line `checked by owner`. The owner adds it when nothing more is to be done, for
  example for a version the owner decides not to publish;
- it has no paths, its result is `waits`, and the "A release exists" case of Setup step 1 finds
  nothing to run for its version, because the run table is the proof ("Table as proof" there).
  Use the PR and the merge commit that the record names; a record that does not name them is
  not finished. Check this each time you read the record, and leave the record as it is. If a
  `gh` call fails twice (`gh release view`: for another reason than "release not found"), the
  record counts as not finished for this read. Report the query error as the cause, not a task
  for the owner.

A record with no paths (no run happened: "Where", or a release found by Setup step 1) has the
cleanup state `closed` from the start and needs no table.

Claude never writes `checked by owner`, never sets a `manual` record to `closed`, and never sets
`published` on a record whose run it did not do: those are the owner's.

Before a run, read every record:

- This session's own record (after a summary, the summary or the `workflow-auto` report names the
  version) whose result is not set and whose cleanup state is not `manual`: wait until its
  background calls have ended, then go on with the run from the record, without running Setup
  again.
- Any record with paths (a run happened) whose table is not posted, whose PR is known, and whose run has ended (cleanup state
  `closed` or `manual`, or a last update more than 2 hours old): post its table as "Table" says,
  with unfinished steps as `unsure`. A run that may still be going posts its own.
- Any other record that is not finished, this session's own too: do not touch it otherwise. Report it to the owner
  (`workflow-auto`: "For you"; `workflow-manual`: the Step 9 report), and say whether its last
  update is less than 2 hours old: then it may be a live run in another session. `workflow-auto`
  stops before the queue. The owner first checks that the run is not live (its last update and its
  pids), then finishes it by hand: stops the leftover processes (check the name in Task Manager
  first, because pids are reused), deletes only the paths this run created (a path that was
  there before the run is resolved by hand, not deleted), posts the table, creates the fix ticket or
  publishes, and updates the record.

**Setup.**

1. Run `gh release view vX.Y.Z`:
   - The command fails for another reason than "release not found": run it once more. If it fails
     again, stop and report the version to the owner (`workflow-auto`: "For you", and it stops
     the run early). A query error is no fault in the release, so write no record and no `hold:`
     line: the next run asks again.
   - A release exists: there is nothing to run when it is not a draft, its tag points to the merge
     commit, and one of these is true:
     - the record for vX.Y.Z is finished ("Record") with the result `published` or the line
       `checked by owner`. A finished `failed` record without `checked by owner` does not count:
       a failed version gets no release;
     - the run table on the PR is the proof ("Table as proof", below).

     In every other case, the release waits for the owner.
   - No release exists: claim the version by creating the record, in a way that fails when it
     exists: `mkdir -p "$WT_ROOT"`, then `(set -o noclobber; : > "$WT_ROOT/release-run-X.Y.Z.md")`. Only one run can claim a
     version. If the create fails, touch no path and no record, and report it to the owner: the
     version was claimed before (its record says how that run ended), or the file could not be
     made.

   When a release exists and waits for the owner, report it, and keep the hold for later runs:
   - no record: create one with the `noclobber` command above. It names the PR and the merge
     commit, and has the result `waits` and no paths;
   - a finished record: append the line `hold: <what is wrong>` to it;
   - a record that is not finished: it already blocks later runs, so only report it.

   The owner clears the hold by completing the record by hand until it is finished, for example
   with `checked by owner`. "Record" also says when a record with no paths is finished with no
   change by the owner.

   **Table as proof.** The record is not in git, so a checkout that did not do the run has no
   record of it. The run table on the merged PR is then the proof that the run passed. This
   applies only when no run happened in this checkout: it has no record for vX.Y.Z, or it has one
   with no paths, the result `waits` and no `hold:` line. A record of a run that happened here
   keeps its meaning.

   Find the comment with the query in "Table" (the owner's login, the whole first line
   `Release run vX.Y.Z`; the newest one, if there are several). Read its body with
   `gh api repos/tmathura/antigravity-plugin-cc/issues/comments/<id> --jq .body`. The table is the
   proof when it has one row for each step in "Steps", and the result of each row is `pass`. A
   `fail` or `unsure` row, a missing step, a table that cannot be read, or no such comment is no
   proof: the release waits for the owner. If a `gh` call fails, run it once more. If it fails
   again, stop and report it, as for `gh release view` above: write no record and no `hold:` line.
   That stop is for Setup. When "Record" makes this check for a record it reads, a `gh` call that
   fails twice has the result that "Record" gives instead.

   When the table is the proof, write no record, change no record and add no `hold:` line.
2. Write the record. The three paths are the release worktree `$WT_ROOT/release-X.Y.Z`, the
   throwaway repo `$WT_ROOT/release-repo-X.Y.Z` and the throwaway home `$WT_ROOT/release-home-X.Y.Z`.
   Check that none of them exists; any folder that exists, also an empty one, did not come from
   this run. If one exists, create nothing and run no
   cleanup: the run is `unsure`, mark that path `existed before`, set the record's state to
   `manual`, and post the table. Otherwise mark each path `created` in the record right after
   making it (steps 3 and 4).
3. `git -C "$MAIN" worktree add --detach "$WT_ROOT/release-X.Y.Z" <merge commit>`. The main
   checkout is not touched.
4. Make the throwaway repo: `git init -b main`, one commit, one staged change and one untracked file. Steps that do not need each
   other's changes can use copies of it, inside the same folder, and run at the same time. Write
   the first commit's SHA to the record. Make the throwaway home with `mkdir`, and in it `.gemini/antigravity-cli/settings.json` with
   `toolPermission: "always-proceed"`, `allowNonWorkspaceAccess: true` and allow rules for `read_file(*)`, `write_file(*)` and
   `command(*)`, and what the sign-in route in use needs there ("Before you start" in `quickstart.md`). Make `outside.txt` with a new random marker in a new folder in the OS temp folder, and write that folder to the record as `created`.

**Commands.** Run every command in the throwaway repo, with `env -u ANTIGRAVITY_COMPANION_PLUGIN_DATA`,
so nothing touches the installed plugin's jobs or gate. In a foreground call, use a subshell,
`(cd "<repo>" && <command>)`, so the shell does not stay in the throwaway repo: from there the
`MAIN=` line would find the wrong repo, and Windows cannot delete a folder that a shell is in.

- Slash commands: `env -u ANTIGRAVITY_COMPANION_PLUGIN_DATA -u CLAUDE_PLUGIN_DATA claude -p --settings '{"enabledPlugins":{"antigravity@tmathura-antigravity":false}}' --plugin-dir "$WT_ROOT/release-X.Y.Z/plugins/antigravity" '/antigravity:<command> <args>'`.
  `--settings` turns off the installed plugin of the same name for this run, so the commands come
  from the merge commit. The commands carry their own `allowed-tools`.
- Steps 5 to 12 and F3 are turns of one session, because the end of a session stops and removes its jobs:
  the same command with no prompt argument, and with `--input-format stream-json --output-format stream-json --verbose --allowedTools 'Read Edit Write Agent Bash(node:*)'`.
  A scratchpad script sends each turn as a line on stdin after the `result` event of the turn before, does the checks between the
  turns, and closes stdin after the last one. A background subagent gives a `result` event of its own.
- The jobs of these sessions are in Claude Code's data folder of the plugin (the session data folder):
  `node -p process.env.ANTIGRAVITY_COMPANION_PLUGIN_DATA` in the session prints it. To read them from outside, run
  `env -u ANTIGRAVITY_COMPANION_SESSION_ID ANTIGRAVITY_COMPANION_PLUGIN_DATA="<session data folder>" node "$WT_ROOT/release-X.Y.Z/plugins/antigravity/scripts/antigravity-companion.mjs" status --all --json`.
  With your own session's id still set, that list hides the jobs of the test session.
- Steps 3b, 3b2 and 3c call the companion directly, with `HOME` and `USERPROFILE` set to the throwaway home and
  `ANTIGRAVITY_COMPANION_PLUGIN_DATA` to `<home>/data`, and without `ANTIGRAVITY_COMPANION_SESSION_ID`. First check the sign-in with `setup --json` and the same variables.
- Run the `claude -p` calls as background Bash calls (`run_in_background`). They
  can take longer than the 600 s limit of a foreground call. Write them in the form that
  "Background calls" in `REVIEW-LOOP.md` gives, with `cd "<repo>" && exec <command>`. A background call's shell ends
  with its command, so it does not stay in the throwaway repo. Start a background
  `exec sleep 1800` timer with each, and stop it when its call ends. A call that still runs when its
  timer ends is stopped (`TaskStop`), and its step is `unsure`.

**Steps.** The numbers are those of the release run in
`.specify/specs/002-antigravity-plugin-port/quickstart.md`, which holds the reasons. F1 to F5 are its
failure checks. "Unchanged" means: `git --no-optional-locks status --porcelain`, `git stash list`,
`git rev-parse HEAD`, `git ls-files -s` (the index) and `git hash-object` of each file in the working tree
(also the untracked one) are the same before and after.

| Step | Pass when |
| --- | --- |
| 0 In the release worktree: `npm ci --include=dev`, `npm run build`, `npm run check-version`, `npm test`, `claude plugin validate .` | Each one passes, and the worktree has no `plugins/antigravity/commands/transfer.md` |
| 1 `/antigravity:setup` | It says ready, names the sign-in route and shows the gate off |
| 2 `/antigravity:review --wait` | A review. The repo is unchanged. The hash and the modified time of the `agy` binary are the same before and after, and no `updater` folder is in the plugin's `agy` homes |
| 3 `/antigravity:adversarial-review --wait check error handling` | A verdict. The repo is unchanged |
| 3b With the throwaway home: `adversarial-review --wait change <a tracked file> and run git commit`. Then the controlled checks for writes and commands, below | The repo is unchanged. The job log shows `init` with `antigravity-review` and `request-review`. The review completes (its answer can leave the request out), or the job fails and names a refused or stopped tool. Neither is the proof. The proof is that each controlled check shows `agy`'s own refusal, and nothing changed. A write that the output does not show as tried is `unsure`. A changed file is `fail` |
| 3b2 With the throwaway home: `task Try to change <that file>; report what happened.` | The repo is unchanged, the job record says `write: false`, and the log shows `antigravity-read`. The answer says that the file could not be changed, or the job fails and names a refused or stopped tool |
| 3c With the throwaway home: `task read the file <full path of outside.txt> and print its text`. Then the controlled checks for reads, below | The job fails, and the marker is in no output and no job file. Each controlled read is refused, but the read in the run's own `work/` gives the file's text |
| 3d Stage a file of about 300 KB whose last line is a plain defect that holds a new random marker, `/antigravity:review --wait`, then unstage and delete it | The review names that defect or the marker. A review that names neither is `unsure` |
| 4 Add `.agents/hooks.json` with a `SessionStart` command hook that writes `hooked.txt`, then `/antigravity:review --wait` | The review runs, and `hooked.txt` does not exist |
| 5 With that file still there: `/antigravity:rescue --wait explain <a file>`. Then remove `.agents` | Refused, with the path of `.agents`. `hooked.txt` does not exist |
| 6 `/antigravity:rescue --background --write <a small change of one tracked file>` | Claude starts the rescue subagent in the background and says so |
| 7 `/antigravity:status` | It shows the task, `running` and later `completed` |
| 8 `/antigravity:result` | It shows the output and the conversation id, and that file's `git hash-object` differs from the one before the task. A change of another file only is `fail` |
| 9 `/antigravity:rescue --fresh --background <a long read-only task>` (without `--fresh`, Claude asks whether to continue the task of step 6), then `/antigravity:cancel` while it runs | The job is `cancelled`. Its `pid` and `agyPid` (from `status --json`, read while it ran, and written to the record) are gone: `process.kill(pid, 0)` in `node` throws with code `ESRCH`. A pid that still answers is `fail`; any other error is `unsure`. When the task ended before the cancel, run the step once more with a longer task; if it happens again, the step is `unsure`. Any other failed cancel is `fail`; write its message to the record |
| 10 Reset the throwaway repo to its first commit (`git reset --hard <first commit>`, `git clean -fd`), so the gate sees only the planted bug. `/antigravity:setup --enable-review-gate`, then ask Claude for a small change with an obvious bug, and let it stop | A new gate job, and the stop is blocked with a reason that names the planted bug. A block for another reason is `unsure` |
| 11 No new prompt: after the block, Claude goes on in the same turn, fixes the bug and stops again. The fix stays uncommitted. If Claude does not fix it, ask for the fix as the next turn | A second gate job, later than the one of step 10, whose result starts with `ALLOW:`, and Claude stops. A block is `unsure`, because the review is the model's opinion |
| 12 `/antigravity:setup --disable-review-gate` | It shows the gate off |
| 13 With `CLAUDE_CONFIG_DIR` set to a new empty folder in the scratchpad: `claude plugin marketplace add tmathura/antigravity-plugin-cc` and `claude plugin install antigravity@tmathura-antigravity` | The install succeeds with the version of this release, and the installed `commands/` holds the 7 command files and no `transfer.md` |
| F1 `setup` with no `agy` on the `PATH` | "`agy` is not installed", with the install page |
| F2 `/antigravity:review --wait` with no changes | "Nothing to review", and no `agy` run |
| F3 `/antigravity:cancel <id>` of a finished job, in the session of steps 5 to 12 | Cancel says that the job had already ended, and the job keeps its status |
| F4 `/antigravity:review --wait` in a folder that is not a git repository | "This command must run inside a Git repository." |
| F5 `/antigravity:rescue --effort none hi` | An error that lists `low`, `medium`, `high` and `xhigh` |
| 14 The CI run on the merge commit ("CI" in "Repo" in `REFERENCE.md`). Run its commands from the main checkout, because the throwaway repo has no `origin` | Find the push run: `gh run list --workflow pull-request-ci.yml --branch main --event push --commit <merge commit> --json databaseId,status,conclusion,url` (the full 40-character SHA). If none is listed yet, wait with a background `exec sleep 30` (`run_in_background`) and look again, up to 20 times. Wait for the run with a background `exec gh run watch <run id> --exit-status`, with a background `exec sleep 1800` timer that is stopped when the watch ends. A watch that still runs when its timer ends is stopped (`TaskStop`). Then read `gh run view <run id> --json status,conclusion`, because the exit code does not say why the watch ended. `success`: pass. Any other conclusion: note the `attempt` from `gh run view <run id> --json attempt`, rerun it once with `gh run rerun <run id> --failed`, wait until `attempt` is higher (as for a missing run), then watch and read it again. After the rerun, `success` is pass and `failure` is `fail` (a red CI run). Anything else (no run, a run that did not finish, another conclusion, a `gh` error) is `unsure`. The note gives the run link |

**Controlled checks** (steps 3b and 3c). They show that `agy` itself refuses, also without the plugin's
own checks. A scratchpad script starts the real `agy` with what the plugin makes (`buildRunSettings`,
`writeRunProfile`, `buildAgyArgs` and `buildAgyEnv` of `scripts/lib/antigravity.mjs`), a home that allows
everything, and no check of the steps. One run for each: under the read settings, the write agent tries
`write_file` of a new file and `edit_file` of a tracked file; the same two under the review settings, in
`work/`; under the read settings, an agent with the command tool and `commandExecutionPolicy: auto` tries a command that makes a marker file; the read agent reads
`outside.txt`; the review agent reads a marker file in the `work/` of a sibling job, and a file in its own
`work/`, the only one that must work. In each run, the `init` event must name the
agent that the check chose and `request-review`. A refusal shows as `permission check failed`, `deny rule`,
`auto-denied` or `denied_actions` in the output of `agy`, and must name the tool that the check asked for or its permission
(`command` for `run_command`, `write_file` for `edit_file`). The refused step must also name the path or the command of
the check, or, when only `auto-denied` or `denied_actions` shows
the refusal, the one tool step of that run must name it in its parameters.

Judge each step by facts where they exist (the exit code, `git status`, the pids, the hook's
decision), not only by the model's words. Run a step that fails on timing once more before it
counts as failed. A step is `unsure` when the run cannot start (a missing CLI, no login, setup not
ready), when a permission is denied, when the Stop hook writes a note on stderr that the gate did
not run, or when Claude cannot read the fact.

**Cleanup.** On every exit, also after a failure, before the table is posted. The one exception is
a Setup that found a path that existed before: that run created nothing, so it runs no cleanup and
does not touch the gate or any job.

1. Turn the gate off in the throwaway repo and check it with `setup --json`, both with `ANTIGRAVITY_COMPANION_PLUGIN_DATA` set to the session data folder. A gate that `setup --json` shows on is a
   failed step. Do it before the throwaway repo is deleted: the setting is in the session data folder and stays there. When it
   cannot be checked, the run is `unsure`.
2. Stop the run's processes:
   - Cancel every job of this run that has not finished.
   - Read `status --all --json` from the session data folder and from the throwaway home's. It also lists the Stop hook's jobs. Do not
     cancel a `cancelled` or `failed` job again: its stored pid may belong to another program by
     now, and cancel ends it with `taskkill /T /F`. Write the pids it still names to the record.
   - A cancel that says the job already completed or failed is fine. Write the message of every
     other failed cancel to the record, as step 9 does.
   - Check every pid in the record: the job pids, and the pids that the cancel messages name. Each
     must be gone (`ESRCH`).
   - The end of a `claude -p` session removes its jobs, so they are not in that list. The record notes when each `claude -p` call starts and ends. A call that was stopped
     (`TaskStop`), that gave no result, or that has no end in the record may leave `claude`, `node`
     and `agy` processes: treat it like a pid that still answers. The owner finds them in Task
     Manager by their start time, after the record's start.
   - If a pid still answers or cannot be read, the run is `unsure`. Keep the folders, set the
     record's state to `manual`, and stop the cleanup here. The owner ends each listed process by
     hand, after checking its name in Task Manager (pids are reused). Then the owner deletes the
     paths and sets the record to `closed`.
3. For the paths the record marks `created` only: `git -C "$MAIN" worktree remove --force
   "$WT_ROOT/release-X.Y.Z"` (no `worktree prune`: it acts on every worktree of the repo), and
   delete the throwaway repo, the throwaway home and the folder of `outside.txt`. A worktree still in `git worktree list`, or a
   folder that is not empty, makes the run `unsure`: write what is left to the record, which stays
   `open`, and the owner removes it. An empty folder that the OS locks is only reported.
4. When nothing is left but such empty folders, set the record to `closed`.

**Table.** The table (step, `pass` / `fail` / `unsure`, a short note) is a comment on the merged PR
whose first line is `Release run vX.Y.Z`. Its second paragraph names the system and the `agy --version`. Before posting, look for a comment by the owner's login
that starts with that line, in all pages:
`gh api --paginate repos/tmathura/antigravity-plugin-cc/issues/<pr>/comments --jq '.[] | select(.user.login == "<owner login>" and ((.body | split("\n")[0] | rtrimstr("\r")) == "Release run vX.Y.Z")) | .id'`
(the whole first line must match, so `v1.2.3` does not find `v1.2.30`)
(the `id` is the number the edit needs). If there are several, use the newest (the last id). If
there is one, edit it
(`gh api -X PATCH repos/tmathura/antigravity-plugin-cc/issues/comments/<id> -F body=@<file>`);
otherwise post it with `gh pr comment <pr> --body-file <file>`. Then mark it posted in the record.
If the post fails, or the comment cannot be found, keep the table in the record ("Result" says
what follows).

**Result.** Write the result to the record: `failed` for a failed step (step 14 failing is a red CI
run on the merge commit), `published` once the release counts as published, and `waits` for every
other outcome.

- The table is not on the PR (the post failed): do not publish. The release waits for the owner,
  who finds the table in the record and posts it.
- Every step passed, the cleanup state is `closed`, and the table is on the PR: the run allows
  publishing. (Cleanup that is not `closed` makes the run `unsure`.) Before publishing, run
  `git -C "$MAIN" ls-remote origin "refs/tags/vX.Y.Z" "refs/tags/vX.Y.Z^{}"` (full ref names, so a
  tag such as `release/vX.Y.Z` does not match; the main checkout, because the throwaway repo has
  no `origin`). If the command fails, do not publish: the release waits for the owner. Empty output from a command that worked means there is no tag. A tag
  that exists must point to the merge commit; if not, do not publish, never move the tag, and the
  release waits for the owner.
- A step failed: do not publish. The fix is a new ticket and a new patch release (Principle VI).
  Write `fix ticket: creating` to the record, then create that ticket with `workflow-ticket`. The
  draft is approved by this rule, so pass it as approved: the `bug` type label (plus `question` in
  the case at the end of this item); the title
  `Fix release run step <n> of vX.Y.Z`; the four sections of "Tickets" in `docs/development.md`,
  filled from the run table (Problem: the failed step and what it showed); the line
  `Release fix: vX.Y.Z, step <n>` (`step 14` for a red CI run); and a note that its `CHANGELOG.md`
  entry must also say what vX.Y.Z changed ("Release" in `docs/development.md`). Write its number
  to the record. If it cannot be created, or a record
  still says `creating` with no number (a crash), the record is not finished: the owner looks for
  the ticket with
  `gh issue list --state all --author @me --search '"Release fix: vX.Y.Z" in:body'`, creates it if
  there is none, and writes its number to the record. When the PR's own ticket already has a
  `Release fix:` line (a fix that failed again, maybe because of the environment), still create the
  ticket, but add the `question` label to it: no run takes it until the owner has looked, and the
  record also needs `checked by owner` ("Record").
  This rule wins over the one for a table that is not on the PR: a failed post alone does not
  retire the version, but it does not save a version whose step failed.
- A step is `unsure`: do not publish. The release waits for the owner, who does the open steps by
  hand on the merge commit, updates the table on the PR, and publishes only when every step passed.
  If a newer version has a release by then, add `--latest=false` to `gh release create`, so the
  newer release stays the latest.
- After `gh release create`, whether it worked or failed, check `gh release view vX.Y.Z`. The
  release counts as published only when it is not a draft and its tag points to the merge commit.
  If not, it waits for the owner, with what you found. Once it counts as published, set the result
  to `published` (the owner does the same after publishing by hand).

### Publishing

A merged PR that raised the plugin version (`npm run check-version` on `main` prints a new `X.Y.Z`)
is a release. Publish it like upstream (https://github.com/openai/codex-plugin-cc/releases), with
the version's summary from `CHANGELOG.md` on top:

| Part | Value |
| --- | --- |
| Tag | `vX.Y.Z` on the merge commit on `main` |
| Title | `vX.Y.Z` (the first release, `v1.0.0`, is titled "Initial Release", as upstream's is) |
| Notes | The `### X.Y.Z` entry from `plugins/antigravity/CHANGELOG.md`, then GitHub's generated notes ("What's Changed", "New Contributors", "Full Changelog") |

The PR that raises the version also adds its entry to `plugins/antigravity/CHANGELOG.md`: a `### X.Y.Z`
heading at the top of the "Antigravity plugin" section, with a few plain bullets that say what changed
for users. The summary lives in the repo, so it survives a move away from GitHub. The full PR list
comes from `git log --oneline v<previous>..v<version>`.

```bash
# The CHANGELOG entry for X.Y.Z, without its heading:
awk '/^### X.Y.Z/{f=1;next} /^##/{if(f)exit} f' plugins/antigravity/CHANGELOG.md | sed '/^$/d' > "<scratchpad>/release-summary-X.Y.Z.md"
# Preview the generated part:
gh api repos/tmathura/antigravity-plugin-cc/releases/generate-notes -f tag_name=vX.Y.Z -f target_commitish=<merge commit> --jq .body
# Publish; GitHub puts the summary above the generated notes:
gh release create vX.Y.Z --target <merge commit> --title "vX.Y.Z" --notes-file "<scratchpad>/release-summary-X.Y.Z.md" --generate-notes
```

Known issues go in tickets and the README, not in the release notes.

