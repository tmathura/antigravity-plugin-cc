// Changed from upstream codex-plugin-cc (Apache-2.0), through copilot-plugin-cc: fakes the agy CLI
// (only --version and login --status so far) instead of the codex app server.
import fs from "node:fs";
import path from "node:path";
import process from "node:process";

import { writeExecutable } from "./helpers.mjs";

export const FAKE_AGY_VERSION = "1.6.0";

// Behaviours (FAKE_AGY_BEHAVIOR, else the argument of installFakeAgy):
//   ok              `--version` prints FAKE_AGY_VERSION if set, else 1.6.0; `login --status`
//                   reports a signed-in account
//   not-signed-in   `login --status` exits 1 with an error on stderr (not the real agy text)
// Any other behaviour exits 1 with an error on stderr, so a misspelt one cannot pass as signed in.
// The arguments must match exactly. Any other argument list exits 1 with an error on stderr and
// nothing on stdout.
export function installFakeAgy(binDir, behavior = "ok") {
  const scriptPath = path.join(binDir, "agy");
  const source = `#!/usr/bin/env node
const BEHAVIOR = process.env.FAKE_AGY_BEHAVIOR ?? ${JSON.stringify(behavior)};
const args = JSON.stringify(process.argv.slice(2));

if (BEHAVIOR !== "ok" && BEHAVIOR !== "not-signed-in") {
  console.error("fake agy: unknown behavior: " + BEHAVIOR);
  process.exit(1);
}

if (args === JSON.stringify(["--version"])) {
  console.log(process.env.FAKE_AGY_VERSION || ${JSON.stringify(FAKE_AGY_VERSION)});
  process.exit(0);
}
if (args === JSON.stringify(["login", "--status"])) {
  if (BEHAVIOR === "not-signed-in") {
    console.error("fake agy: not signed in");
    process.exit(1);
  }
  console.log("Signed in as tests@example.com (Google OAuth)");
  process.exit(0);
}
console.error("fake agy: unsupported arguments: " + args);
process.exit(1);
`;
  writeExecutable(scriptPath, source);

  // On Windows, npm installs a .cmd shim, which resolveLauncher reads to find the script.
  if (process.platform === "win32") {
    const cmdShim = `@ECHO off\r\nSET dp0=%~dp0\r\nnode "%dp0%\\agy" %*\r\n`;
    fs.writeFileSync(path.join(binDir, "agy.cmd"), cmdShim, { encoding: "utf8" });
  }

  return { scriptPath };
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
