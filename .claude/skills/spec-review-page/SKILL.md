---
name: spec-review-page
description: Build a one-page reading companion, review.md, for a Spec Kit spec folder (.specify/specs/NNN-<name>/) or a bug triage folder (.specify/bugs/NNN-<slug>/), so a reviewer can judge it without reading every Markdown file. It shows the change, what moved since the last read, diagrams, examples, what breaks, what to check, and line-cited claims. Use when asked to make a spec easier to review, to build or refresh the review page, or after a spec has been updated and needs re-reviewing. Invoke with an optional spec directory, for example "/spec-review-page .specify/specs/NNN-<name>".
allowed-tools: Read, Glob, Grep, Bash, Write
---

# Spec review page

One Markdown page that lets a reviewer decide on a spec in about ten minutes. It condenses, it does not
duplicate. Nothing on the page asks the reviewer for input. GitHub shows it with its headings, tables,
diagrams and collapsed parts.

It works for both kinds of planning folder: a spec folder `.specify/specs/NNN-<name>/` and a bug folder
`.specify/bugs/NNN-<slug>/` (with `assessment.md`, `fix.md` and `test.md`). "Spec folder" below means
either. The page is a plain file, `review.md`, in the spec folder.

A case not covered here: stop and ask.

## What the page must be

The page answers, in order: what is this, what changed since I last looked, how does it work, what
does it look like in practice, who does it break, what should I check. Everything else is collapsed
until needed. Do not relax these rules:

- **No review controls.** No dropdowns, checkboxes, note fields for the reviewer, verdicts, progress
  counters or exports.
- **Budget.** Sections 1 to 6 together stay under about 1800 words. At most three diagrams open on
  the page. At most five worked examples. At most ten things to check. If there is more, cut, or
  collapse into section 7.
- **Every claim carries a citation**, a link that opens the source line on GitHub.
- **Diagrams show a mechanism**, not a list of boxes: what flows where, which edge is added or
  removed, what a request passes through. Prefer a before-and-after. Use a fenced `mermaid` block.
  Do not put `;` in diagram text: mermaid reads it as the end of a statement.
- **Colours show what changed.** In a `flowchart`, give each removed, new or changed box its class
  (`A["old check"]:::removed`), and copy the `classDef` lines of the classes in use. Put `,` between
  the parts, never `;`. A box that stays the same has no class. Use no colours in a
  `sequenceDiagram`: GitHub shows an error for them.

  ```text
  classDef removed fill:#ffebe9,stroke:#cf222e,color:#1f2328
  classDef new fill:#dafbe1,stroke:#1a7f37,color:#1f2328
  classDef changed fill:#fff8c5,stroke:#9a6700,color:#1f2328
  ```

  The words of the box still say what changed, because a colour alone does not reach every reader.
- **At most two alert boxes on a page**, each only where it fits: `WARNING` or `CAUTION` above "What
  breaks for someone else", `IMPORTANT` for the one decision that the reviewer must judge, `NOTE` for
  a promise that nothing changes, `TIP` for where to start reading. Write the marker, such as
  `> [!WARNING]`, alone on the first line, and start each next line with `>`. Leave an empty line
  before and after a box, or GitHub joins two boxes. Put a box only at the top level, never in a list,
  a table or a `<details>` part.
- **Plain writing.** Simplified Technical English. Short sentences, one thought each, everyday words.
  Keep exact identifiers, metric names and codes as written.

## Step 1: Locate the spec and the previous page

1. If a spec directory was given, use it. Otherwise `git rev-parse --abbrev-ref HEAD`, take `<n>`
   from the branch `<type>/<n>-<slug>`, pad it to 3 digits (`printf '%03d' <n>`) and glob
   `.specify/specs/NNN-*` and `.specify/bugs/NNN-*` (no trailing `/`). If nothing matches, or more
   than one folder matches, ask for the path. The ticket number `<n>` for step 4 is the
   folder's `NNN` without its leading zeros. A folder with no number yet (`.specify/specs/<name>/`,
   before the issue exists) takes `<n>` from the branch; if there is none, ask.

   Before you read any file in it, check that neither the folder, nor a folder on the way to it, nor
   anything in it is a link. A link can point outside the folder, such as to a `.env`. For
   `.specify/specs/NNN-<name>`, `find .specify .specify/specs "<spec dir>" -maxdepth 0 -type l` and
   `find "<spec dir>" -type l` both print nothing. For `.specify/bugs/NNN-<slug>` the first command is
   `find .specify .specify/bugs "<spec dir>" -maxdepth 0 -type l`; for a folder elsewhere, list every
   folder on its path in it. Write the paths without a trailing `/`, or `find` follows a linked folder
   and prints nothing. If a command prints anything, stop and ask.
