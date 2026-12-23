import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import test from "node:test";
import assert from "node:assert/strict";

import { buildEnv, FAKE_AGY_VERSION, installFakeAgy, readFakeAgyCalls, readFakeAgyRuns } from "./fake-agy-fixture.mjs";
import { makeTempDir, run } from "./helpers.mjs";

const IS_WINDOWS = process.platform === "win32";
const SEP = IS_WINDOWS ? ";" : ":";

function installFake(behavior) {
  const binDir = makeTempDir();
  const { scriptPath } = installFakeAgy(binDir, behavior);
  return { binDir, scriptPath };
}

// Runs the fake script itself, so the answers are checked the same way on every system.
function runFake(scriptPath, args, env) {
  return run(process.execPath, [scriptPath, ...args], { env: env ?? buildEnv(path.dirname(scriptPath)) });
}

// Sets variables for one test and puts the environment back afterwards. On Windows, keys are
// case-insensitive, so an inherited key is deleted first and the new key keeps its own spelling.
function withEnv(values, body) {
  const saved = { ...process.env };
  try {
    for (const [key, value] of Object.entries(values)) {
      delete process.env[key];
      process.env[key] = value;
    }
    body();
  } finally {
    for (const key of Object.keys(process.env)) {
      if (!(key in saved)) {
        delete process.env[key];
      }
    }
    for (const [key, value] of Object.entries(saved)) {
      process.env[key] = value;
    }
  }
}

test("the fake prints its version", () => {
  const { scriptPath } = installFake();

  const result = runFake(scriptPath, ["--version"]);

  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout, `${FAKE_AGY_VERSION}\n`);
});

test("the fake prints the version that the test sets", () => {
  const { binDir, scriptPath } = installFake();

  const result = runFake(scriptPath, ["--version"], buildEnv(binDir, { FAKE_AGY_VERSION: "2.0.1" }));

  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout, "2.0.1\n");
});

test("the fake reports a signed-in account", () => {
  const { scriptPath } = installFake();

  const result = runFake(scriptPath, ["login", "--status"]);

  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /^Signed in as /);
});

test("the fake reports no sign-in when its behaviour says so", () => {
  for (const { behavior, extra } of [
    { behavior: "not-signed-in", extra: {} },
    { behavior: "ok", extra: { FAKE_AGY_BEHAVIOR: "not-signed-in" } }
  ]) {
    const { binDir, scriptPath } = installFake(behavior);

    const result = runFake(scriptPath, ["login", "--status"], buildEnv(binDir, extra));

    assert.equal(result.status, 1);
    assert.equal(result.stdout, "");
    assert.match(result.stderr, /not signed in/);
  }
});

test("the fake refuses a behaviour it does not know", () => {
  for (const { behavior, extra } of [
    { behavior: "not_signed_in", extra: {} },
    { behavior: "ok", extra: { FAKE_AGY_BEHAVIOR: "not_signed_in" } },
    { behavior: "ok", extra: { FAKE_AGY_BEHAVIOR: "" } }
  ]) {
    const { binDir, scriptPath } = installFake(behavior);

    for (const args of [["--version"], ["login", "--status"]]) {
      const result = runFake(scriptPath, args, buildEnv(binDir, extra));

      assert.equal(result.status, 1, JSON.stringify(args));
      assert.equal(result.stdout, "");
      assert.match(result.stderr, /unknown behavior: /);
    }
  }
});

test("the fake refuses any other arguments", () => {
  const { scriptPath } = installFake();

  for (const args of [["unsupported", "--version"], ["login"], []]) {
    const result = runFake(scriptPath, args);

    assert.equal(result.status, 1, JSON.stringify(args));
    assert.equal(result.stdout, "");
    assert.match(result.stderr, /unsupported arguments/);
  }
});

