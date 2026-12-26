---
kind: "issue"
number: 58
title: "Colour the changed diagram boxes and add alert boxes to the spec review page"
state: "closed"
state_reason: "completed"
labels: ["enhancement"]
author: "tmathura"
created_at: "2026-12-23T21:37:44Z"
closed_at: "2026-12-26T10:17:46Z"
url: "https://github.com/tmathura/antigravity-plugin-cc/issues/58"
headings: ["Problem","Expected behaviour","Solution requirements","Acceptance criteria","Plan comparison"]
---

# Issue #58: Colour the changed diagram boxes and add alert boxes to the spec review page

Raw copy from GitHub. Do not edit: `npm run history -- export` rewrites this file.

***

**Body** by `tmathura`, 2026-12-23T21:37:44Z, https://github.com/tmathura/antigravity-plugin-cc/issues/58

## Problem

Once the page is Markdown, each box in a diagram looks the same, and the main point looks like the rest of the text. The reader must read each caption to see what is new, removed or changed.

tmathura/copilot-plugin-cc#204 tracks this there.

## Expected behaviour

- In a `flowchart`, a removed, new or changed box has a fixed colour. The words still say what changed.
- A page has at most two GitHub alert boxes, each only where it fits.

## Solution requirements

- Planning: Claude plan mode. No file under `plugins/antigravity/` changes, so this is not a release.
- The file and line numbers are those of commit `ec51735`. Earlier tickets can move the text, so find it by its section.
- Read the sister repo's version first, where there is one, and translate it. Keep what this repo changed for `agy`.
- Optional: this ticket makes the page easier to read. No other ticket needs it.
- Colours: removed `fill:#ffebe9,stroke:#cf222e,color:#1f2328`; new `fill:#dafbe1,stroke:#1a7f37,color:#1f2328`; changed `fill:#fff8c5,stroke:#9a6700,color:#1f2328`. Put `,` between the parts, never `;`. A `sequenceDiagram` gets no colours, because GitHub shows an error for them.
- `WARNING` or `CAUTION` above "What breaks"; `IMPORTANT` for the one decision; `NOTE` for a promise that nothing changes; `TIP` for where to start.
- The marker is alone on the first line, and each next line starts with `>`. A box is only at the top level, not in a list, a table or a `<details>` part.
- The renderer of GitHub does not draw boxes or diagrams, so the build cannot check them. The skill says that the owner looks at them on GitHub.
- Depends on #57

## Acceptance criteria

- [x] The skill gives the three colours, the use of each alert box and the writing rules.
- [x] A page built with them shows correctly on GitHub in the light and the dark theme.
- [x] The skill says what the build cannot check, and who checks it.
- [x] `npm test`, `npm run build`, `npm run check-version` and `claude plugin validate .` pass.


## Plan comparison

- All three (Codex, Copilot, Claude) agree: only the text of the `spec-review-page` skill changes: the three colours for a `flowchart`, none in a `sequenceDiagram`, at most two alert boxes with their use and form, and what the build cannot check. A page is opened on GitHub in both themes.
- From Codex: no check in the build. Claude had a count of the alert boxes in it. The issue asks for rules in the skill only.
- Different: Claude first put the example on a real page. Taken: a sample page, as Codex and Copilot say, because the pages of merged tickets stay as they are.
- Dropped, from Copilot: tests of the colour text. The build does not read it.
- Source: tmathura/claude-runway did the same on 2026-12-26 (PR 187 there, commit 009e816), after this plan was reviewed. The decisions here stay. The text is translated from there, and the PR lists the differences.
- Plan review: 1 round, Codex needs-attention, Copilot approve, last round: https://github.com/tmathura/antigravity-plugin-cc/issues/58#issuecomment-8090048895. loop ended: no finding changed a requirement or a contract

***

**Comment** by `tmathura`, 2026-12-26T09:46:29Z, https://github.com/tmathura/antigravity-plugin-cc/issues/58#issuecomment-8090048895

Plan review round 1 (2026-12-26): Codex needs-attention, 2 findings; Copilot approve, 0 findings

fixed: Codex: the ticket depends on #57, and the plan does not say that it starts only after that merge

fixed: Codex: the example page is the page of a merged ticket, which must stay as it is

loop ended: no finding changed a requirement or a contract
