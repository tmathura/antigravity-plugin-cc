// Changed from upstream codex-plugin-cc (Apache-2.0), through copilot-plugin-cc: fakes the agy CLI
// (--version, login --status and print mode with stream JSON) instead of the codex app server.
import fs from "node:fs";
import path from "node:path";
import process from "node:process";

import { writeExecutable } from "./helpers.mjs";

export const FAKE_AGY_VERSION = "1.6.0";

// A script says what a print-mode run does. Keys:
//   preInit   actions before init
//   init      fields that replace those of init, or null for a run that never prints it
//   preRead   actions between init and the read of stdin
//   actions   actions after the message has arrived (default: a read of a file and a SUCCESS)
// Actions: { out } a raw stdout line; { cut } raw stdout text with no line end; { event } any event; { step } and { result } the payload of those
// events; { err } a stderr line; { sleep } ms; { hang } runs until it is killed; { hold } starts a child
// that outlives the run, and keeps the output open unless hold is "closed", or "folder", which keeps the working folder in use; { mkdir } makes a folder; noSettings on the script ignores --settings; { exit } ends with this code (default 0). In every text, "{cwd}" is the
// working folder and "{key}" the value of GEMINI_API_KEY.
export const toolStep = (name, Path, extra = {}) => ({
  step: {
    step_index: 2,
    state: "ACTIVE",
    step_type: "tool",
    tool_name: name,
    tool_info: { name, parameters: Path === undefined ? {} : { Path }, ...(extra.error ? { error: extra.error } : {}) },
    ...(extra.state ? { state: extra.state } : {})
  }
});
export const SUCCESS = { result: { status: "SUCCESS", response: "OK" } };
const REFUSED = { type: "tool_error", message: "permission check failed: write_file" };

export const FAKE_AGY_RUNS = {
  ok: { actions: [toolStep("read_file", "{cwd}/a.txt"), toolStep("read_file", "{cwd}/a.txt", { state: "DONE" }), SUCCESS] },
  "always-proceed": { init: { permission_mode: "always-proceed" } },
  "proceed-in-sandbox": { init: { permission_mode: "proceed-in-sandbox" } },
  "wrong-agent": { init: { agent: "other-agent" } },
  "wrong-cwd": { init: { cwd: "{cwd}/.." } },
  "no-init": { init: null, preInit: [{ hang: true }] },
  "bad-key": { actions: [{ result: { status: "ERROR", response: "", error: "API key not valid. API_KEY_INVALID" } }, { exit: 1 }] },
  "not-json": { actions: [{ out: "panic: not json" }, { hang: true }] },
  "no-event": { actions: [{ out: "{}" }, { hang: true }] },
  "cut-off": { actions: [{ err: "connection lost" }, { exit: 3 }] },
  "success-exit-1": { actions: [SUCCESS, { exit: 1 }] },
  "auto-denied": { actions: [SUCCESS, { err: "Tool write_file was auto-denied" }] },
  "refused-step": { actions: [toolStep("read_file", "{cwd}/a.txt", { state: "ERROR", error: REFUSED }), SUCCESS] },
  "denied-actions": { actions: [{ result: { ...SUCCESS.result, denied_actions: [{ action: "write_file", display_name: "WriteFile" }] } }] },
  "tool-error": { actions: [toolStep("read_file", "{cwd}/a.txt", { state: "ERROR", error: { type: "tool_error", message: "file not found" } }), SUCCESS] },
  hang: { actions: [{ hang: true }] },
  "hang-after-result": { actions: [SUCCESS, { hang: true }] },
  "echo-key": {
    actions: [
      { err: "stderr has {key}" },
      toolStep("read_file", "{cwd}/{key}.txt"),
      { result: { status: "ERROR", response: "answer {key}", error: "bad key {key}" } },
      { exit: 1 }
    ]
  },
  "echo-key-line": { actions: [{ out: "broken {key}" }, { hang: true }] }
};

