#!/usr/bin/env node
// Changed from upstream codex-plugin-cc (Apache-2.0), through copilot-plugin-cc: ported from
// codex-companion.mjs for the agy CLI. Setup checks the agy version and the sign-in route in use, and offers
// no npm install, because agy has no npm package; there is no transfer subcommand. The other subcommands
// are not ported yet.
import path from "node:path";
import process from "node:process";

import { assertCheckPlacement, getAgyAuthStatus, getAgyAvailability, getSessionRuntimeStatus } from "./lib/antigravity.mjs";
import { parseArgs, splitRawArgumentString } from "./lib/args.mjs";
import { replaceApiKey, replaceCutApiKey } from "./lib/fs.mjs";
import { binaryAvailable } from "./lib/process.mjs";
import { renderSetupReport } from "./lib/render.mjs";
import { getConfig, setConfig } from "./lib/state.mjs";
import { resolveWorkspaceRoot } from "./lib/workspace.mjs";

const SIGN_IN_STEPS = {
  google: [
    "Run `!agy login`.",
    "Or use Application Default Credentials: set `AGY_ADC_AUTH=true`, and `GOOGLE_APPLICATION_CREDENTIALS` when the credential file is not in its default place.",
    "Or use an API key: set `modelProvider` to `gemini` in `~/.gemini/antigravity-cli/settings.json`, and set `GEMINI_API_KEY`."
  ],
  adc: [
    "Set up Application Default Credentials (`!gcloud auth application-default login`), or set `GOOGLE_APPLICATION_CREDENTIALS` to the full path of a credential file. `CLOUDSDK_CONFIG`, when it is set, must be a full path too. To use your Google account instead, unset `AGY_ADC_AUTH` and run `!agy login`."
  ],
  "api-key": [
    "Set `GEMINI_API_KEY` to a valid Gemini API key and restart Claude Code. To use your Google account instead, remove `modelProvider` from `~/.gemini/antigravity-cli/settings.json`, unset `AGY_ADC_AUTH` if it is set, and run `!agy login`."
  ]
};

function printUsage() {
  console.log(
    [
      "Usage:",
      "  node scripts/antigravity-companion.mjs setup [--enable-review-gate|--disable-review-gate] [--json]"
    ].join("\n")
  );
}

function outputResult(value, asJson) {
  if (asJson) {
    console.log(JSON.stringify(value, null, 2));
  } else {
    process.stdout.write(value);
  }
}

function normalizeArgv(argv) {
  if (argv.length === 1) {
    const [raw] = argv;
    if (!raw || !raw.trim()) {
      return [];
    }
    return splitRawArgumentString(raw);
  }
  return argv;
}

function parseCommandInput(argv, config = {}) {
  return parseArgs(normalizeArgv(argv), {
    ...config,
    aliasMap: {
      C: "cwd",
      ...(config.aliasMap ?? {})
    }
  });
}

function resolveCommandCwd(options = {}) {
  return options.cwd ? path.resolve(process.cwd(), options.cwd) : process.cwd();
}

function resolveCommandWorkspace(options = {}) {
  return resolveWorkspaceRoot(resolveCommandCwd(options));
}

// A plugin data folder that is refused has no state; the agy check reports the refusal.
function isReviewGateEnabled(workspaceRoot) {
  try {
    return Boolean(getConfig(workspaceRoot).stopReviewGate);
  } catch {
    return false;
  }
}

async function buildSetupReport(cwd, actionsTaken = []) {
  const workspaceRoot = resolveWorkspaceRoot(cwd);
  // Not in cwd: a relative PATH entry would name a node in the folder of --cwd.
  const nodeStatus = binaryAvailable("node", ["--version"]);
  const agyStatus = await getAgyAvailability(cwd);
  const authStatus = await getAgyAuthStatus(cwd, { availability: agyStatus });
  const reviewGateEnabled = isReviewGateEnabled(workspaceRoot);

  const nextSteps = [];
  if (agyStatus.message && agyStatus.message !== agyStatus.detail) {
    nextSteps.push(agyStatus.message);
  }
  if (agyStatus.available && !authStatus.loggedIn && authStatus.requiresGoogleAuth !== null) {
    nextSteps.push(...SIGN_IN_STEPS[authStatus.authMethod]);
  }
  if (!reviewGateEnabled) {
    nextSteps.push("Optional: run `/antigravity:setup --enable-review-gate` to require a fresh review before stop.");
  }

  return {
    ready: nodeStatus.available && agyStatus.available && authStatus.loggedIn,
    node: { ...nodeStatus, detail: replaceCutApiKey(nodeStatus.detail) },
    agy: agyStatus,
    auth: authStatus,
    sessionRuntime: getSessionRuntimeStatus(),
    reviewGateEnabled,
    actionsTaken,
    nextSteps
  };
}

async function handleSetup(argv) {
  const { options } = parseCommandInput(argv, {
    valueOptions: ["cwd"],
    booleanOptions: ["json", "enable-review-gate", "disable-review-gate"]
  });

  if (options["enable-review-gate"] && options["disable-review-gate"]) {
    throw new Error("Choose either --enable-review-gate or --disable-review-gate.");
  }

  const cwd = resolveCommandCwd(options);
  const workspaceRoot = resolveCommandWorkspace(options);
  const actionsTaken = [];

  if (options["enable-review-gate"] || options["disable-review-gate"]) {
    // The report makes the same check, but only after the change is saved.
    assertCheckPlacement(workspaceRoot);
  }
  if (options["enable-review-gate"]) {
    setConfig(workspaceRoot, "stopReviewGate", true);
    actionsTaken.push(`Enabled the stop-time review gate for ${replaceApiKey(workspaceRoot)}.`);
  } else if (options["disable-review-gate"]) {
    setConfig(workspaceRoot, "stopReviewGate", false);
    actionsTaken.push(`Disabled the stop-time review gate for ${replaceApiKey(workspaceRoot)}.`);
  }

  const finalReport = await buildSetupReport(cwd, actionsTaken);
  outputResult(options.json ? finalReport : renderSetupReport(finalReport), options.json);
}

async function main() {
  const [subcommand, ...argv] = process.argv.slice(2);
  if (!subcommand || subcommand === "help" || subcommand === "--help") {
    printUsage();
    return;
  }

  switch (subcommand) {
    case "setup":
      await handleSetup(argv);
      break;
    default:
      throw new Error(`Unknown subcommand: ${subcommand}`);
  }
}

main().catch((error) => {
  const message = error instanceof Error ? error.message : String(error);
  process.stderr.write(`${replaceApiKey(message)}\n`);
  process.exitCode = 1;
});
