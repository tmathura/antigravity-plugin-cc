// Changed from upstream codex-plugin-cc (Apache-2.0), through copilot-plugin-cc: runs the Antigravity
// companion against the fake agy CLI. The review, task and job tests are in
// tests/runtime-review.test.mjs, runtime-task.test.mjs and runtime-jobs.test.mjs; the hook tests are not
// ported yet.
import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { spawn } from "node:child_process";
import test from "node:test";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";

import { terminateProcessTree } from "../plugins/antigravity/scripts/lib/process.mjs";
import { IS_WINDOWS, isAlive, setUpAgy, waitFor, writeText } from "./agy-helpers.mjs";
import { FAKE_AGY_VERSION, readFakeAgyCalls, readFakeAgyRuns, SUCCESS } from "./fake-agy-fixture.mjs";
import { initGitRepo, makeTempDir, run } from "./helpers.mjs";

const SCRIPT = fileURLToPath(new URL("../plugins/antigravity/scripts/antigravity-companion.mjs", import.meta.url));
const KEY = "AIza-marker-value";

function setup(agy, ...args) {
  return run(process.execPath, [SCRIPT, "setup", "--json", ...args], { cwd: agy.workspace, env: agy.env });
}

function report(agy, ...args) {
  const result = setup(agy, ...args);
  assert.equal(result.status, 0, result.stderr);
  return JSON.parse(result.stdout);
}

function readTree(dir) {
  return Object.fromEntries(
    fs
      .readdirSync(dir, { recursive: true, withFileTypes: true })
      .filter((entry) => entry.isFile())
      .map((entry) => path.join(entry.parentPath, entry.name))
      .map((file) => [file, fs.readFileSync(file, "utf8")])
  );
}

const useApiKey = (agy) => agy.userSettings({ modelProvider: "gemini" });

test("the companion lists its subcommands, and an unknown one is an error", () => {
  const { env, workspace } = setUpAgy();
  const companion = (...args) => run(process.execPath, [SCRIPT, ...args], { cwd: workspace, env });

  for (const args of [[], ["help"], ["--help"]]) {
    const result = companion(...args);
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /antigravity-companion\.mjs setup/);
  }
  const unknown = companion("transfer");
  assert.equal(unknown.status, 1);
  assert.equal(unknown.stderr.trim(), "Unknown subcommand: transfer");
});

test("setup is ready with a Google sign-in, which it checks with the review home", () => {
  const agy = setUpAgy();
  const payload = report(agy);

  assert.equal(payload.ready, true);
  assert.equal(payload.agy.detail, FAKE_AGY_VERSION);
  assert.equal(payload.auth.loggedIn, true);
  assert.equal(payload.sessionRuntime.mode, "direct");
  assert.equal(payload.reviewGateEnabled, false);
  const login = readFakeAgyCalls(agy.binDir).find((call) => call.args[0] === "login");
  assert.equal(login.env.HOME, path.join(agy.dataDir, "agy-home", "review"));
  assert.deepEqual(agy.runFolders(), []);
});

test("the text report shows the state and the next steps", () => {
  const agy = setUpAgy("not-signed-in");
  const result = run(process.execPath, [SCRIPT, "setup"], { cwd: agy.workspace, env: agy.env });

  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /Status: needs attention/);
  assert.match(result.stdout, /- auth: not signed in/);
  assert.match(result.stdout, /- Run `!agy login`\./);
});

test("setup without agy names the install page and no npm package", () => {
  const agy = setUpAgy();
  agy.env.PATH = path.dirname(process.execPath);
  const payload = report(agy);

  assert.deepEqual([payload.ready, payload.agy.missing], [false, true]);
  assert.ok(payload.nextSteps.some((step) => step.split(" ").some((word) => word.startsWith("https://antigravity.google/"))));
  assert.ok(!JSON.stringify(payload).includes("npm install"));
  assert.ok(!payload.nextSteps.some((step) => step.includes("agy login")));
});

test("setup refuses an old agy and names the update step", () => {
  const agy = setUpAgy("ok", { FAKE_AGY_VERSION: "1.5.9" });
  const payload = report(agy);

  assert.equal(payload.ready, false);
  assert.ok(payload.nextSteps.some((step) => step.includes("1.5.9") && step.includes("agy update")));
  assert.equal(readFakeAgyCalls(agy.binDir).length, 1);
});