test("buildEnv drops the machine's sign-in and plugin variables", () => {
  const names = [
    "GEMINI_API_KEY",
    "AGY_ADC_AUTH",
    "GOOGLE_APPLICATION_CREDENTIALS",
    "CLOUDSDK_CONFIG",
    "CLAUDE_PLUGIN_DATA",
    "ANTIGRAVITY_COMPANION_UNUSED_TEST_NAME",
    "FAKE_AGY_UNUSED_TEST_NAME"
  ];
  const spellings = IS_WINDOWS ? [...names, "Gemini_Api_Key", "Antigravity_Companion_Mixed", "Fake_Agy_Mixed"] : names;

  for (const spelling of spellings) {
    withEnv({ [spelling]: "machine-value" }, () => {
      assert.ok(Object.keys(process.env).includes(spelling), spelling);
      const before = { ...process.env };

      const env = buildEnv(makeTempDir());

      assert.deepEqual({ ...process.env }, before);
      assert.deepEqual(
        Object.keys(env).filter((key) => key.toUpperCase() === spelling.toUpperCase()),
        [],
        spelling
      );
    });
  }
});

test("an override passed to buildEnv reaches the fake", () => {
  withEnv({ FAKE_AGY_BEHAVIOR: "ok" }, () => {
    const { binDir, scriptPath } = installFake();

    const result = runFake(scriptPath, ["login", "--status"], buildEnv(binDir, { FAKE_AGY_BEHAVIOR: "not-signed-in" }));

    assert.equal(result.status, 1);
  });
});

test("a call that reuses the process id of an ended call stays a call of its own, in its own place", () => {
  const binDir = makeTempDir();
  const records = [
    { pid: 7, args: ["--version"] },
    { pid: 2, args: ["--input-format"] },
    { pid: 2, stdin: "first" },
    { pid: 7, args: ["--input-format"] },
    { pid: 7, stdin: "second" }
  ];
  fs.writeFileSync(path.join(binDir, "agy-calls.jsonl"), records.map((entry) => `${JSON.stringify(entry)}\n`).join(""));
  assert.deepEqual(readFakeAgyRuns(binDir).map((run) => run.stdin), ["first", "second"]);
  assert.equal(readFakeAgyCalls(binDir).length, 3);
});

test("buildEnv puts the fake's folder first in one PATH key", () => {
  const pathKey = IS_WINDOWS ? "Path" : "PATH";
  const parentPath = ["first-folder", "second-folder"].join(SEP);

  withEnv({ [pathKey]: parentPath }, () => {
    assert.ok(Object.keys(process.env).includes(pathKey));
    const before = { ...process.env };
    const binDir = makeTempDir();

    const env = buildEnv(binDir);

    assert.deepEqual({ ...process.env }, before);
    const keys = Object.keys(env).filter((key) => key.toUpperCase() === "PATH");
    assert.deepEqual(keys, ["PATH"]);
    assert.equal(env.PATH, `${binDir}${SEP}${parentPath}`);
  });
});

test("on macOS and Linux, agy starts by name with no shell", { skip: IS_WINDOWS && "Windows starts the wrapper" }, () => {
  const { binDir } = installFake();
  // Only the fake's folder is on the PATH, so a real agy can never answer.
  fs.symlinkSync(process.execPath, path.join(binDir, "node"));

  const version = run("agy", ["--version"], { env: { PATH: binDir } });
  const login = run("agy", ["login", "--status"], { env: { PATH: binDir } });

  assert.equal(version.status, 0, version.stderr);
  assert.equal(version.stdout, `${FAKE_AGY_VERSION}\n`);
  assert.equal(login.status, 0, login.stderr);
});

test("on Windows, the fake has an npm-style agy.cmd wrapper", { skip: !IS_WINDOWS && "only Windows needs it" }, () => {
  const { binDir, scriptPath } = installFake();

  const wrapper = fs.readFileSync(path.join(binDir, "agy.cmd"), "utf8");
  const match = wrapper.match(/"%dp0%\\([^"]+)"\s*%\*/);

  assert.ok(match, wrapper);
  assert.equal(path.join(binDir, ...match[1].split("\\")), scriptPath);
});