2. Snapshot: `git log -1 --format='%h %ad' --date=short -- '<spec dir>' ':(exclude)<spec dir>/review.md'`.
   If the folder's Markdown has uncommitted changes
   (`git status --porcelain -- ':(icase)<spec dir>/*.md' ':(exclude)<spec dir>/review.md'` prints
   something), use the working tree, pass `--snapshot <hash>-wip`, and say it again in the change
   section. If the folder has no commit yet (the first command prints nothing), use the repository
   `HEAD` hash with `-wip` and today's date for `--date`.
3. Previous page: if `<spec dir>/review.md` exists and its first line is this skill's marker comment
   (`<!-- spec-review-page: generated by ...; snapshot: <hash> -->`), read the snapshot hash from that
   line. When the request names another snapshot to start from, use that one; when it says to leave the
   "What moved" section out, do so. Drop a `-wip` suffix before any git command and keep it only when
   you quote the previous page. If the file exists without the marker, someone else wrote it: stop and
   ask before touching it.
4. The delta rule, for steps 2, 3 and 4: the page gets the section "What moved since you last read it"
   only when a previous page exists, the commit in its first line exists
   (`git cat-file -e '<hash>^{commit}'` ends with exit 0) **and** the spec Markdown has at least one
   commit. Otherwise skip the diff and omit the section. When that commit is gone, as after a squash
   merge, the build writes the reason on the page. Omit the section too when you build the same snapshot
   again and the page has that reason.

## Step 2: Read everything, then the code where the spec makes a claim about it

Read every Markdown file in the folder, including `contracts/` and `checklists/`. Do not skim. Leave out
the page itself: `<spec dir>/review.md` is no source, and a change of it is no change of the spec.

Then verify with Grep, against the code, the claims a reviewer would most want checked: that a path
does or does not do something today, a count of files or call sites, a version, a line the spec says
exists. State a verified claim on the page as verified. Do not state an unverifiable one as fact.

When the delta rule of step 1 holds, run
`git diff <hash> -- '<spec dir>' ':(exclude)<spec dir>/review.md'`, and read the commit messages
since. For a `-wip` build, also list new Markdown files with the `git status` command of step 1,
because `git diff` does not show untracked files. That is the raw material for section 2.

## Step 3: Write the content

Write `content.md` to the scratchpad, never in the spec folder. It holds the sections only. The build
adds the title, the line with the ticket and the snapshot, and the list `## Sources` at the end. Each
section is a `## <title>` heading with the exact title of the table below.

Section order and content:

| Title | Holds |
| --- | --- |
| The change | Problem in two sentences. Fix in one. What grew since the first draft, if anything. A table with one row of figures: decisions, requirements, tasks, public changes, things that do not change. One short paragraph per settled decision, named by its label in the spec (a heading or a bold label), with one citation. |
| What moved since you last read it | Only when the delta rule of step 1 holds. One table: then, now, citation. One line saying how many of the previous page's checks are resolved and which are still open. Otherwise omit the section. |
| How it works | Two or three mermaid diagrams, each with a caption that states the claim: a before-and-after of the defect if there is one, and the mechanism that the decisions turn on. Further mechanisms go in closed `<details>` here. |
| Examples | At most five, each under its own `###` heading. Each names a concrete input, the expected outcome in one line, and why it matters in one or two sentences. Choose cases that changed the design or are easy to get wrong. Say that nothing was run. |
| What breaks for someone else | One table: who, what changes, where listed. Include the case where nothing changes if the spec guarantees it. Delivery order goes in closed `<details>` here, one line per phase. |
| What to check before approving | Numbered list, at most ten: a contradiction between two files, a promise with no task behind it, a stale count, or a decision left to implementation. Bold first line, one or two sentences, citations to both sides. Mark items carried over from the previous page. Close with one sentence naming what the spec defers on purpose. |
| Look-ups | All in closed `<details>`: glossary of the words the spec leans on, rename tables, one line per requirement and success criterion with its id and its citation. |

**For a bug folder** the same sections hold, filled from `assessment.md`, `fix.md` and
`test.md`. Leave out the parts whose file does not exist yet.

