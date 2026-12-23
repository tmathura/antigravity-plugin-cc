# Configuration

How to install and sign in to the Antigravity CLI (`agy`) for this plugin, and what the plugin sets
when it runs `agy`. Run `/antigravity:setup` to check your setup.

## Supported versions

- The plugin supports `agy` **1.6.0 and later**. Setup and each run read the version with
  `agy --version`, and refuse an older one.
- To update, run `agy update`, then check it with `agy --version`.
- The real `agy` was tested on Windows only, with 1.6.2 and a Google sign-in. For the API key, the real
  `agy` was only seen to refuse a wrong key; no valid key was tested. For ADC, and on macOS and Linux,
  only the tests with a fake `agy` run.

## Install

Install `agy` from [Google's install page](https://antigravity.google/docs/getting-started/?tab=cli).
It has no npm package, so setup does not offer to install it.

## Sign in

The plugin uses one of three routes. Setup checks the route in use.

| Route | How to turn it on | What setup runs |
| --- | --- | --- |
| Google account | `!agy login` in Claude Code | `agy login --status` |
| Application Default Credentials (ADC) | `AGY_ADC_AUTH=true` | `agy login --status` |
| API key | `modelProvider` is `gemini` in `~/.gemini/antigravity-cli/settings.json`, and `GEMINI_API_KEY` is set | one small run of `agy`, which counts toward your usage |

- When `modelProvider` is `gemini`, the API key route is used, also when `AGY_ADC_AUTH` is set.
  The plugin then starts `agy` without `AGY_ADC_AUTH`, because `agy` itself would use ADC.
- On the ADC route, `GOOGLE_APPLICATION_CREDENTIALS` and `CLOUDSDK_CONFIG` must be full paths. The
  plugin refuses other values. When `GOOGLE_APPLICATION_CREDENTIALS` is not set, the plugin looks for the
  file that `gcloud auth application-default login` writes: in the folder that `CLOUDSDK_CONFIG` names,
  or else, on macOS and Linux, in `~/.config/gcloud`. On Windows, `agy` then looks for it itself.
- Set the variables in the environment that starts Claude Code. Never put a key in a prompt.
- The plugin writes `[GEMINI_API_KEY]` in place of the key in all output, logs and job files.

## Run profiles

The plugin starts `agy` once for each run, without a shell, and sends the prompt on stdin.

| Profile | Used by | Tools of `agy` | Working folder |
| --- | --- | --- | --- |
| review | setup, reviews, the review gate | `read_file` | a folder of the run: empty, or with the files of the review context when they do not fit in the prompt |
| read | tasks without `--write` | `read_file` | the root of your repo, or the current folder outside a repo |
| write | tasks with `--write` | `read_file`, `write_file`, `edit_file` | the same as read |

All commands exist now. The review gate itself comes with a later ticket of the port.

- No profile can run commands, open web addresses, use MCP servers or start subagents.
- The write profile may not write to the git folder, the customization places below, `AGENTS.md` or
  `GEMINI.md`. In the working folder, `agy` refuses such a write. In a subfolder, the plugin sees the
  write in the output of `agy` and stops the run, but the file can already be changed.
- The plugin reads each step of `agy`, and stops the run at a tool or a path outside the profile. The
  step can already be done by then.
- From your own `agy` settings, the plugin uses only `modelProvider`.
- The message to `agy` can be up to 128 KiB. It is the prompt as JSON, so quotes, line breaks and the
  JSON around the prompt count too.

Each profile has its own `agy` home folder. The plugin sets `HOME` to it, and on Windows also
`USERPROFILE`. The temp variables (`TEMP` and `TMP` on Windows, `TMPDIR` elsewhere) name the working
folder, because `agy` lets its file tools use the temp folder. `AGY_CLI_DISABLE_AUTO_UPDATE` is
`true`, which turns off the self-updater of `agy`, as Google's docs say.

## When the plugin refuses a repo

`agy` loads customizations from the working folder and its parents, up to the root of the repo. Outside
a repo, it looks only in the working folder. They can run programs. So the plugin refuses to start when it finds one of these places there:

- `.agents`, `.agent`, `_agents` or `_agent`
- `.gemini/config.json`, or a `.gemini` that is a link

The error names the place. To use the plugin, move it out of the repo, or work in a checkout without
it. Setup and reviews do not run in your repo. They run in a new folder inside the plugin data folder, so
the check starts there. It goes to the parents only when the plugin data folder is inside a repo. When the
error names a place in that repo, move that place.

`AGENTS.md` and `GEMINI.md` do not stop a run. `agy` opens them, but the agents of the plugin do not
get their text.

A write task also refuses a folder whose path has a character that has a meaning in a permission
rule of `agy`, such as `)` or `*`, a line break, or the value of `GEMINI_API_KEY`. On Windows it also refuses
a network folder, such as `\\server\share` or a mapped network drive.

## Folders

| What | Where |
| --- | --- |
| Job state and logs | `<plugin data>/state` |
| The `agy` home of each profile | `<plugin data>/agy-home/<profile>` |
| The files of one run, removed when it ends | `<plugin data>/runs/<job id>` |

`<plugin data>` is the folder that Claude Code gives the plugin in `CLAUDE_PLUGIN_DATA`. Without it,
it is `~/.antigravity-companion`. `ANTIGRAVITY_COMPANION_PLUGIN_DATA` wins over both. It is for
the plugin itself, so leave it unset. The folder must be a full path, and must not overlap the workspace. On
macOS and Linux, only your user can read these folders. [operations.md](operations.md) says how to look after them.

When the `agy` of a task, a review or setup's API key check cannot be stopped, its run folder stays, and
the error names the folder and the process. On
Windows the folder also stays when `agy` has ended but a program that it started keeps its output open.

## Model and effort

`--model <model>` and `--effort <level>` go to `agy` unchanged. The levels are `low`, `medium`,
`high` and `xhigh`. Without them, `agy` uses its own default.
