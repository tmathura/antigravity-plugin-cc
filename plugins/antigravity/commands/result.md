---
description: Show the stored final output for a finished Antigravity job in this repository
argument-hint: '[job-id]'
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
node "${CLAUDE_PLUGIN_ROOT}/scripts/antigravity-companion.mjs" result --args-file "<arguments file>"
```

Present the full command output to the user. Do not summarize or condense it. Preserve all details including:
- Job ID and status
- The complete result payload, including verdict, summary, findings, details, artifacts, and next steps
- File paths and line numbers exactly as reported
- Any error messages or parse errors
- Follow-up commands such as `/antigravity:status <id>` and `/antigravity:review`
