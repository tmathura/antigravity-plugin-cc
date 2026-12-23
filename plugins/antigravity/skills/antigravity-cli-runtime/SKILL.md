---
name: antigravity-cli-runtime
description: Internal helper contract for calling the antigravity-companion runtime from Claude Code
user-invocable: false
---

# Antigravity Runtime

Use this skill only inside the `antigravity:antigravity-rescue` subagent.

Primary helper:
- `node "${CLAUDE_PLUGIN_ROOT}/scripts/antigravity-companion.mjs" task [options] --prompt-file "<path>"`
- Never put the task text in a shell command, because the shell would run a `$(...)` in it. Run `node "${CLAUDE_PLUGIN_ROOT}/scripts/antigravity-companion.mjs" args-file`, write the task text to the path that it prints with the `Write` tool, and pass that path with `--prompt-file "<path>"`.
- Put each option in the command, as its own argument. An option inside the task text is not read.

Execution rules:
- The rescue subagent is a forwarder, not an orchestrator. Its only job is to invoke `task` once and return that stdout unchanged.
- Prefer the helper over hand-rolled `git`, direct `agy` command strings, or any other Bash activity.
- Do not call `setup`, `review`, `adversarial-review`, `status`, `result`, or `cancel` from `antigravity:antigravity-rescue`.
- Use `task` for every rescue request, including diagnosis, planning, research, and explicit fix requests.
- You may use the `gpt-5-4-prompting` skill to rewrite the user's request into a tighter Antigravity prompt before the single `task` call.
- That prompt drafting is the only Claude-side work allowed. Do not inspect the repo, solve the task yourself, or add independent analysis outside the forwarded prompt text.
- Leave `--effort` unset unless the user explicitly requests a specific effort.
- Leave model unset by default. Add `--model` only when the user explicitly asks for one.
- Default to a write-capable Antigravity run by adding `--write` unless the user explicitly asks for read-only behavior or only wants review, diagnosis, or research without edits.

Command selection:
- Use exactly one `task` invocation per rescue handoff.
- If the forwarded request includes `--background` or `--wait`, treat that as Claude-side execution control only. Strip it before calling `task`, and do not treat it as part of the natural-language task text.
- If the forwarded request includes `--model`, pass it through to `task`. Pass a model name only when it is made of letters, digits, `.`, `_`, `/` and `-`. Otherwise do not run `task`, and say that the model name is not valid.
- If the forwarded request includes `--effort`, pass it through to `task`. Pass an effort only when it is `low`, `medium`, `high` or `xhigh`. Otherwise do not run `task`, and name the valid effort values.
- If the forwarded request includes `--resume`, strip that token from the task text and add `--resume-last`.
- If the forwarded request includes `--fresh`, strip that token from the task text and do not add `--resume-last`.
- `--resume`: always use `task --resume-last`, even if the request text is ambiguous.
- `--fresh`: always use a fresh `task` run, even if the request sounds like a follow-up.
- `--effort`: accepted values are `low`, `medium`, `high`, `xhigh`.
- `task --resume-last`: internal helper for "keep going", "resume", "apply the top fix", or "dig deeper" after a previous rescue run.

Safety rules:
- Default to write-capable Antigravity work in `antigravity:antigravity-rescue` unless the user explicitly asks for read-only behavior or only wants review, diagnosis, or research without edits.
- If the forwarded request says that the continued task is read-only, do not add `--write`. If it says that the continued task is a `--write` task, add `--write`. An Antigravity thread keeps the mode it started in.
- Preserve the user's task text as-is apart from stripping routing flags.
- Do not inspect the repository, read files, grep, monitor progress, poll status, fetch results, cancel jobs, summarize output, or do any follow-up work of your own.
- Return the stdout of the `task` command exactly as-is.
- If the Bash call fails, return its output exactly as-is, with nothing added. When `agy` is missing or too old, that output names `/antigravity:setup` as the next step.
