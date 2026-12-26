# Bug Assessment: the session hook writes its variables again at each start

- **Slug**: 106-write-session-variables-once
- **Created**: 2026-12-26
- **Source**: pasted text (issue #106, which has no comments)
- **Verdict**: valid
- **Severity**: medium. It needs a long session on Windows, but then the Bash tool of Claude Code takes only very
  short commands until a new session starts.

## Report (summarized)

The `SessionStart` hook of the plugin writes two variables to the file that `CLAUDE_ENV_FILE` names. It always
adds the lines at the end. Claude Code runs the hook at the start of a session, and again after each summary,
each `/clear` and each resume. Claude Code puts the text of this file in front of each Bash command, and on
Windows the length of a command is limited. In a session of about a day, codex-plugin-cc, which has the same code,
had written its three lines 17 times (6460 bytes), and Bash refused commands as too long.

## Symptom

The file grows with each run of the hook. Expected: it holds each variable of this plugin once, with the newest
value, however many times the hook runs.

## Reproduction

1. Make a file with a line of another program, and name it in `CLAUDE_ENV_FILE`.
2. Run `session-lifecycle-hook.mjs SessionStart` 17 times with the same input.
3. Count the lines of the plugin in the file.

Done on 2026-12-26 on commit `4f964d4`: 171 bytes after one run, 2459 bytes after 17, with 17 copies of each
variable. A shell that reads the file gets the newest value, so only the size is wrong.

## Suspected Code Paths

- `plugins/antigravity/scripts/session-lifecycle-hook.mjs:60`, `appendEnvVar`: it calls `fs.appendFileSync` and
  never looks at what the file holds. `handleSessionStart` (line 197) calls it for the session id and for the
  plugin data folder. Nothing else in the plugin writes to this file.

## Root Cause Hypothesis

`appendEnvVar` adds a line at each call, and Claude Code keeps the file for the whole session. Confidence: high.

Looked for a fix elsewhere on 2026-12-26: `main` of codex-plugin-cc (`db52e28`) and of copilot-plugin-cc have the same
code. About ten pull requests in codex-plugin-cc want to fix it, and none is merged.

## Proposed Remediation

**Preferred**: `appendEnvVar` keeps its name and reads the file first (no file counts as empty). It looks for the
exports of this variable that the hook wrote itself: the exact form that `shellEscape` gives, from the start of a
line to the end of the value.

- There is exactly one, and it has the present value: write nothing.
- Otherwise: take all of them out, add the new line at the end, and write the file with `writeFileAtomic` from
  `lib/state.mjs`. That function is there already. It writes a temporary file and renames it, with a retry on
  Windows, so nobody reads half a file and a failed write keeps the old one.

All other text stays as it is, byte for byte: also a line of another program that sets a variable with a longer
name, or this variable in another form. A file that an older version filled is cleaned at the next start.

**Alternatives**:
- Add the line only when the file does not hold it (pull request 876 in codex-plugin-cc): smaller, but old values
  stay, and a value that changes and changes back gives the wrong one.
- A block with a begin and an end mark, and a second try when the file changed in between (870 there): much more
  code. Claude Code gives each hook a file of its own (`sessionstart-hook-<n>.sh` in the session's folder, seen on
  this PC), and it runs the one hook of this plugin once at a time. So two writers do not meet.
- Take out every line that starts with `export NAME=` (748 there): it cuts a value with a line break in two, and
  the quote that is left breaks each Bash command.

**Files likely to change**:
- `plugins/antigravity/scripts/session-lifecycle-hook.mjs`
- `tests/runtime-session.test.mjs`
- `README.md`: one line under "Differences from the Codex plugin", because the constitution asks for it
- `plugins/antigravity/CHANGELOG.md`, and the four files that `npm run bump-version -- 1.0.3` writes

**Tests to add** to `tests/runtime-session.test.mjs`, with the real hook. No existing test changes. All of them
fail before the fix:
- The same input several times: each line is there once, and the file does not change after the first run (also not
  its modified time).
- A file that holds several old copies of both variables, with the lines of another program before, between and
  after them. The old and the new data folder each have a quote and a line break in their name. After a run with
  the new values, each variable is there once, the other lines are the same bytes in the same order, and no
  temporary file is left. A shell (`sh`) that reads the file gets the new values and the values of the other
  program. The part with the shell is skipped when the computer has none on the `PATH`.
- The rename fails (a preloaded script makes it fail): the hook ends with an error and exit 1, the file has the same
  bytes as before, and no temporary file is left.

**Checks**: the commands of the repo, and the reproduction above with the fix. After the merge, the release run.

## Risks & Considerations

- A write that fails ends the hook with an error, as a failed append does now. Each variable is a write of its own. So
  when the second one fails, the file has the new session id and the old data folder. The append has the same limit.
- The text match does not read shell code. A line of another program that sets the plugin's own variable in the exact form of
  the hook is taken for ours, also inside a longer text. These names belong to this plugin, so that is not expected.
- The rewritten file can be read only by its owner on macOS and Linux (mode 600). Claude Code runs as that user.
- A last line of another program with no line end would be joined with our line, as today. In the hook's own file
  there is no such line.
- `copilot-plugin-cc` has the same fault, and codex-plugin-cc too.

## Open Questions

- None.

## Constitution Check

- **I. Upstream parity**: met. The change from upstream is for correctness and for Windows, and it gets its line in the
  README section "Differences from the Codex plugin". The function keeps its name.
- **II. Only reviewed code**: met. The code is written here, not copied from an open pull request, and it uses
  `writeFileAtomic`, which is in the repo already. No new dependency.
- **III. Antigravity CLI through documented interfaces only**: not relevant. No `agy` call changes.
- **IV. Safe by default**: met. The hook writes only to the file that Claude Code names, and changes only its own lines
  there. No secret is written.
- **V. Cross-platform**: met. The same code runs on Windows, macOS and Linux.
- **VI. Tested, including failure paths**: met with the tests above. Patch release 1.0.3, because users only see that a
  fault is gone. The release run comes after the merge.

Mode: bug triage
