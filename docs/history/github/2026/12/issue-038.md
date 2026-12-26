---
kind: "issue"
number: 38
title: "Publish a release only on the merge commit, with the notes of its own version"
state: "closed"
state_reason: "completed"
labels: ["bug"]
author: "tmathura"
created_at: "2026-12-23T21:36:46Z"
closed_at: "2026-12-25T13:01:58Z"
url: "https://github.com/tmathura/antigravity-plugin-cc/issues/38"
headings: ["Problem","Expected behaviour","Solution requirements","Acceptance criteria","Plan comparison"]
---

# Issue #38: Publish a release only on the merge commit, with the notes of its own version

Raw copy from GitHub. Do not edit: `npm run history -- export` rewrites this file.

***

**Body** by `tmathura`, 2026-12-23T21:36:46Z, https://github.com/tmathura/antigravity-plugin-cc/issues/38

## Problem

- The tag is checked only in "Result" (`.claude/skills/workflow-common/RELEASE.md:269-275`). The publish can come much later, after an answer of the owner. "Publishing" (`:303-327`) and `docs/development.md:397-399` have no check.
- `gh release create vX.Y.Z --target <merge commit>` uses a tag that exists already, and ignores `--target`. The release can then point to the wrong commit.
- The `awk` command for the notes (`:322`) matches the start of a line. For `1.0.1` it also takes the entry `### 1.0.10` (tried on 2026-12-23: it printed both).
- `gh release view` is used to see whether a release exists (`:81`, `:298`, `workflow-auto/SKILL.md:90`). tmathura/copilot-plugin-cc#252 says that it can miss a draft.
- "Table as proof" (`:116-124`) does not check which commit the run table is for.

See also tmathura/copilot-plugin-cc#247 and tmathura/copilot-plugin-cc#251.

## Expected behaviour

- The release is always on the merge commit that the release run tested. If the tag is on another commit, nothing is published and the release waits for the owner.
- The notes hold the entry of that version only.
- A draft release with the tag is seen before a run and before a publish.

## Solution requirements

- Planning: Claude plan mode. No file under `plugins/antigravity/` changes, so this is not a release.
- The file and line numbers are those of commit `ec51735`. Earlier tickets can move the text, so find it by its section.
- Read the sister repo's version first, where there is one, and translate it. Keep what this repo changed for `agy`.
- Just before the publish: read the tag again, push `vX.Y.Z` on the merge commit when it is missing, then run `gh release create --verify-tag`. A failed push, or a tag on another commit, stops the publish. Never move or delete a tag.
- Compare only the exact ref names, and the `^{}` line for an annotated tag.
- The constitution (`:165-168`) approves only a ticket's own pushes and its PR. Say in the plan whether the answer to the publish question covers the push of the tag. If not, change the text and raise the version.
- Compare the whole heading line of the changelog entry.
- Test with a draft whether `gh release view` misses it, and write the result in the PR. Do not leave the test draft behind. If it misses drafts, read `gh api --paginate repos/tmathura/antigravity-plugin-cc/releases` in each place.
- The run table names its merge commit. A table with no commit, or with another one, is no proof. Say what holds for the table of v1.0.0, which has no such line.
- Name a `v*` tag ruleset as another option in the plan. Do not set it up.
- Run after #35. The record rules are in the file that #32 made.

## Acceptance criteria

- [x] The tag is on the merge commit before the release is made, and the release uses `--verify-tag`.
- [x] A tag on another commit stops the publish, and no tag is moved.
- [x] The notes command gives only the `1.0.1` entry when a `1.0.10` entry exists. The PR body shows it.
- [x] A draft release with the tag is found in each place.
- [x] A run table of another commit is not taken as proof.
- [x] `npm test`, `npm run build`, `npm run check-version` and `claude plugin validate .` pass.


## Plan comparison

Codex, Copilot and Claude each wrote a plan from the issue text alone.

- **All agree:** one publishing procedure in `RELEASE.md`. Just before the publish it reads the tag again, pushes it on the merge commit when it is missing, never with force, reads it once more, and runs `gh release create --verify-tag`. The notes command compares the whole heading line. The run table names its merge commit. `docs/development.md` follows. A `v*` tag ruleset is another option: it blocks a moved or deleted tag, but it does not make a missing one, and only the owner can set it up. It is named, not done.
- **Test of the draft:** done before the plan. With `gh` 2.101.0, `gh release view <tag>` finds a draft release; only the tag endpoint of the API misses it. So the lookups stay as they are, and nobody needs `gh api --paginate`. The test draft is deleted.
- **Taken from Codex:** look for a release or a draft again just before the publish, and clarify the constitution (2.0.2). Copilot thinks that the publish answer covers the tag push already. The text on pushes does not say so clearly, so one sentence is added.
- **Taken from claude-runway (#42, #48):** one "Tag check" that each place points to, and the text for the push.
- **Run tables of v1.0.0 and v1.0.1:** the issue says that the v1.0.0 table names no commit. Both tables do name it, in the text before the table (``Merge commit `<sha>` ``). The new rule accepts this form, so both stay proof for their own commit.
- **Not taken:** Codex's stop of an unattended run before the tag push (starting `workflow-auto` approves publishing, and `gh release create` makes the same tag today). Copilot's bug notes folder (this is a plan-mode ticket) and `UPSTREAM.md` row (the sister repo is not upstream).

Plan review: 1 round. Codex: needs-attention, Copilot: approve. Applied: the proof also shows that a run table with another commit, or with no commit, is refused (Codex). Rejected:

- Codex: another session can move the tag between the last check and `gh release create`: rare, and the check after the command finds it.
- Codex: `gh` can be set to another repository, so the release commands need `--repo`: rare, and the same for every `gh` command of the workflow on `main`.
- Codex: the notes command can take an upstream entry when the plugin's own entry is missing: the upstream section holds only `### 1.0.0`, and that version is published.
- Codex: more than 3 files change: `workflow-auto` goes on in this case.

loop ended: no finding changed a requirement or a contract
