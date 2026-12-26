---
kind: "issue"
number: 30
title: "Keep the spec review page out of the local reviews, and build it once before a push"
state: "closed"
state_reason: "completed"
labels: ["enhancement"]
author: "tmathura"
created_at: "2026-12-23T21:36:24Z"
closed_at: "2026-12-24T02:47:07Z"
url: "https://github.com/tmathura/antigravity-plugin-cc/issues/30"
headings: ["Problem","Expected behaviour","Solution requirements","Acceptance criteria","Constitution Check","Plan comparison"]
---

# Issue #30: Keep the spec review page out of the local reviews, and build it once before a push

Raw copy from GitHub. Do not edit: `npm run history -- export` rewrites this file.

***

**Body** by `tmathura`, 2026-12-23T21:36:24Z, https://github.com/tmathura/antigravity-plugin-cc/issues/30

## Problem

- `review.html` is a generated reading aid, but nothing tells the reviewers to skip it. No focus text (`.claude/skills/workflow-common/REVIEW-LOOP.md:40-41`) and no text for `code-review` or the docs check names it.
- The page is built again after each round or commit that changes a Markdown file in the planning folder (`.claude/skills/workflow-common/REFERENCE.md:224-233`, `.claude/skills/workflow-manual/SKILL.md:189-190` and `:210-211`). Each build is one subagent and one commit. A ticket with 5 such rounds builds it 6 times, and only the last page before the push is ever read.

tmathura/copilot-plugin-cc#184 made the reviewers skip the page. The single build comes from another repo with a similar workflow.

## Expected behaviour

- A local reviewer, `code-review` and the docs check report no finding on a page that the skill built.
- The page is built or refreshed once, before each push, when the planning folder changed since the last page.

## Solution requirements

- Planning: Claude plan mode. No file under `plugins/antigravity/` changes, so this is not a release.
- The file and line numbers are those of commit `ec51735`. Earlier tickets can move the text, so find it by its section.
- Read the sister repo's version first, where there is one, and translate it. Keep what this repo changed for `agy`.
- Add one skip sentence to each focus text and prompt file, and to the instruction for `code-review` and the docs check. It covers only a `review.html` with the skill's marker. A page written by hand is reviewed like any other file.
- Move the page step to one place: after the local loop ends and before the push (`workflow-manual` Step 8, and step 6 of `PR-REVIEW-LOOP.md`). Remove the builds after Step 6 and after each round.
- "What moved" then shows what changed since the last pushed page. Say so in the page step.
- The page commit does not open an ended loop again, and gets no review round.
- Keep the rule for an `invalid` upstream port, which has no page.
- The constitution (`.specify/memory/constitution.md:191`) asks for the page to be rebuilt "in the same change". The plan's Constitution Check must say whether one build before the push meets this. If not, change that line and raise the version.
- Update `docs/development.md:236-240` and `:259-260`.
- Run after #28 (same files).

## Acceptance criteria

- [x] Each focus text, prompt file and check instruction has the skip sentence.
- [x] A ticket with several local rounds builds the page once before the push.
- [x] No push can leave a page older than the folder's Markdown.
- [x] `workflow-manual`, `REFERENCE.md`, `PR-REVIEW-LOOP.md` and `docs/development.md` give the same rule.
- [x] `npm test`, `npm run build`, `npm run check-version` and `claude plugin validate .` pass.


## Constitution Check

- Principles I, III, IV, V: not relevant for the plugin, because no plugin file changes. The new commands are plain `git` in bash.
- Principle II: met. The text comes from the sister repo (#184 there) and this repo.
- Principle VI: met by `npm test`, `npm run build`, `npm run check-version` and `claude plugin validate .`.
- "A page built from the spec folder MUST be rebuilt in the same change": met, with no edit of the constitution. It uses "change" for the ticket's branch and PR ("Each change has one GitHub issue and one branch"), and says "in the same commit" where it means a commit. The page is current at every push.

## Plan comparison

Blind plans: Codex and Copilot each gave one. Copilot's first call stopped on the tool `rg` (tmathura/copilot-plugin-cc#215). Its second call, told to use only `view` and `glob`, worked.

- **Agreed:** the skip rule goes in `REVIEW-LOOP.md`, with pointers from `workflow-manual` Step 7 and `PR-REVIEW-LOOP.md`. The builds after Step 6 and after each round go away. The constitution needs no change, and this is not a release.
- **Different, the place of the page step:** Copilot calls it from Step 8 and from PR review loop step 6, and names a guard in `workflow-pr` as the simpler option. Codex does both. Claude puts it only in `workflow-pr`, which both steps call and which makes every push, so no push can miss it.
- **Different, the skip sentence:** Codex names the exact page path after a marker test by the caller, as the sister repo does. Claude's sentence names the marker itself, so the caller has no test to do.
- **Different, tests:** Copilot adds tests on the workflow text. Claude does not: such a test only repeats the words.
- **Taken from Codex:** the freshness check uses the snapshot that the page records.

Plan review (Codex, Copilot): 2 rounds.

- **Fixed:** the freshness check reads the page's own snapshot, not the last page commit; "What moved" starts at the last pushed page; the sentence names the marker comment.
- **Rejected, Codex:** a call of `workflow-pr` that only updates the PR body could push a page while CodeRabbit reviews. The pushed head always has a current page, so such a call has nothing to push.
- **Rejected, Copilot:** a page that was committed but not pushed must be built again. It is current, and its "What moved" already starts at the last pushed page.
- **Rejected, Codex:** a hand edit of a generated page hides from the reviewers. This issue defines the exemption by the marker, and the next build overwrites the page.
- **Rejected, Codex:** the last pushed page can have an unusable snapshot. The skill already drops `-wip`, and an unknown hash is too rare.
- **Rejected, Codex:** Markdown that is not committed at the check can go out later. `workflow-pr` needs a clean tree before the page step, and pushes right after it.

loop ended: no finding changed a requirement or a contract
