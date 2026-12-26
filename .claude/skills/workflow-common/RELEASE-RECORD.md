# workflow: release run records

## Tag check

Every check of where the tag `vX.Y.Z` points is this one check:

1. Run `git -C "$MAIN" ls-remote origin "refs/tags/vX.Y.Z" "refs/tags/vX.Y.Z^{}"`. A command that
   fails is a failed check, never "no tag".
2. Use only the lines whose name is exactly one of these two, because `ls-remote` also matches a
   longer name that ends in it. With no such line, there is no tag.
3. The tag's commit is the SHA on the `^{}` line (an annotated tag). With no `^{}` line, it is the
   SHA on the other line.
4. Compare it with the full SHA of the merge commit.

## Record

**Record.** Keep a record in `$WT_ROOT/release-run-X.Y.Z.md`, not in a session's scratchpad, so that a
new session can find it. The record is the version's claim and its history, so it is never deleted. It
holds:

- the PR and its ticket, the version and the merge commit;
- the three paths of Setup step 2 in `RELEASE.md`, each marked `created` once this run made it, or
  `existed before` when Setup found it there; and the throwaway repo's first commit;
- the companion session id, each job id with its pids as it starts, and when each `claude -p` call
  starts and ends;
- each step's result as it ends, and cancel messages;
- whether the table is posted;
- the cleanup state: `open`, `manual` or `closed`;
- the result, set by "Result" in `RELEASE.md`: `ready` (the run allows publishing, and the release is
  not published yet), `failed`, `waits` or `published`;
- only when the owner is asked whether to publish (every mode but `workflow-auto` without
  `--ask-merge`): `publish answer: waiting`, written in the same update as `ready`, or just before the
  question when a `ready` record has no such line. Replace `waiting` with the answer, `Publish` or
  `Not now`, before anything acts on it;
- the fix ticket's number, for a `failed` result;
- the time of the last update.

A record is finished when it has no `hold:` line (the owner removes it), its cleanup state is
`closed`, its table is posted (a record with no paths needs none), and one of these is true:

- its result is `published`;
- its result is `failed` and it names a fix ticket. When that ticket must get
  the `question` label ("Result" in `RELEASE.md`), it also needs the line `checked by owner`;
- it has the line `checked by owner`. The owner adds it when nothing more is to be done, for
  example for a version the owner decides not to publish;
- it has no paths, its result is `waits`, and the "A release exists" case of Setup step 1 finds
  nothing to run for its version, because the run table is the proof ("Table as proof", below).
  Use the PR and the merge commit that the record names; a record that does not name them is
  not finished. Check this each time you read the record, and leave the record as it is. If a
  `gh` call fails twice (`gh release view`: for another reason than "release not found"), the
  record counts as not finished for this read. Report the query error as the cause, not a task
  for the owner.

A record is never finished when it cannot be read, or when its cleanup state, its result or its
`publish answer` is a word not listed above, or is there twice with different words. Change nothing in
it and publish nothing. Only the last point of the list below applies to it. A result that is not set
yet is normal for a run that goes on.

A record with no paths (no run happened: "Where" in `RELEASE.md`, or a release found by Setup step 1)
has the cleanup state `closed` from the start and needs no table.

Claude never writes `checked by owner`, never sets a `manual` record to `closed`, and never sets
`published` on a record whose run it did not do, except for a `ready` record as below: those are the
owner's.

Before a run, read every record:

- This session's own record (after a summary, the summary or the `workflow-auto` report names the
  version) whose result is not set and whose cleanup state is not `manual`: wait until its
  background calls have ended, then go on with the run (`RELEASE.md`) from the record, without running
  Setup again.
- Any record with paths (a run happened) whose table is not posted, whose PR is known, and whose run
  has ended (cleanup state `closed` or `manual`, or a last update more than 2 hours old): post its
  table as "Table" in `RELEASE.md` says, with unfinished steps as `unsure`. A run that
  may still be going posts its own.
- A record that is not finished, has the result `ready` and has no `hold:` line, when it is this
  session's own or its last update is more than 2 hours old: first look at the release. When it counts
  as published ("Result" in `RELEASE.md`), set `published`, and do point 8 as "Result" says. Otherwise go
  by its `publish answer`:
  - `Publish`: publish as "Publishing" in `RELEASE.md` says, with its checks.
  - `Not now`: do not publish. The release waits for the owner.
  - `waiting`: ask again, as Step 9, point 7 of `workflow-manual` does. `workflow-auto`
    without `--ask-merge` does not ask and does not publish: the release waits for the owner.
  - No such line: nobody was asked. `workflow-auto` without `--ask-merge` publishes. Every other mode
    asks in the same way.
- A record that is not finished, has the result `failed`, still says `fix ticket: creating` and has no
  `hold:` line, when it is this session's own or its last update is more than 2 hours old: look for the
  ticket, and create it when there is none, as "Result" in `RELEASE.md` says.
