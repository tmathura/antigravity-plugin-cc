// Shared by the tests that run the adapter, the transport or the companion against the fake agy.
import { subscribe } from "node:diagnostics_channel";
import fs from "node:fs";
import path from "node:path";
import process from "node:process";

import { buildEnv, installFakeAgy } from "./fake-agy-fixture.mjs";
import { makeTempDir } from "./helpers.mjs";

export const IS_WINDOWS = process.platform === "win32";

// The children of this process that gave their close event, which can come some time after their exit.
export const closedPids = new Set();
subscribe("child_process", ({ process: child }) => {
  // Windows gives a freed pid to a new process.
  child.once("spawn", () => closedPids.delete(child.pid));
  child.once("close", () => closedPids.add(child.pid));
});

export function isAlive(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return error.code !== "ESRCH";
  }
}

export async function waitFor(predicate, timeoutMs = 15000) {
  const deadline = Date.now() + timeoutMs;
  while (!predicate()) {
    if (Date.now() > deadline) {
      throw new Error(`Condition not met within ${timeoutMs} ms`);
    }
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
}

export function writeText(file, text) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text);
  return file;
}

// A fake agy, an empty user home, a plugin data folder and a workspace, each in a temp folder of its own.
export function setUpAgy(behavior = "ok", extraEnv = {}) {
  const binDir = makeTempDir();
  const home = makeTempDir();
  const dataDir = makeTempDir();
  installFakeAgy(binDir, behavior);
  return {
    binDir,
    home,
    dataDir,
    workspace: makeTempDir(),
    env: buildEnv(binDir, { HOME: home, USERPROFILE: home, CLAUDE_PLUGIN_DATA: dataDir, ...extraEnv }),
    userSettings: (value) =>
      writeText(
        path.join(home, ".gemini", "antigravity-cli", "settings.json"),
        typeof value === "string" ? value : JSON.stringify(value)
      ),
    runFolders: () => (fs.existsSync(path.join(dataDir, "runs")) ? fs.readdirSync(path.join(dataDir, "runs")) : [])
  };
}

// Runs fn with exactly this environment in the test's own process.
export async function withEnv(env, fn) {
  const saved = { ...process.env };
  const replace = (next) => {
    for (const key of Object.keys(process.env)) {
      delete process.env[key];
    }
    Object.assign(process.env, next);
  };
  replace(env);
  try {
    return await fn();
  } finally {
    replace(saved);
  }
}