test("setup shows a version check that failed, and does not call it an old version", () => {
  for (const [behavior, env, expected] of [
    ["ok", { FAKE_AGY_VERSION: "dev build" }, /Could not read the `agy` version/],
    ["version-fail", {}, /Could not run `agy --version`: exit 7/]
  ]) {
    const payload = report(setUpAgy(behavior, env));
    assert.deepEqual([payload.ready, payload.agy.missing], [false, false]);
    assert.match(payload.agy.detail, expected);
    assert.ok(!JSON.stringify(payload).includes("agy update"));
  }
});

test("setup without a sign-in names every route", () => {
  const payload = report(setUpAgy("not-signed-in"));

  assert.equal(payload.ready, false);
  assert.match(payload.auth.detail, /^not signed in: fake agy: not signed in/);
  const steps = payload.nextSteps.join("\n");
  for (const name of ["`!agy login`", "`AGY_ADC_AUTH=true`", "`GOOGLE_APPLICATION_CREDENTIALS`", "`modelProvider`", "`GEMINI_API_KEY`"]) {
    assert.ok(steps.includes(name), name);
  }
});

test("a sign-in check that fails is not taken for a missing sign-in", () => {
  const payload = report(setUpAgy("login-fail"));

  assert.equal(payload.ready, false);
  assert.match(payload.auth.detail, /^Could not run `agy login --status`: exit 2: fake agy: cannot check/);
  assert.ok(!payload.nextSteps.some((step) => step.includes("agy login")));
});

test("a bad plugin data folder is reported also when agy is missing", () => {
  const agy = setUpAgy();
  agy.env.CLAUDE_PLUGIN_DATA = "relative-data";
  agy.env.PATH = path.dirname(process.execPath);
  assert.match(report(agy).agy.detail, /CLAUDE_PLUGIN_DATA/);
  assert.deepEqual(fs.readdirSync(agy.workspace), []);
});

test("a plugin data folder that is not a full path is not ready, with no sign-in steps", () => {
  const agy = setUpAgy();
  agy.env.CLAUDE_PLUGIN_DATA = "relative-data";
  const payload = report(agy);

  assert.equal(payload.ready, false);
  assert.match(payload.agy.detail, /CLAUDE_PLUGIN_DATA/);
  assert.ok(!payload.nextSteps.some((step) => step.includes("agy login")));
  for (const flag of ["--enable-review-gate", "--disable-review-gate"]) {
    const result = setup(agy, flag);
    assert.equal(result.status, 1);
    assert.match(result.stderr, /CLAUDE_PLUGIN_DATA/);
  }
  assert.deepEqual(fs.readdirSync(agy.workspace), []);
});

test("the ADC route is ready with a sign-in, and names its own steps without one", () => {
  const ready = report(setUpAgy("ok", { AGY_ADC_AUTH: "true" }));
  assert.deepEqual([ready.ready, ready.auth.authMethod], [true, "adc"]);
  // Only agy with AGY_ADC_AUTH in its environment gives this answer.
  assert.match(ready.auth.detail, /application default credentials/);
  assert.equal(report(setUpAgy()).auth.authMethod, "google");

  const payload = report(setUpAgy("not-signed-in", { AGY_ADC_AUTH: "true" }));
  assert.equal(payload.ready, false);
  assert.match(payload.auth.detail, /application default credentials/);
  assert.ok(payload.nextSteps.some((step) => step.includes("gcloud auth application-default login")));
});

test("a credential path that is not full is not ready on the ADC route, and other routes ignore it", () => {
  const values = IS_WINDOWS ? ["keys\\a.json", "\\keys", "/keys", "C:keys"] : ["keys/a.json"];
  for (const name of ["GOOGLE_APPLICATION_CREDENTIALS", "CLOUDSDK_CONFIG"]) {
    for (const value of values) {
      const agy = setUpAgy("ok", { AGY_ADC_AUTH: "true", [name]: value });
      const payload = report(agy);
      assert.deepEqual([payload.ready, payload.agy.available, payload.auth.loggedIn], [false, true, false], value);
      assert.ok(payload.auth.detail.includes(name), payload.auth.detail);
      assert.ok(!JSON.stringify(payload).includes(JSON.stringify(value).slice(1, -1)), value);
      assert.ok(payload.nextSteps.some((step) => step.includes(name)), name);
    }
    assert.equal(report(setUpAgy("ok", { AGY_ADC_AUTH: "true", [name]: "" })).ready, true);
    assert.equal(report(setUpAgy("ok", { [name]: "keys" })).ready, true);
    const agy = setUpAgy("ok", { AGY_ADC_AUTH: "true", GEMINI_API_KEY: KEY, [name]: "keys" });
    useApiKey(agy);
    assert.equal(report(agy).ready, true);
  }
});

