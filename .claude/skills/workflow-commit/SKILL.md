---
name: workflow-commit
description: Commit staged changes on a antigravity-plugin-cc ticket branch with the "[#n] Imperative description" subject and the session's Co-Authored-By trailer, if it gives one. Never commits on main.
argument-hint: "[imperative description] [-- commit body]"
---

# workflow: commit

First read the repo's `.claude/skills/workflow-common/REFERENCE.md`, as its "Reading these files"
says. Follow its "Commit and push rules".

A case not covered here: stop and ask.

## Input

`$ARGUMENTS`: an optional one-line description. It can be followed by `--` and a commit body.

`--allow-empty` as the first word, before the description, marks a review round commit with no
change (`REVIEW-LOOP.md` "Code review round"). If a file is staged, stop and report it. A changed or
new file that is not staged does not stop the commit: name it in the report. Skip steps 3 and 4, and
commit with `--allow-empty` in step 7.

## Steps

1. **Check the branch.** If `git branch --show-current` is `main` or empty, stop. Take `<n>` from the
   branch name `<type>/<n>-<slug>`, or `export/<n>-history` for an export. If the name does not match, stop
   and report.
2. **Look at the changes** with `git status` and `git diff --staged`.
3. **Stage the changes.** Never stage a change that was left out of the commit on purpose: when a
   command below would stage one, stop and report it before you stage anything. When `git add` fails,
   stop and report.
   - With a passed file list, stage those files by name (`git add -- <files>`), also when something
     is staged already. Leave out of the command a file whose deletion is staged already, because git
     then stages none of the list.
   - With no list, when something is staged, keep what is staged. If this ticket also has changes that
     are not staged, also in a file that is staged in part, ask: **Stage them too (Recommended)** /
     **Leave them out**.
   - With no list, when nothing is staged, ask: **Stage tracked changes with `git add -u`
     (Recommended)** / **Stop**.
   - Then read `git status --porcelain --untracked-files=all`. Stage each change that you made
     for this ticket and did not leave out on purpose. Ask whether any other change belongs to this
     ticket. Stage it if it belongs, and leave it alone if not.
   - If there is nothing to commit at all, say so and stop.
4. **Check bug notes.** When a file under `.specify/bugs/` other than a `review.md` that
   `spec-review-page` built is staged, read
   `.claude/skills/workflow-common/BUG-TRIAGE.md` and check the staged text as its "Input" rule says.
5. **Write the message.**
   - Subject: `[#<n>] <Imperative description>` (see "Naming" in REFERENCE.md). If no description was
     passed, write one from the staged diff.
   - Body: the text after `--`, wrapped at 72 characters. It is optional. Do not wrap the lines of a
     round's record ("The record" in `REVIEW-LOOP.md`) and an `Analyze:` line.
   - Trailer: from "Naming" in REFERENCE.md.
6. **Ask only if you wrote the description yourself.** Show the message and ask: **Commit
   (Recommended)** / **Edit the subject** / **Stop**. A description that was passed in needs no
   question.
7. **Commit.** Write the message to `<scratchpad>/commit-msg.txt` with the file tool, not with a
   shell heredoc:

   ```text
   [#<n>] <Imperative description>

   <optional body>

   <trailer from "Naming" in REFERENCE.md, if there is one>
   ```

   Do "The check of a text" in `.claude/skills/workflow-common/SENSITIVE-TEXT.md` on this file. Then run
   `git commit -F "<scratchpad>/commit-msg.txt"`, or with `--allow-empty`, run
   `git commit --allow-empty -F "<scratchpad>/commit-msg.txt"`. On an export branch, add this to the same call,
   for the record of `EXPORT.md`:
   `&& printf 'commits: %s\n' "$(git rev-parse HEAD)" >> "<scratchpad>/export-<n>.md"`.

8. **Check** with `git status` and `git log -1 --oneline`. Report the hash, the subject and
   each change that was left out.

Do not push. `workflow-pr` pushes.