- Any other record that is not finished, this session's own too, and a `ready` one that still waits for
  the owner: do not touch it otherwise. Report it to the owner (`workflow-auto`: "For you";
  `workflow-manual`: the Step 9 report), and say whether its last update is less than 2 hours old: then
  it may be a live run in another session. `workflow-auto` stops before the queue. The owner
  first checks that the run is not live (its last update and its pids), then finishes it by hand: stops
  the leftover processes (check the name in Task Manager first, because pids are reused), deletes only
  the paths this run created (a path that was there before the run is resolved by hand, not deleted),
  posts the table, creates the fix ticket (after the look for it in "Result" in `RELEASE.md`) or
  publishes, and updates the record.

## Setup step 1

1. Run `gh release view vX.Y.Z`:
   - The command fails for another reason than "release not found": run it once more. If it fails
     again, stop and report the version to the owner (`workflow-auto`: "For you", and it stops
     the run early). Write no record and no `hold:` line: the next run asks again.
   - A release exists: there is nothing to run when it is not a draft, its tag points to the merge
     commit ("Tag check", above), and one of these is true:
     - the record for vX.Y.Z is finished ("Record") with the result `published` or the line
       `checked by owner`. A finished `failed` record without `checked by owner` does not count:
       a failed version gets no release;
     - the run table on the PR is the proof ("Table as proof", below).

     A tag check that fails is run once more. If it fails again, do as for a failed `gh release view`,
     above. In every other case, the release waits for the owner.
   - No release exists: claim the version by creating the record, in a way that fails when it
     exists: `mkdir -p "$WT_ROOT"`, then `(set -o noclobber; : > "$WT_ROOT/release-run-X.Y.Z.md")`.
     If the create fails, touch no path and no record, and report it to the owner: the version was
     claimed before (its record says how that run ended), or the file could not be made.

   When a release exists and waits for the owner, report it, and keep the hold for later runs:
   - no record: create one with the `noclobber` command above. It names the PR and the merge
     commit, and has the result `waits` and no paths;
   - a finished record: append the line `hold: <what is wrong>` to it;
   - a record that is not finished: only report it.

   The owner clears the hold by completing the record by hand until it is finished, for example
   with `checked by owner`.

   **Table as proof.** The record is not in git, so another checkout has no record of the run. The run
   table on the merged PR is then the proof that the run passed. This applies only when no run happened
   in this checkout: it has no record for vX.Y.Z, or it has one with no paths, the result `waits` and no
   `hold:` line.

   Find the comment with this query, in all pages (the owner's login, the whole first line
   `Release run vX.Y.Z`; the newest one, if there are several):
   `gh api --paginate repos/tmathura/antigravity-plugin-cc/issues/<pr>/comments --jq '.[] | select(.user.login == "<owner login>" and ((.body | split("\n")[0] | rtrimstr("\r")) == "Release run vX.Y.Z")) | .id'`.
   Read its body with
   `gh api repos/tmathura/antigravity-plugin-cc/issues/comments/<id> --jq .body`. The table is the
   proof when it has one row for each of the steps 0, 1, 2, 3, 3b, 3b2, 3c, 3d, 4 to 14 and F1 to F5,
   the result of each row is `pass`, and the text before the table names the merge commit of the release:
   `Merge commit: <full SHA>`, or the form `` Merge commit `<full SHA>` ``. In any other case, also with
   no such comment, a table that cannot be read, no commit or another commit, it is no proof: the
   release waits for the owner. If a `gh` call fails, run it once more. If it fails again, stop and
   report it, as for `gh release view` above: write no record and no `hold:` line. (When "Record" makes
   this check for a record it reads, "Record" says what a `gh` call that fails twice means.)

   When the table is the proof, write no record, change no record and add no `hold:` line.

## Step 14 of the release run

| Step | Pass when |
| --- | --- |
| 14 The CI run on the merge commit ("CI" in the table of "Repo" in `REFERENCE.md`). Run its commands from the main checkout, because the throwaway repo has no `origin` | Find the push run: `gh run list --workflow pull-request-ci.yml --branch main --event push --commit <merge commit> --json databaseId,status,conclusion,url` (the full 40-character SHA). If none is listed yet, wait with a background `exec sleep 30` (`run_in_background`) and look again, up to 20 times. Wait for the run with a background `exec gh run watch <run id> --exit-status`, with a background `exec sleep 1800` timer that is stopped when the watch ends. A watch that still runs when its timer ends is stopped (`TaskStop`). Then read `gh run view <run id> --json status,conclusion`. `success`: pass. Any other conclusion: note the `attempt` from `gh run view <run id> --json attempt`. When it is higher than 1, the one rerun was used, maybe in an earlier session: start no other one. When it is 1, rerun it once with `gh run rerun <run id> --failed`, wait until `attempt` is higher (as for a missing run), then watch and read it again. Once the one rerun was used, `success` is pass and `failure` is `fail` (a red CI run). Anything else (no run, a run that did not finish, another conclusion, a `gh` error) is `unsure`. The note gives the run link |