test("a run folder that the API key check cannot remove is named", { skip: !IS_WINDOWS && "Only Windows keeps a folder that a process uses" }, async () => {
  const agy = setUpAgy({ actions: [{ hold: "folder" }, SUCCESS] }, { GEMINI_API_KEY: KEY });
  useApiKey(agy);
  const result = setup(agy);
  await terminateProcessTree(readFakeAgyRuns(agy.binDir).find((run) => run.child).child);

  assert.equal(JSON.parse(result.stdout).ready, true);
  assert.equal(agy.runFolders().length, 1);
  assert.ok(result.stderr.includes(agy.runFolders()[0]), result.stderr);
});

test("a refused plugin data folder whose path holds the API key does not show it", () => {
  const agy = setUpAgy("ok", { GEMINI_API_KEY: KEY });
  const repo = path.join(makeTempDir(), KEY);
  fs.mkdirSync(path.join(repo, ".agents"), { recursive: true });
  initGitRepo(repo);
  agy.env.CLAUDE_PLUGIN_DATA = path.join(repo, "data");
  const result = setup(agy);

  assert.match(result.stdout, /can make `agy` run programs/);
  assert.ok(!(result.stdout + result.stderr).includes(KEY), result.stdout);
});

test("the API key route does not give agy the ADC variable, which would win over the key", () => {
  const agy = setUpAgy("ok", { AGY_ADC_AUTH: "true", GEMINI_API_KEY: KEY });
  useApiKey(agy);
  const payload = report(agy);
  assert.deepEqual([payload.ready, payload.auth.authMethod], [true, "api-key"], payload.auth.detail);
});

test("the API key route is checked with one small run, not with login --status", () => {
  const agy = setUpAgy("ok", { GEMINI_API_KEY: KEY });
  useApiKey(agy);

  const payload = report(agy);
  assert.deepEqual([payload.ready, payload.auth.authMethod], [true, "api-key"]);
  assert.equal(readFakeAgyRuns(agy.binDir).length, 1);
  assert.ok(!readFakeAgyCalls(agy.binDir).some((call) => call.args[0] === "login"));
});

for (const [name, behavior, key, expected] of [
  ["a bad API key", "bad-key", KEY, /API key not valid/],
  ["a missing API key", "ok", undefined, /GEMINI_API_KEY/],
  ["an API key run that fails after its success", { actions: [SUCCESS, { exit: 1 }] }, KEY, /exit 1/]
]) {
  test(`${name} is not ready, and names the variable`, () => {
    const agy = setUpAgy(behavior, key ? { GEMINI_API_KEY: key } : {});
    useApiKey(agy);
    const payload = report(agy);

    assert.equal(payload.ready, false);
    assert.match(payload.auth.detail, expected);
    // With this variable set, removing modelProvider alone would select the ADC route.
    assert.ok(payload.nextSteps.some((step) => step.includes("unset `AGY_ADC_AUTH`")));
    assert.ok(payload.nextSteps.some((step) => step.includes("`GEMINI_API_KEY`")));
    assert.ok(!JSON.stringify(payload).includes(KEY));
  });
}

test("damaged user settings leave the version check alone", () => {
  const agy = setUpAgy();
  agy.userSettings("{ not json");
  const payload = report(agy);

  assert.deepEqual([payload.ready, payload.agy.available, payload.auth.loggedIn], [false, true, false]);
  assert.match(payload.auth.detail, /not a valid JSON object/);
});

test("user settings that cannot be read leave the version check alone, and start no other check", () => {
  const agy = setUpAgy();
  const file = path.join(agy.home, ".gemini", "antigravity-cli", "settings.json");
  // A folder cannot be read as a file on any system.
  fs.mkdirSync(file, { recursive: true });
  const payload = report(agy);

  assert.deepEqual([payload.ready, payload.agy.available, payload.auth.loggedIn], [false, true, false]);
  assert.ok(payload.auth.detail.includes(`Cannot read your \`agy\` settings ${file} (EISDIR)`), payload.auth.detail);
  assert.deepEqual(readFakeAgyCalls(agy.binDir).map((call) => call.args[0]), ["--version"]);
});