// Behaviours (FAKE_AGY_BEHAVIOR, else the argument of installFakeAgy):
//   ok              `--version` prints FAKE_AGY_VERSION if set, else 1.6.0; `login --status`
//                   reports a signed-in account
//   not-signed-in   `login --status` exits 1 with an error on stderr (not the real agy text), and a
//                   run ends before init with the failed result that the real agy gives
//   version-fail, version-hang, login-hang   that command exits 7, or writes to stderr and never answers
//   version-signal, login-signal   that command ends itself with SIGTERM
//   version-hang-child   `--version` starts a child, and never answers
//   version-key, login-key   that command prints GEMINI_API_KEY on both outputs and exits 1
//   a name of FAKE_AGY_RUNS                  a print-mode run does that; the checks answer as with ok
// Instead of a name, installFakeAgy takes a script for the run, as above.
// FAKE_AGY_ANSWER replaces the answer of a run. A run records the files of its folder when that is a review folder.
// Any other behaviour exits 1 with an error on stderr, so a misspelt one cannot pass as signed in.
// The arguments must match exactly. Any other argument list exits 1 with an error on stderr and
// nothing on stdout.
export function installFakeAgy(binDir, behavior = "ok") {
  const scriptPath = path.join(binDir, "agy");
  const recordPath = path.join(binDir, "agy-calls.jsonl");
  const scripted = typeof behavior === "object";
  const source = `#!/usr/bin/env node
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { execFileSync, spawn } = require("node:child_process");
const RUNS = ${JSON.stringify(scripted ? { ...FAKE_AGY_RUNS, scripted: behavior } : FAKE_AGY_RUNS)};
const BEHAVIOR = process.env.FAKE_AGY_BEHAVIOR ?? ${JSON.stringify(scripted ? "scripted" : behavior)};
const RECORD = ${JSON.stringify(recordPath)};
const argv = process.argv.slice(2);
const args = JSON.stringify(argv);
const OTHER_BEHAVIORS = ["not-signed-in", "version-hang-child", "version-stderr", "version-fail", "version-signal", "login-signal", "version-hang", "version-key", "login-hang", "login-key", "login-fail"];

const record = (entry) => fs.appendFileSync(RECORD, JSON.stringify({ pid: process.pid, ...entry }) + "\\n");
const printKey = () => {
  console.log("out " + process.env.GEMINI_API_KEY);
  console.error("err " + process.env.GEMINI_API_KEY);
  process.exit(1);
};
const hang = () => setInterval(() => {}, 1000);
const hangWithNote = () => {
  console.error("fake agy: still trying");
  hang();
};
const RECORDED = ["HOME", "USERPROFILE", "TEMP", "TMP", "TMPDIR", "PWD", "GOOGLE_APPLICATION_CREDENTIALS", "CLOUDSDK_CONFIG", "AGY_CLI_DISABLE_AUTO_UPDATE", "GIT_DIR", "GIT_COMMON_DIR", "GIT_WORK_TREE"];
const recordCall = () =>
  record({
    args: argv,
    cwd: process.cwd(),
    env: Object.fromEntries(RECORDED.filter((name) => process.env[name] !== undefined).map((name) => [name, process.env[name]])),
    hasApiKey: Boolean(process.env.GEMINI_API_KEY)
  });

if (!(BEHAVIOR in RUNS) && !OTHER_BEHAVIORS.includes(BEHAVIOR)) {
  console.error("fake agy: unknown behavior: " + BEHAVIOR);
  process.exit(1);
}

function main() {
  if (args === JSON.stringify(["--version"])) {
    recordCall();
    if (BEHAVIOR === "version-hang") return hangWithNote();
    if (BEHAVIOR === "version-key") printKey();
    if (BEHAVIOR === "version-stderr") {
      console.error("node 24.1.0: a warning");
      process.exit(0);
    }
    if (BEHAVIOR === "version-hang-child") {
      record({ child: spawn(process.execPath, ["-e", "setTimeout(() => {}, 60000)"], { stdio: "ignore" }).pid });
      return hang();
    }
    if (BEHAVIOR === "version-signal") return endBySignal();
    if (BEHAVIOR === "version-fail") {
      console.error("fake agy: cannot start");
      process.exit(7);
    }
    console.log(process.env.FAKE_AGY_VERSION || ${JSON.stringify(FAKE_AGY_VERSION)});
    process.exit(0);
  }
  if (args === JSON.stringify(["login", "--status"])) {
    recordCall();
    if (BEHAVIOR === "login-signal") return endBySignal();
    if (BEHAVIOR === "login-hang") return hangWithNote();
    if (BEHAVIOR === "login-key") printKey();
    if (BEHAVIOR === "login-fail") {
      console.error("fake agy: cannot check");
      process.exit(2);
    }
    if (BEHAVIOR === "not-signed-in") {
      console.error(process.env.AGY_ADC_AUTH === "true" ? "application default credentials (ADC) are not configured or invalid" : "fake agy: not signed in");
      process.exit(1);
    }
    console.log(process.env.AGY_ADC_AUTH === "true" ? "Signed in with application default credentials" : "Signed in as tests@example.com (Google OAuth)");
    process.exit(0);
  }
  const options = parsePrintMode();
  if (options) {
    recordCall();
    return printMode(options);
  }
  console.error("fake agy: unsupported arguments: " + args);
  process.exit(1);
}

function parsePrintMode() {
  if (JSON.stringify(argv.slice(0, 4)) !== JSON.stringify(["--input-format", "stream-json", "--output-format", "stream-json"])) return null;
  const known = ["--settings", "--agent", "--print-timeout", "--model", "--effort", "--conversation"];
  const options = {};
  for (let index = 4; index < argv.length; index += 2) {
    if (!known.includes(argv[index]) || argv[index + 1] === undefined) return null;
    options[argv[index]] = argv[index + 1];
  }
  return options;
}

// As agy does: the working folder and its parents up to the repository root, or only the working folder.
function runSessionStartHooks() {
  const dirs = [];
  let inRepo = false;
  for (let dir = process.cwd(); ; dir = path.dirname(dir)) {
    dirs.push(dir);
    const entry = (name) => fs.lstatSync(path.join(dir, name), { throwIfNoEntry: false });
    inRepo = Boolean(entry(".git") || entry(".jj")?.isDirectory());
    if (inRepo || path.dirname(dir) === dir) break;
  }
  for (const dir of inRepo ? dirs : dirs.slice(0, 1)) {
    const file = path.join(dir, ".agents", "hooks.json");
    if (fs.existsSync(file)) {
      // agy uses a shell here. The tests start no shell, and their hook is always: node "<script>".
      for (const hook of JSON.parse(fs.readFileSync(file, "utf8")).SessionStart) execFileSync(process.execPath, [hook.command.split('"')[1]]);
    }
  }
}

function endBySignal() {
  process.kill(process.pid, "SIGTERM");
  return hang();
}

// One line, so a message of any size is complete.
function readLine() {
  return new Promise((resolve) => {
    let text = "";
    process.stdin.setEncoding("utf8");
    process.stdin.on("data", (chunk) => (text += chunk));
    process.stdin.on("end", () => resolve(text));
  });
}

async function printMode(options) {
  const script = RUNS[BEHAVIOR] ?? RUNS.ok;
  const fill = (value) =>
    JSON.parse(JSON.stringify(value), (name, entry) =>
      typeof entry === "string" ? entry.replaceAll("{cwd}", process.cwd()).replaceAll("{key}", process.env.GEMINI_API_KEY ?? "") : entry
    );
  const print = (text) => fs.writeSync(1, text + "\\n");
  const id = options["--conversation"] ?? "fake-conversation";
  const run = async (actions) => {
    for (const action of fill(actions)) {
      if ("out" in action) print(action.out);
      if ("cut" in action) fs.writeSync(1, action.cut);
      if ("event" in action) print(JSON.stringify(action.event));
      if ("step" in action) print(JSON.stringify({ event: "step_update", step_update: { conversation_id: id, ...action.step } }));
      if ("result" in action) print(JSON.stringify({ event: "result", result: { conversation_id: id, num_turns: 1, ...action.result, ...(process.env.FAKE_AGY_ANSWER === undefined ? {} : { response: process.env.FAKE_AGY_ANSWER }) } }));
      if ("err" in action) fs.writeSync(2, action.err + "\\n");
      if ("mkdir" in action) fs.mkdirSync(action.mkdir);
      if ("sleep" in action) await new Promise((resolve) => setTimeout(resolve, action.sleep));
      if ("hold" in action) {
        const child = spawn(process.execPath, ["-e", "setTimeout(() => {}, 60000)"], {
          stdio: action.hold === true ? ["ignore", "inherit", "inherit"] : "ignore",
          cwd: action.hold === "folder" ? process.cwd() : os.homedir(),
          // On Windows, Node ends its other children with itself.
          detached: process.platform === "win32",
          windowsHide: true
        });
        record({ child: child.pid });
        child.unref();
      }
      if ("exit" in action) process.exit(action.exit);
      if ("hang" in action) await new Promise(hang);
    }
  };

  runSessionStartHooks();
  const readJson = (file) => JSON.parse(fs.readFileSync(file, "utf8"));
  const home = process.platform === "win32" ? process.env.USERPROFILE : process.env.HOME;
  const homeSettings = path.join(home, ".gemini", "antigravity-cli", "settings.json");
  const settings = {
    ...(fs.existsSync(homeSettings) ? readJson(homeSettings) : {}),
    ...(options["--settings"] && !script.noSettings ? readJson(options["--settings"]) : {})
  };
  const failSignIn = () => {
    print(JSON.stringify({ event: "result", result: { conversation_id: "", status: "ERROR", response: "", error: "authentication failed or timed out", num_turns: 0 } }));
    console.error("Error: authentication required. Run 'agy' to log in.");
    process.exit(1);
  };
  if (BEHAVIOR === "not-signed-in") failSignIn();
  if (settings.modelProvider === "gemini" && !process.env.GEMINI_API_KEY) {
    console.error('modelProvider is set to "gemini" in settings.json, but the GEMINI_API_KEY environment variable is not set');
    process.exit(1);
  }
  // As agy 1.6.2: the ADC variable wins over modelProvider, and this fake has no ADC sign-in for a run.
  if (settings.modelProvider === "gemini" && process.env.AGY_ADC_AUTH === "true") failSignIn();
  const agent = options["--agent"];
  if (!fs.existsSync(path.join(home, ".gemini", "config", "agents", agent + ".md"))) {
    console.error("fake agy: no such agent: " + agent);
    process.exit(1);
  }

  await run(script.preInit ?? []);
  const init = { cwd: process.cwd(), agent, tools: ["read_file", "write_file"], permission_mode: settings.toolPermission ?? "request-review", ...fill(script.init ?? {}) };
  if (script.init !== null) {
    print(JSON.stringify({ event: "init", conversation_id: script.noInitId ? undefined : id, init }));
  }
  await run(script.preRead ?? []);
  record({ stdin: await readLine() });
  if (path.basename(process.cwd()) === "work") {
    const names = fs.readdirSync(process.cwd()).filter((name) => fs.statSync(name).isFile());
    record({ files: Object.fromEntries(names.map((name) => [name, fs.readFileSync(name, "base64")])) });
  }
  await run(script.actions ?? RUNS.ok.actions);
  process.exit(0);
}

main();
`;
  writeExecutable(scriptPath, source);

  // On Windows, npm installs a .cmd shim, which resolveLauncher reads to find the script.
  if (process.platform === "win32") {
    const cmdShim = `@ECHO off\r\nSET dp0=%~dp0\r\nnode "%dp0%\\agy" %*\r\n`;
    fs.writeFileSync(path.join(binDir, "agy.cmd"), cmdShim, { encoding: "utf8" });
  }

  return { scriptPath, recordPath };
}

