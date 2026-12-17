---
name: workflow-ticket
description: Create a GitHub issue on tmathura/antigravity-plugin-cc from a drafted ticket in the repo's ticket format (docs/development.md "Tickets"), with its one type label, and print its number.
argument-hint: "<drafted ticket, or nothing to use the draft in the conversation>"
---

# workflow: ticket

First read the repo's `.claude/skills/workflow-common/REFERENCE.md`, as its "Reading these files" says: once, and again after each summary of the conversation or change of checkout. Act at once: the user already
approved the draft in `workflow-manual`.

## Input

The draft comes from `$ARGUMENTS`, or from the last approved draft in the conversation. It follows
"Tickets" in the repo's `docs/development.md`: a title, a body, and its one type label, which is
passed apart from the body. If this is not a resume (below): stop and say so when there is no
approved draft, or when the draft has no type label, more than one, or one that is not `documentation`,
`bug` or `enhancement`.

It can also name a Spec Kit planning folder in the main checkout that has no issue number yet:
`.specify/specs/<name>/` or `.specify/bugs/<slug>/`.

To finish step 4 after it stopped (a resume), pass the existing issue (`#<n>`) and the planning
folder by its name without the number, as first given, instead of a draft. Then skip steps 1 to 3,
and do not create an issue.

Use only labels from REFERENCE.md. Do not create new ones.

## Steps

Before step 1 (not on a resume), check the draft against "Tickets": the title rule, the four
sections in order, and `- [ ]` items under `## Acceptance criteria`. If a check fails, stop, say
which, and do not create the issue.

1. Write the body (from `## Problem` to the end, with no title or label line) to
   `<scratchpad>/issue-body.md`.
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
   (or `--add-assignee @me`), check again. If it still does not match, stop and report the mismatch,
   and say that `#<n>` exists, so the skill must not be run again to create it.
4. **If a planning folder was named,** add the issue number to it, as "Folder names" in the repo's
   `docs/development.md` says. `NNN` is `<n>` padded to 3 digits (`printf '%03d' <n>`). Start each
   Bash call with the `MAIN=` line from REFERENCE.md, and give every path from `$MAIN`.
   - If `$MAIN/<parent>/NNN-<name>` already exists from an earlier run of this step for `#<n>`, and
     the unnumbered folder is gone, check that the numbered folder is untracked
     (`git -C "$MAIN" ls-files <numbered folder>` prints nothing; if not, stop and report), skip the
     `mv`, and do the rest.
   - Otherwise check that the folder is untracked (`git -C "$MAIN" ls-files <folder>` prints
     nothing) and that `NNN-<name>` (or `NNN-<slug>`) does not exist. If not, stop and report.
   - `mv "$MAIN/.specify/specs/<name>" "$MAIN/.specify/specs/NNN-<name>"` (or the same in `$MAIN/.specify/bugs/`).
   - With the file tools, change each place in its files that names the folder to the numbered
     name: every `.specify/specs/<name>` (or `.specify/bugs/<slug>`) that is not followed by a letter, a
     digit or `-`, so that a longer name that starts the same is left alone; the `Slug` line in
     `assessment.md`; and the
     `**Feature Branch**` line in `spec.md` and the `**Branch**` line in `plan.md`, if they hold the
     bare name. For a spec, write `{"feature_directory": ".specify/specs/NNN-<name>"}` to
     `$MAIN/.specify/feature.json`.
   - For a spec, also look for the root form of the path. Spec Kit's templates can write the path
     with no `.specify/` in front, as `specs/<name>` or `/specs/<name>`. An earlier run can have
     left it as `specs/NNN-<name>` or `/specs/NNN-<name>`. The root-form `grep` below prints each
     line that holds one. In each line it prints, change only the root-form path itself: from its
     leading `/` (if it has one) to the end of the name, it becomes `.specify/specs/NNN-<name>`.
     Leave the characters around it, and any other path in the line, as they are. The form
     counts only where a path starts: the character before it (before the leading `/`, if it has
     one) is not a letter, a digit, `.`, `_`, `-` or `/`. And the name is not followed by a
     letter, a digit or `-`. So `.specify/specs/NNN-<name>`, `docs/specs/<name>` and `specs/<name>-two` are not
     this form, and a path that already has `.specify/` in front never gets a second one.
   - Check the result. If a check fails, fix the files and check again.
     - No old path is left. This prints nothing: `grep -rnE '\.specify/specs/<name>([^A-Za-z0-9-]|$)'
       "$MAIN/.specify/specs/NNN-<name>"` (for a bug: `'\.specify/bugs/<slug>([^A-Za-z0-9-]|$)'` in
       `"$MAIN/.specify/bugs/NNN-<slug>"`).
     - For a spec, no root form is left. This prints nothing:
       `grep -rnE '(^|[^A-Za-z0-9._/-])/?specs/(NNN-)?<name>([^A-Za-z0-9-]|$)' "$MAIN/.specify/specs/NNN-<name>"`.
       And no path got `.specify/` twice. This prints nothing:
       `grep -rnF '.specify/.specify/' "$MAIN/.specify/specs/NNN-<name>"`.
     - The new names are set. For a bug, `assessment.md` has the line `- **Slug**: NNN-<slug>`. For
       a spec, a `**Feature Branch**` or `**Branch**` line that held the bare name now holds
       `NNN-<name>`, and `$MAIN/.specify/feature.json` holds `.specify/specs/NNN-<name>`.
   - Set the folder line in the issue. Read the current body
     (`gh issue view <n> -R tmathura/antigravity-plugin-cc --json body --jq .body`) into
     `<scratchpad>/issue-body.md`. If the command fails or the body is empty, stop and report: never
     edit the issue from a body you could not read. The expected line is `Spec: .specify/specs/NNN-<name>/`
     or `Bug notes: .specify/bugs/NNN-<slug>/`. A folder line is a line that starts with `Spec:`
     or `Bug notes:` and holds a `.specify/specs/` or `.specify/bugs/` path; compare lines without a trailing
     `\r` or spaces. Leave every other line alone. Count the folder lines first:
     - more than one: stop and report;
     - one, equal to the expected line and already the last non-blank line: nothing to change;
     - one, anywhere else or with another path (for example the unnumbered one): remove it, with
       any blank lines it leaves at the end;
     - then, if the body changed or had no folder line, append the expected line after a blank line.

     Only when you changed the body, run `gh issue edit <n> -R tmathura/antigravity-plugin-cc
     --body-file "<scratchpad>/issue-body.md"`. On every run, also when nothing changed, read the
     body again and check that it has exactly one folder line, the expected one, as its last
     non-blank line, and no old unnumbered path (the first `grep -E` pattern for the files, the
     one with `\.specify/` in front).
     If the old path is still in other text of the body, stop and report it; do not edit that text.
   - Print the new folder path. Later steps use it.
   - If this step stops, the issue already exists. Fix the cause, then run this skill again with
     `#<n>` and the planning folder (see "Input"). Each part is safe to run again.
5. Change nothing else on the issue: no milestone or project. The PR's `Closes #<n>` closes
   it when it merges.
