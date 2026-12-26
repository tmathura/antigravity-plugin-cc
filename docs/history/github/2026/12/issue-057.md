---
kind: "issue"
number: 57
title: "Build the spec review page as Markdown that GitHub shows"
state: "closed"
state_reason: "completed"
labels: ["enhancement"]
author: "tmathura"
created_at: "2026-12-23T21:37:41Z"
closed_at: "2026-12-26T08:50:36Z"
url: "https://github.com/tmathura/antigravity-plugin-cc/issues/57"
headings: ["Problem","Expected behaviour","Solution requirements","Acceptance criteria","Plan comparison"]
---

# Issue #57: Build the spec review page as Markdown that GitHub shows

Raw copy from GitHub. Do not edit: `npm run history -- export` rewrites this file.

***

**Body** by `tmathura`, 2026-12-23T21:37:41Z, https://github.com/tmathura/antigravity-plugin-cc/issues/57

## Problem

- The skill writes `review.html` (`.claude/skills/spec-review-page/SKILL.md`, `build.py`, `template.html`). GitHub shows this file as source text, so a reader must download it.
- The page also needs the network for its diagram script and fonts.

tmathura/copilot-plugin-cc#203 tracks this there. Another repo with a similar workflow has used such a page for some weeks. The rules below include what it had to fix.

## Expected behaviour

- The skill writes `review.md`, with the same sections and word limit. Diagrams are `mermaid` blocks, and collapsed parts use `<details>`.
- Each citation is a link that opens the cited line on GitHub.

## Solution requirements

- Planning: Claude plan mode. No file under `plugins/antigravity/` changes, so this is not a release.
- The file and line numbers are those of commit `ec51735`. Earlier tickets can move the text, so find it by its section.
- Read the sister repo's version first, where there is one, and translate it. Keep what this repo changed for `agy`.
- The author writes `[[cite file:line]]`. The build checks the file and the line, and writes the link with `?plain=1#L<n>`.
- The build sends the page to GitHub's renderer before it writes it: `gh api markdown` with `--hostname github.com`, `mode=markdown` and a limit of 120 s. It fails when a citation does not show as a link, when `[[cite` is still in the text, or when the Sources list is missing or hidden. With no `gh` login, it writes nothing.
- Each link that the build writes has a fixed title, so that a link written by hand never counts as a checked one.
- The build never overwrites a page written by hand. The marker must match exactly on the first line.
- **The page is Markdown itself.** Leave `review.md` out of each rule that reads or reacts to the Markdown of a folder: the page trigger, the bug notes in a commit, the status check, "read every Markdown file" and the Sources list. If not, each page commit starts a new page.
- The page is always `<folder>/review.md`. Drop `--out`. Refuse a content file inside the folder. Find `gh` only in absolute `PATH` folders.
- When the commit of the last page is gone after a squash merge, leave out "What moved" and say why.
- Writing rules for the skill: `\|` for a pipe in a table; a blank line after a `<summary>` line and after `</details>`; a space before a citation; no citation in code or raw HTML; no `;` in diagram text; a caption as a plain paragraph.
- Convert the pages in `.specify/specs/002-antigravity-plugin-port/` and the three folders in `.specify/bugs/`. Delete `template.html` and the old pages.
- Change each place that names `review.html`: `.gitattributes`, `CLAUDE.md`, `docs/development.md`, `REFERENCE.md`, `BUG-TRIAGE.md`, `workflow-manual` and the skip sentence of #30.
- Tests use a fake `gh` and no network.
- Run after #56. Depends on #30

## Acceptance criteria

- [x] The converted pages show on GitHub with headings, tables, diagrams and collapsed parts, and their links open the cited lines.
- [x] Tests: a wrong citation fails the build; a page written by hand is kept; a renderer that hangs ends with an error; a content file inside the folder is refused.
- [x] A commit of the page starts no new page, and `review.md` is not a source and not a bug note.
- [x] A page whose old commit is gone builds, and gives the reason.
- [x] No file still names `review.html`, except old records.
- [x] `npm test`, `npm run build`, `npm run check-version` and `claude plugin validate .` pass.


## Plan comparison

- All three (Codex, Copilot, Claude) agree: `build.py` takes Markdown content, writes only `<folder>/review.md`, checks each `[[cite file:line]]`, and sends the page to GitHub's renderer before it writes; the marker must match on the first line; `review.md` is left out of each rule that reads the Markdown of a folder; `template.html` and `--out` go out; the tests use a fake `gh` and no network.
- From Codex and Copilot: `workflow-commit` has a rule for bug notes too, so it changes as well.
- Different: Codex keeps the page of #62 as an old record, because the issue names three bug folders. Copilot and Claude convert it too. Taken: convert it, because #62 was merged after the issue was written, and the issue wants no file that still names `review.html`.
- Different: Copilot writes full links to GitHub. Taken: links that are relative to the page. They open the same branch that shows the page, also before the merge and after it.
- Dropped, from Copilot as its simpler option: no renderer check. The issue asks for it.
- Source: tmathura/claude-runway did the same on 2026-12-26 (PR 185 there, commit 3866fa6), after this plan was reviewed. The decisions here stay. The code, the skill text and the tests are translated from there, and the PR lists the differences.
- Plan review: 1 round. Codex needs-attention, 6 findings, all applied: the bug folder's file list in `workflow-manual`; the shown links must be the citations; the secret scan before the text goes to GitHub; a second look before the write; the report line `missing anchors`; a test of the build's own time limit. Copilot needs-attention, 1 finding, applied: tests for no `gh` and for no Sources list. loop ended: no finding changed a requirement or a contract