test("a switch away from the API key counts at the next setup, and changes no home file", () => {
  const agy = setUpAgy("ok", { GEMINI_API_KEY: KEY });
  useApiKey(agy);
  report(agy);
  const homes = readTree(path.join(agy.dataDir, "agy-home"));
  assert.ok(Object.keys(homes).length > 0);

  agy.userSettings({});
  report(agy);

  assert.deepEqual(readTree(path.join(agy.dataDir, "agy-home")), homes);
  assert.equal(readFakeAgyRuns(agy.binDir).length, 1);
  assert.equal(readFakeAgyCalls(agy.binDir).at(-1).args[0], "login");
});

test("the API key is in no output and in no file", () => {
  for (const behavior of ["echo-key", "echo-key-line", "version-key", "login-key"]) {
    const agy = setUpAgy(behavior, { GEMINI_API_KEY: KEY });
    // On the API key route setup does not call login --status.
    if (behavior !== "login-key") {
      useApiKey(agy);
    }
    const result = setup(agy);

    assert.match(result.stdout, /\[GEMINI_API_KEY\]/);
    assert.ok(!(result.stdout + result.stderr).includes(KEY));
    assert.ok(!JSON.stringify(readTree(agy.dataDir)).includes(KEY));
  }
});

test("the API key is not shown when node prints it with its version", { skip: IS_WINDOWS && "Windows starts no script as node" }, () => {
  const agy = setUpAgy("ok", { GEMINI_API_KEY: KEY });
  const script = `#!/bin/sh\nif [ "$1" = --version ]; then echo "v22 $GEMINI_API_KEY ${KEY.slice(0, 9)}"; else exec "${process.execPath}" "$@"; fi\n`;
  fs.writeFileSync(path.join(agy.binDir, "node"), script, { mode: 0o755 });

  assert.equal(report(agy).node.detail, "v22 [GEMINI_API_KEY] [GEMINI_API_KEY]");
});

test("a check that a signal ends is a failed check, with no sign-in steps", { skip: IS_WINDOWS && "Windows has no signals" }, () => {
  const version = report(setUpAgy("version-signal"));
  assert.equal(version.ready, false);
  assert.match(version.agy.detail, /Could not run `agy --version`: signal SIGTERM/);

  const login = report(setUpAgy("login-signal"));
  assert.deepEqual([login.ready, login.agy.available, login.auth.loggedIn], [false, true, false]);
  assert.match(login.auth.detail, /signal SIGTERM/);
  assert.ok(!login.nextSteps.some((step) => step.includes("agy login")), login.nextSteps.join());
});

test("a relative PATH entry does not make setup run a node from the folder that --cwd names", { skip: IS_WINDOWS && "Windows starts no script as node" }, () => {
  const agy = setUpAgy();
  fs.mkdirSync(path.join(agy.workspace, "bin"));
  fs.writeFileSync(path.join(agy.workspace, "bin", "node"), "#!/bin/sh\necho wrong node\n", { mode: 0o755 });
  const env = { ...agy.env, PATH: `bin:${agy.env.PATH}` };
  const result = run(process.execPath, [SCRIPT, "setup", "--json", "--cwd", agy.workspace], { cwd: makeTempDir(), env });

  assert.equal(JSON.parse(result.stdout).node.detail, process.version);
});

test("setup checks the folder that --cwd or -C names, also with a space in it", () => {
  for (const flag of ["--cwd", "-C"]) {
    const agy = setUpAgy();
    const other = path.join(makeTempDir(), "with space");
    fs.mkdirSync(other);
    assert.ok(report(agy, flag, other, "--enable-review-gate").actionsTaken[0].endsWith("with space."));
  }
});

test("a plugin data folder in the workspace is not ready, and names both paths", () => {
  const agy = setUpAgy();
  agy.env.CLAUDE_PLUGIN_DATA = path.join(agy.workspace, "data");
  const payload = report(agy);

  assert.equal(payload.ready, false);
  // A temp folder can have a short Windows name, so only the last parts are compared.
  const name = path.basename(agy.workspace);
  assert.ok(payload.agy.detail.includes(path.join(name, "data")), payload.agy.detail);
  assert.match(payload.agy.detail, new RegExp(`workspace .*${name} overlap`));
  assert.deepEqual(fs.readdirSync(agy.workspace), []);
  assert.notEqual(setup(agy, "--enable-review-gate").status, 0);
});

