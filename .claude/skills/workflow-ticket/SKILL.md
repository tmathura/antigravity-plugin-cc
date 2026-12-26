---
name: workflow-ticket
description: Create a GitHub issue on tmathura/antigravity-plugin-cc from a drafted ticket in the repo's ticket format (docs/development.md "Tickets"), with its one type label, and print its number.
argument-hint: "<drafted ticket, or nothing to use the draft in the conversation>"
---

# workflow: ticket

First read the repo's `.claude/skills/workflow-common/REFERENCE.md`, as its "Reading these files"
says. Act at once: the user already approved the draft in `workflow-manual`.

A case not covered here: stop and ask.

## Input

The draft comes from `$ARGUMENTS`, or from the last approved draft in the conversation. It follows
"Tickets" in `docs/development.md`: a title, a body, and its one type label, which is passed apart from
the body. It can also name a Spec Kit planning folder in the main checkout that has no issue number
yet: `.specify/specs/<name>/` or `.specify/bugs/<slug>/`.

An existing issue (`#<n>`) with a planning folder, in place of a draft, means that step 4 stopped
earlier. Then do only step 4, and first read "A stopped step 4 of workflow-ticket" in `RECOVERY.md`.
Never create that issue again.

Use only labels from REFERENCE.md. Do not create new ones.

## Steps

Before step 1 (not when you do only step 4), check the draft against "Tickets": the title rule, the
four sections in order, `- [ ]` items under `## Acceptance criteria`, and exactly one type label
(`documentation`, `bug` or `enhancement`). If a check fails, or there is no approved draft, stop, say
which, and do not create the issue.

1. Write the body (from `## Problem` to the end, with no title or label line) to
   `<scratchpad>/issue-body.md`. Read it and the title for "What may not get out" in
   `.claude/skills/workflow-common/SENSITIVE-TEXT.md`, and take out what you find.
2. Create the issue with its type label. Repeat `--label` for any other label from "Tickets":

   ```bash
   gh issue create -R tmathura/antigravity-plugin-cc \
     --title '<title>' \
     --body-file "<scratchpad>/issue-body.md" \
     --assignee "@me" \
     --label "<label>"
   ```

3. Take the number from the URL that comes back. Print the URL and `#<n>`. Check that
   `gh issue view <n> -R tmathura/antigravity-plugin-cc --json labels,assignees` shows exactly one type
   label, the one that was passed in, and you as the assignee. If not, fix it once with
   `gh issue edit <n> -R tmathura/antigravity-plugin-cc --add-label <type> --remove-label <other type>`
   (or `--add-assignee @me`), and check again. If it still does not match, stop and report the
   mismatch, and say that `#<n>` exists. A retry starts at this step: never create the issue again.
4. **If a planning folder was named,** add the issue number to it, as "Folder names" in
   `docs/development.md` says. `NNN` is `<n>` padded to 3 digits (`printf '%03d' <n>`). Start each
   Bash call with the `MAIN=` line from REFERENCE.md, and give every path from `$MAIN`. If this step
   stops, the issue exists: do "A stopped step 4 of workflow-ticket" in `RECOVERY.md`.
   - Check that the folder is untracked (`git -C "$MAIN" ls-files <folder>` prints nothing) and that
     `NNN-<name>` (or `NNN-<slug>`) does not exist. If not, stop and report. Then
     `mv "$MAIN/.specify/specs/<name>" "$MAIN/.specify/specs/NNN-<name>"` (or the same in
     `$MAIN/.specify/bugs/`).
   - With the file tools, change each place in its files that names the folder to the numbered name:
     every `.specify/specs/<name>` (or `.specify/bugs/<slug>`) that is not followed by a letter, a
     digit or `-`; the `Slug` line in `assessment.md`; and the `**Feature Branch**` line in `spec.md`
     and the `**Branch**` line in `plan.md`, if they hold the bare name. For a spec, write
     `{"feature_directory": ".specify/specs/NNN-<name>"}` to `$MAIN/.specify/feature.json`.
   - For a spec, also change the root form of the path: `specs/<name>` or `/specs/<name>`, also with
     `NNN-`, with no `.specify/` in front. In each line that the root-form `grep` below prints, change
     only that path, from its leading `/` (if it has one) to the end of the name, to
     `.specify/specs/NNN-<name>`. Leave the rest of the line as it is: a path that already has
     `.specify/` in front, `docs/specs/<name>` and `specs/<name>-two` are not this form.
   - Check the result. If a check fails, fix the files and check again.
     - No old path is left. This prints nothing: `grep -rnE '\.specify/specs/<name>([^A-Za-z0-9-]|$)'
       "$MAIN/.specify/specs/NNN-<name>"` (for a bug: `'\.specify/bugs/<slug>([^A-Za-z0-9-]|$)'` in
       `"$MAIN/.specify/bugs/NNN-<slug>"`).
     - For a spec, no root form is left. This prints nothing:
       `grep -rnE '(^|[^A-Za-z0-9._/-])/?specs/(NNN-)?<name>([^A-Za-z0-9-]|$)' "$MAIN/.specify/specs/NNN-<name>"`.
       And no path got `.specify/` twice. This prints nothing:
       `grep -rnF '.specify/.specify/' "$MAIN/.specify/specs/NNN-<name>"`.
     - The new names are set. For a bug: the line `- **Slug**: NNN-<slug>` in `assessment.md`. For a
       spec: the `**Feature Branch**` and `**Branch**` lines that held the bare name, and
       `$MAIN/.specify/feature.json`.
   - Set the folder line in the issue. Read the current body
     (`gh issue view <n> -R tmathura/antigravity-plugin-cc --json body --jq .body`) into
     `<scratchpad>/issue-body.md`. If the command fails or the body is empty, stop and report: never
     edit the issue from a body you could not read. The expected line is `Spec: .specify/specs/NNN-<name>/`
     or `Bug notes: .specify/bugs/NNN-<slug>/`. A folder line is a line that starts with `Spec:`
     or `Bug notes:` and holds a `.specify/specs/` or `.specify/bugs/` path; compare lines without a
     trailing `\r` or spaces. Leave every other line alone. Count the folder lines first:
     - more than one: stop and report;
     - one, equal to the expected line and already the last non-blank line: nothing to change;
     - one, anywhere else or with another path: remove it, with any blank lines it leaves at the end;
     - then, if the body changed or had no folder line, append the expected line after a blank line.

     Only when you changed the body, run `gh issue edit <n> -R tmathura/antigravity-plugin-cc
     --body-file "<scratchpad>/issue-body.md"`. On every run, read the body again. It must have exactly
     one folder line, the expected one, as its last non-blank line, and no old unnumbered path (the
     first `grep -E` pattern above). If the old path is still in other text of the body, stop and report
     it; do not edit that text.
   - Print the new folder path. Later steps use it.
5. Change nothing else on the issue: no milestone or project. The PR's `Closes #<n>` closes
   it when it merges.
