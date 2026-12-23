// Shared by the tests that run the adapter, the transport or the companion against the fake agy.
import { spawn } from "node:child_process";
import { subscribe } from "node:diagnostics_channel";
import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

import { buildEnv, installFakeAgy } from "./fake-agy-fixture.mjs";
import { makeTempDir } from "./helpers.mjs";

export const IS_WINDOWS = process.platform === "win32";
const script = (name) => fileURLToPath(new URL(`../plugins/antigravity/scripts/${name}`, import.meta.url));
export const COMPANION = script("antigravity-companion.mjs");
export const GATE_HOOK = script("stop-review-gate-hook.mjs");
export const SESSION_HOOK = script("session-lifecycle-hook.mjs");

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
  // The temp folder of macOS is a link, and the fake agy reports its real working folder.
  const dataDir = fs.realpathSync.native(makeTempDir());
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

// Not run() of helpers.mjs: it blocks this process, and the tests of a file can run at the same time.
export function runScript(file, args, { input = null, ...options }) {
  return new Promise((resolve) => {
    const stdin = input === null ? "ignore" : "pipe";
    const child = spawn(process.execPath, [file, ...args], { ...options, stdio: [stdin, "pipe", "pipe"], windowsHide: true });
    const out = { stdout: "", stderr: "" };
    for (const name of Object.keys(out)) {
      child[name].setEncoding("utf8").on("data", (chunk) => (out[name] += chunk));
    }
    child.stdin?.end(input);
    child.once("close", (status) => resolve({ status, ...out }));
  });
}

export const runCompanion = (args, options) => runScript(COMPANION, args, options);

// As a slash command does it: the companion names a new file, and Claude writes the user's text to it.
export async function writeHandoffFile(options, text) {
  const { stdout } = await runCompanion(["args-file"], options);
  const file = stdout.trimEnd();
  fs.writeFileSync(file, text, { flag: "wx" });
  return file;
}

export function resolveStateDir({ dataDir }) {
  const root = path.join(dataDir, "state");
  return path.join(root, fs.readdirSync(root)[0]);
}

export function readJobs(agy) {
  return JSON.parse(fs.readFileSync(path.join(resolveStateDir(agy), "state.json"), "utf8")).jobs;
}

// The state file is replaced through a rename, which a read on Windows can meet halfway.
export function findJob(agy, id) {
  try {
    return readJobs(agy).find((job) => job.id === id) ?? null;
  } catch {
    return null;
  }
}

export function readTree(dir) {
  const files = fs.readdirSync(dir, { recursive: true, withFileTypes: true }).filter((entry) => entry.isFile());
  return Object.fromEntries(files.map((entry) => path.join(entry.parentPath, entry.name)).map((file) => [file, fs.readFileSync(file, "latin1")]));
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