test("a plugin data folder in another repo is ready, until that repo has .agents", () => {
  const repo = makeTempDir();
  initGitRepo(repo);
  const agy = setUpAgy("ok", { CLAUDE_PLUGIN_DATA: path.join(repo, "data") });
  assert.equal(report(agy).ready, true);

  writeText(path.join(repo, ".agents", "hooks.json"), "{}");
  const payload = report(agy);
  assert.equal(payload.ready, false);
  assert.ok(payload.agy.detail.includes(path.join(repo, ".agents")), payload.agy.detail);
});

test("a folder of the plugin that is a link is not ready, and the review gate does not change", () => {
  for (const name of ["agy-home", "agy-home/review/.gemini", "agy-home/review/.gemini/antigravity-cli", "agy-home/read/.gemini", "agy-home/write/.gemini/config/agents", "runs", "state"]) {
    const agy = setUpAgy();
    fs.mkdirSync(path.dirname(path.join(agy.dataDir, name)), { recursive: true });
    fs.symlinkSync(makeTempDir(), path.join(agy.dataDir, name), IS_WINDOWS ? "junction" : "dir");

    const payload = report(agy);
    assert.equal(payload.ready, false, name);
    assert.match(payload.agy.detail, /is a link to another folder/);
    for (const flag of ["--enable-review-gate", "--disable-review-gate"]) {
      const result = setup(agy, flag);
      assert.equal(result.status, 1, name);
      assert.match(result.stderr, /is a link to another folder/);
    }
    assert.deepEqual(fs.readdirSync(agy.dataDir), [name.split("/")[0]]);
  }
});

test("a gate change does not show an API key in the workspace path", () => {
  const agy = setUpAgy("ok", { GEMINI_API_KEY: KEY });
  const other = path.join(makeTempDir(), KEY);
  fs.mkdirSync(other);
  for (const flag of ["--enable-review-gate", "--disable-review-gate"]) {
    for (const json of [["--json"], []]) {
      const result = run(process.execPath, [SCRIPT, "setup", ...json, "--cwd", other, flag], { cwd: agy.workspace, env: agy.env });
      assert.match(result.stdout, /review gate for .*\[GEMINI_API_KEY\]/);
      assert.ok(!(result.stdout + result.stderr).includes(KEY));
    }
  }
});

test("setup turns the review gate on and off", () => {
  const agy = setUpAgy();

  const enabled = report(agy, "--enable-review-gate");
  assert.equal(enabled.reviewGateEnabled, true);
  assert.match(enabled.actionsTaken[0], /^Enabled the stop-time review gate/);
  assert.ok(!enabled.nextSteps.some((step) => step.includes("--enable-review-gate")));

  const disabled = report(agy, "--disable-review-gate");
  assert.equal(disabled.reviewGateEnabled, false);
  assert.match(disabled.actionsTaken[0], /^Disabled the stop-time review gate/);

  const both = setup(agy, "--enable-review-gate", "--disable-review-gate");
  assert.equal(both.status, 1);
  assert.match(both.stderr, /Choose either/);
});

test(
  "setup stopped during a version check stops it and starts no other check",
  { skip: IS_WINDOWS && "Windows stops the tree with taskkill /T" },
  async () => {
    for (const [signal, code] of [["SIGTERM", 143], ["SIGINT", 130]]) {
      const agy = setUpAgy("version-hang-child");
      const companion = spawn(process.execPath, [SCRIPT, "setup", "--json"], { cwd: agy.workspace, env: agy.env, stdio: "ignore" });
      const exited = new Promise((resolve) => companion.on("exit", resolve));
      await waitFor(() => readFakeAgyCalls(agy.binDir)[0]?.child);

      companion.kill(signal);

      assert.equal(await exited, code, signal);
      const calls = readFakeAgyCalls(agy.binDir);
      assert.equal(calls.length, 1, signal);
      await waitFor(() => !isAlive(calls[0].pid) && !isAlive(calls[0].child));
      assert.deepEqual(agy.runFolders(), []);
    }
  }
);