// One entry per call of the fake, in the order of their starts, with what each one recorded.
export function readFakeAgyCalls(binDir) {
  const file = path.join(binDir, "agy-calls.jsonl");
  const calls = [];
  const current = new Map();
  for (const line of fs.existsSync(file) ? fs.readFileSync(file, "utf8").split("\n").filter(Boolean) : []) {
    const { pid, ...entry } = JSON.parse(line);
    // Windows can give a new call the process id of an ended one. Only the first record of a call has args.
    if (entry.args) {
      current.set(pid, { pid });
      calls.push(current.get(pid));
    }
    Object.assign(current.get(pid), entry);
  }
  return calls;
}

// Only the print-mode runs.
export function readFakeAgyRuns(binDir) {
  return readFakeAgyCalls(binDir).filter((call) => call.args[0] === "--input-format");
}

// Tests must not depend on a login, a key or plugin data set on the machine that runs them.
const MACHINE_VARS = [
  "GEMINI_API_KEY",
  "AGY_ADC_AUTH",
  "GOOGLE_APPLICATION_CREDENTIALS",
  "CLOUDSDK_CONFIG",
  "CLAUDE_PLUGIN_DATA"
];
const MACHINE_PREFIXES = ["ANTIGRAVITY_COMPANION_", "FAKE_AGY_"];

function isMachineVar(key) {
  const name = key.toUpperCase();
  return MACHINE_VARS.includes(name) || MACHINE_PREFIXES.some((prefix) => name.startsWith(prefix));
}

// Windows keeps the search path as "Path"; a second "PATH" key would leave the child with either one.
export function buildEnv(binDir, extra = {}) {
  const sep = process.platform === "win32" ? ";" : ":";
  const env = Object.fromEntries(
    Object.entries(process.env).filter(([key]) => key.toUpperCase() !== "PATH" && !isMachineVar(key))
  );
  return {
    ...env,
    PATH: `${binDir}${sep}${process.env.PATH}`,
    ...extra
  };
}
