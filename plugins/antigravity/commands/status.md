---
description: Show active and recent Antigravity jobs for this repository, including review-gate status
argument-hint: '[job-id] [--wait] [--timeout-ms <ms>] [--all]'
disable-model-invocation: true
allowed-tools: Bash(node:*), Edit(//**/antigravity-text-*/text.txt)
---

Raw slash-command arguments:
`$ARGUMENTS`

Arguments file:
!`node "${CLAUDE_PLUGIN_ROOT}/scripts/antigravity-companion.mjs" args-file`

First write the raw arguments to the arguments file with the `Write` tool, exactly as they are above, without the backticks around them. Write an empty file when there are none.
Never put any part of the raw arguments in a shell command, because the shell would run a `$(...)` in them.

Then run:

```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/antigravity-companion.mjs" status --args-file "<arguments file>"
```

If the user did not pass a job ID:
- Render the command output as a single Markdown table for the current and past runs in this session.
- Keep it compact. Do not include progress blocks or extra prose outside the table.
- Preserve the actionable fields from the command output, including job ID, kind, status, phase, elapsed or duration, summary, and follow-up commands.

If the user did pass a job ID:
- Present the full command output to the user.
- Do not summarize or condense it.