| Title | Holds, for a bug folder |
| --- | --- |
| The change | The symptom in two sentences ("Symptom"), the fix in one ("Summary" in `fix.md`). A table with one row of figures: files changed, tests added, checks passed and failed ("Checks Performed"), deviations. One short paragraph each for the root cause ("Root Cause Hypothesis") and the remediation chosen. |
| What moved since you last read it | As above. |
| How it works | The defect as a before-and-after diagram of the code path ("Suspected Code Paths", "Root Cause Hypothesis"), and what the fix changes in it ("Changes"). |
| Examples | The reproduction ("Reproduction") and the checks that prove the fix ("Tests Added or Updated", "Checks Performed"). |
| What breaks for someone else | Who the fix affects ("Risks & Considerations"), and what stays the same. |
| What to check before approving | Each deviation from the assessment ("Deviations from Assessment"), a check that failed, was skipped or is partial, an open question still open, a residual risk ("Residual Risks"), and the Constitution Check rows that need proof. |
| Look-ups | Glossary, and one line per changed file with its line in "Changes". |

Use only what GitHub shows: headings, tables, lists, alert boxes, fenced `mermaid` blocks, and
`<details>` with a `<summary>`. Write them like this:

- In a table, write `\|` for a pipe that is part of the text.
- Leave an empty line after the `<summary>` line and after `</details>`. If not, GitHub shows the
  Markdown that follows as plain text.
- Write the caption of a diagram as a plain paragraph below the block.

### Citations

Write `[[cite <file>:<line>]]`, with the path from the spec folder: `[[cite spec.md:142]]`,
`[[cite contracts/companion-cli.md:9]]`. The build makes a link of it that opens the line on GitHub.
Never write such a link by hand, because the build does not check its line.

Put a space before a citation. Put no citation in a code block, in a code span or in raw HTML, such as
a `<summary>`: GitHub makes no link there.

Cite the line where the claim starts, not the heading above it. Fix any citation that did not land on
its line before you hand the page over.

## Step 4: Build and check

The build sends the page to GitHub. So first read `content.md` and the title for a secret or a private
detail (`.claude/skills/workflow-common/SENSITIVE-TEXT.md`, "What may not get out"). On a find, do not
build. Say only its kind and its place. The build does the scan itself, but without the private words.
So when the file `$WT_ROOT/history-terms.txt` is there ("Shell and paths" in
`.claude/skills/workflow-common/REFERENCE.md` gives the lines that set `WT_ROOT`), write the title to
`<scratchpad>/title.txt` and run this first. It must end with exit 0:

```bash
node scripts/history.mjs scan --terms "$WT_ROOT/history-terms.txt" "<scratchpad>/content.md" "<scratchpad>/title.txt"
```

Then build:

```bash
uv run --no-project --python '>=3.9' python .claude/skills/spec-review-page/build.py "<spec dir>" "<scratchpad>/content.md" --ticket '#<n>' --title '<spec title>' --snapshot <hash> --date <yyyy-mm-dd>
```

Write each `'` in the title as `'\''`. Double quotes would run a backtick or `$(...)` in it.

The build writes `<spec dir>/review.md`, and overwrites only a file whose first line is its own marker.
It refuses a spec folder that is or holds a link, and a content file inside the spec folder. It fails
when a citation names a file or a line that does not exist, and when "What moved since you last read it"
is there against the delta rule.

Before it writes, it scans the page for secrets, and then sends it to GitHub's renderer
(`gh api markdown`). It fails when the scan finds something, when a citation is no link in the answer,
or when the Sources list is missing or inside a `<details>`. So it needs `node`, and `gh` with a login.
Without them it writes nothing.

It prints every cited line: read each one against the claim it supports. It also prints the word count
and the diagram count of the content outside `<details>`: check the budget. The build passed only when
it ended with exit 0 and its last line starts with `wrote`.

The build does not check the colours, the diagrams or the alert boxes. `gh api markdown` draws no
diagram, and the build looks only at the links and the Sources list in its answer.

## Step 5: Hand over

Tell the reviewer, in a few lines: the path of the page, what moved since the last page if there was
one, and which items in section 6 are new. Say also that the build did not check the colours, the
diagrams and the alert boxes, and that the owner looks at them on GitHub, in the light and the dark
theme. Do not repeat the page. Do not commit `review.md` unasked.

## What not to do

- Do not write anything into the spec folder except `review.md`. Other output stays in the scratchpad.
- Do not add a section the table above does not name.
- Do not paraphrase a claim you have not read in the source, and do not present a finding about the
  code as fact without a Grep that shows it.
