// Changed from upstream codex-plugin-cc (Apache-2.0), through copilot-plugin-cc: ported from codex.mjs for
// the agy CLI in print mode. This module alone builds agy arguments, settings and agent files, and decides
// permissions. Each run gets one of three profiles, with an agy home of its own; a folder that holds agy
// customizations is refused; the init event is checked before the prompt is sent, and every tool step is
// checked while agy runs. A review gets its context in the prompt, or in files in its own folder; its JSON is
// taken from the answer text and checked against the schema here. A task is read-only unless it may
// write; a task to continue is found in the plugin's own job state. There is no broker, no shared runtime and
// no session transfer. On Windows, a named pipe is held while agy runs, so that a later stop can tell its
// pid from a reused one.
/**
 * @typedef {import("./print-mode-protocol").InitEvent} InitEvent
 * @typedef {import("./print-mode-protocol").PrintModeEvent} PrintModeEvent
 * @typedef {import("./print-mode-protocol").PrintModeExit} PrintModeExit
 * @typedef {import("./print-mode-protocol").ResultPayload} ResultPayload
 * @typedef {import("./print-mode-protocol").StepUpdatePayload} StepUpdatePayload
 * @typedef {"review" | "read" | "write"} ProfileName
 * @typedef {((update: string | { message: string, phase: string | null, threadId?: string | null, turnId?: string | null, stderrMessage?: string | null, logTitle?: string | null, logBody?: string | null }) => void)} ProgressReporter
 * @typedef {{ profile: ProfileName, workDir: string, realWorkDir: string, gitDirs: string[] }} RunScope
 * @typedef {{
 *   threadId: string | null,
 *   result: ResultPayload | null,
 *   touchedFiles: Set<string>,
 *   error: (Error & { didNotRun?: boolean }) | null,
 *   stderr: string,
 *   onProgress: ProgressReporter | null
 * }} TurnCaptureState
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import process from "node:process";

import { holdsApiKey, readApiKey, readJsonFile, replaceApiKey, replaceCutApiKey } from "./fs.mjs";
import {
  buildCollectionGuidance,
  formatPatchList,
  GIT_LOCATION,
  gitEnvWithoutLocation,
  listGitDirs,
  writePatchList,
  writeReviewPatches
} from "./git.mjs";
import { AgyPrintModeClient, describeFailedStop, runShortCommand, SIGNAL_EXIT_CODES } from "./print-mode.mjs";
import { holdChild, resolveLauncher } from "./process.mjs";
import {
  assertPluginDataPlacement,
  ensureAgyHomeDir,
  ensureOwnerOnlyDir,
  ensureRunDir,
  generateJobId,
  hasPendingStop,
  isFullyQualified,
  listJobs,
  resolveAgyHomeDir,
  resolveJobsDir,
  resolveRealPath,
  resolveRunDir,
  writeFileAtomic
} from "./state.mjs";
import { findGitMarkerRoot, resolveWorkspaceRoot } from "./workspace.mjs";

const MIN_AGY_VERSION = [1, 6, 0];
const INSTALL_PAGE = "https://antigravity.google/docs/getting-started/?tab=cli";
const INSTALL_MESSAGE = `\`agy\` is not installed. Install it from ${INSTALL_PAGE}, then run \`/antigravity:setup\`.`;
const SETUP_HINT = "Run `/antigravity:setup` to check `agy` and the sign-in.";
const VERSION_CHECK_TIMEOUT_MS = 30 * 1000;
const LOGIN_CHECK_TIMEOUT_MS = 60 * 1000;
// With this variable set, agy ignores `modelProvider` and the API key.
const ADC_SWITCH = process.platform === "win32" ? /^AGY_ADC_AUTH$/i : /^AGY_ADC_AUTH$/;
const LOGIN_CHECK_PROMPT = "Reply with OK";
// agy ends a gate run itself first; the plugin's own limit leaves room inside the hook's 900 s.
const GATE_PRINT_TIMEOUT = "780s";
const GATE_TIMEOUT_MS = 800 * 1000;
// agy drops the end of a longer message without a notice.
const MAX_MESSAGE_BYTES = 128 * 1024;
export const VALID_EFFORTS = ["low", "medium", "high", "xhigh"];
export const DEFAULT_CONTINUE_PROMPT =
  "Continue from the current thread state. Pick the next highest-value step and follow through until the task is resolved.";
const ADC_FILE = "application_default_credentials.json";
const CREDENTIAL_PATH_VARS = ["GOOGLE_APPLICATION_CREDENTIALS", "CLOUDSDK_CONFIG"];
// Windows and the default macOS disk treat .GIT and .git as one name.
const IGNORES_CASE = process.platform === "win32" || process.platform === "darwin";

/** @type {Record<ProfileName, { tools: string[], description: string, prompt: string }>} */
const PROFILES = {
  review: {
    tools: ["read_file"],
    description: "Reviews the change that the prompt gives.",
    prompt:
      "You review code changes. The prompt holds the change, or names the files in your working folder that hold it. You can read files in that folder only. Give your answer as text."
  },
  read: {
    tools: ["read_file"],
    description: "Answers questions about the code in the workspace.",
    prompt:
      "You work on the code in the working folder. You can read files there by absolute path, and you cannot change files or run commands. Give your answer as text."
  },
  write: {
    tools: ["read_file", "write_file", "edit_file"],
    description: "Changes the code in the workspace.",
    prompt:
      "You work on the code in the working folder. You can read, write and edit files there by absolute path, and you cannot run commands. Make the change that the prompt asks for, then say what you changed."
  }
};
const WRITE_TOOLS = ["write_file", "edit_file"];
const SHARED_DENY_RULES = [
  "command(*)",
  "read_url(*)",
  "execute_url(*)",
  "download_url(*)",
  "mcp(*)",
  "unsandboxed(*)"
];
const CUSTOMIZATION_NAMES = [".agents", ".agent", "_agents", "_agent"];
const RULE_FILES = ["AGENTS.md", "GEMINI.md"];
const PROTECTED_PATHS = [...CUSTOMIZATION_NAMES, ".gemini/config.json", ...RULE_FILES, ".git"];

export function cleanAgyStderr(stderr) {
  return replaceCutApiKey(
    stderr
      .split(/\r?\n/)
      .map((line) => line.trimEnd())
      .filter(Boolean)
      .join("\n")
  );
}

function shorten(text, limit = 72) {
  // The key goes first: the cut could end inside it.
  const normalized = replaceCutApiKey(String(text ?? "")).trim().replace(/\s+/g, " ");
  return normalized.length <= limit ? normalized : `${normalized.slice(0, limit - 3)}...`;
}

// The setup report shows a detail as one list item.
function oneLine(text) {
  return text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean).join(" ");
}

function messageOf(error) {
  return error instanceof Error ? error.message : String(error);
}

/**
 * @param {ProgressReporter | null | undefined} onProgress
 * @param {string} message
 * @param {string | null} [phase]
 * @returns {boolean} whether the report was made
 */
function emitProgress(onProgress, message, phase = null, extra = {}) {
  try {
    onProgress?.({ message: replaceApiKey(message), phase, ...extra });
    return Boolean(onProgress);
  } catch {
    // A report that fails must not change the result or the error of the run.
    return false;
  }
}

function agentName(profile) {
  return `antigravity-${profile}`;
}

// --- Customizations -------------------------------------------------------------------------------

// "missing", "link", "directory", "other", or "unreadable". Never follows a link.
function entryKind(file) {
  try {
    const stat = fs.lstatSync(file);
    return stat.isSymbolicLink() ? "link" : stat.isDirectory() ? "directory" : "other";
  } catch (error) {
    return ["ENOENT", "ENOTDIR"].includes(error?.code) ? "missing" : "unreadable";
  }
}

// agy looks in the working folder and its parents up to the repository root, or only in the working
// folder outside a repository.
function listCustomizationFolders(start) {
  const folders = [];
  let count = 1;
  for (let dir = start; ; dir = path.dirname(dir)) {
    folders.push(dir);
    const jj = entryKind(path.join(dir, ".jj"));
    if (entryKind(path.join(dir, ".git")) !== "missing" || jj === "directory") {
      return folders;
    }
    // Only a .jj folder is a root for sure. Any other .jj must not hide the folders above it.
    if (jj !== "missing") {
      count = folders.length;
    }
    if (path.dirname(dir) === dir) {
      return folders.slice(0, count);
    }
  }
}

// agy runs hooks and MCP servers from these places before it reads a prompt, and no setting turns that
// off. The walk starts at the given path and at the real path, so a link cannot hide a parent.
export function findAgyCustomizations(workDir) {
  const starts = new Set([path.resolve(workDir), fs.realpathSync.native(workDir)]);
  for (const dir of [...starts].flatMap(listCustomizationFolders)) {
    for (const name of CUSTOMIZATION_NAMES) {
      if (entryKind(path.join(dir, name)) !== "missing") {
        return path.join(dir, name);
      }
    }
    const gemini = path.join(dir, ".gemini");
    const kind = entryKind(gemini);
    if (kind === "link" || kind === "unreadable") {
      return gemini;
    }
    if (kind === "directory" && entryKind(path.join(gemini, "config.json")) !== "missing") {
      return path.join(gemini, "config.json");
    }
  }
  return null;
}

function assertNoCustomizations(workDir) {
  const found = findAgyCustomizations(workDir);
  if (found) {
    const error = new Error(
      `${found} can make \`agy\` run programs, and \`agy\` cannot turn that off, so the plugin does not run \`agy\` in ${workDir}. Move or rename it and retry.`
    );
    throw Object.assign(error, { refused: true });
  }
}

// --- Profiles -------------------------------------------------------------------------------------

function isInside(parent, child) {
  return child === parent || child.startsWith(parent.endsWith(path.sep) ? parent : `${parent}${path.sep}`);
}

// With GIT_DIR and its like set, git does not name the git folder on the disk, so both are looked up. A
// relative GIT_DIR counts from the folder of the caller. GIT_WORK_TREE can put workDir above the repo of
// the caller, so the disk is searched from both.
function findGitDirs(cwd, workDir) {
  const diskEnv = gitEnvWithoutLocation();
  return diskEnv ? [...new Set([...readGitDirs(cwd), ...readGitDirs(cwd, diskEnv), ...readGitDirs(workDir, diskEnv)])] : readGitDirs(workDir);
}

function readGitDirs(workDir, env) {
  try {
    return listGitDirs(workDir, env).map((dir) => resolveRealPath(dir) ?? dir);
  } catch (error) {
    if (error.notRepository && !findGitMarkerRoot(workDir)) {
      return [];
    }
    throw error;
  }
}

// agy matches a rule on a Windows path without its drive letter and with forward slashes.
function writeRule(file) {
  const target = process.platform === "win32" ? file.replace(/^[a-z]:/i, "").replaceAll("\\", "/") : file;
  return `write_file(${target})`;
}

/** @param {RunScope} scope */
function buildWriteDenyRules({ workDir, realWorkDir, gitDirs }) {
  const ownGitDirs = gitDirs.filter((dir) => isInside(realWorkDir, dir));
  const roots = [...new Set([realWorkDir, workDir])];
  for (const dir of [...roots, ...ownGitDirs]) {
    // The rules need the exact path, and the settings file must not hold the key.
    if (holdsApiKey(dir)) {
      throw new Error(
        `A write task cannot run in ${replaceApiKey(dir)}: the path holds the value of GEMINI_API_KEY. Use a read-only task, or a folder with another path.`
      );
    }
    if (/[)*\r\n]/.test(dir) || (process.platform === "win32" && /^[\\/]{2}/.test(dir))) {
      throw new Error(
        `A write task cannot run in ${dir}: \`agy\` cannot protect files in a network folder, or in a path with ")", "*" or a line break. Use a read-only task, or a folder with another path.`
      );
    }
  }
  const relativePaths = new Set([...PROTECTED_PATHS, ...ownGitDirs.map((dir) => path.relative(realWorkDir, dir))]);
  return roots.flatMap((root) => [...relativePaths].map((name) => writeRule(path.join(root, name))));
}

const HOME_SETTINGS = {
  // Refuses every tool, so a run that did not take its own settings can do nothing, and init shows it.
  toolPermission: "strict",
  agentMode: "accept-edits",
  allowNonWorkspaceAccess: false,
  disableSlashCommands: true,
  permissions: { allow: [], ask: [], deny: SHARED_DENY_RULES }
};

/**
 * @param {RunScope} scope
 * @param {string} provider
 */
export function buildRunSettings(scope, provider) {
  const ownRules = scope.profile === "write" ? buildWriteDenyRules(scope) : ["write_file(*)"];
  return {
    ...HOME_SETTINGS,
    toolPermission: "request-review",
    permissions: { ...HOME_SETTINGS.permissions, deny: [...SHARED_DENY_RULES, ...ownRules] },
    ...(provider === "gemini" ? { modelProvider: "gemini" } : {})
  };
}

function buildAgentFile(profile) {
  const { tools, description, prompt } = PROFILES[profile];
  return `---
name: ${agentName(profile)}
description: ${description}
tools: [${tools.join(", ")}]
excludeDefaultComponents: true
mainAgent: true
subagent: false
commandExecutionPolicy: off
---
${prompt}
`;
}

// Another run of the same profile can read the file at this moment, so it changes only when it must.
function writeIfChanged(file, text) {
  try {
    if (fs.readFileSync(file, "utf8") === text) {
      return;
    }
  } catch {
    // A missing or unreadable file is written.
  }
  writeFileAtomic(file, text);
}

/**
 * Writes the profile's agy home and returns its path.
 * @param {ProfileName} profile
 */
function profileFolders(profile) {
  const gemini = path.join(resolveAgyHomeDir(profile), ".gemini");
  return { agents: path.join(gemini, "config", "agents"), settings: path.join(gemini, "antigravity-cli") };
}

// Refuses before anything is written. Each write checks its own folder again.
export function assertCheckPlacement(cwd) {
  const profiles = /** @type {ProfileName[]} */ (Object.keys(PROFILES));
  const homes = profiles.flatMap((profile) => Object.values(profileFolders(profile)));
  for (const dir of [resolveJobsDir(cwd), resolveRunDir("check"), ...homes]) {
    assertPluginDataPlacement(cwd, dir);
  }
}

export function writeRunProfile(cwd, profile) {
  const home = ensureAgyHomeDir(cwd, profile);
  const folders = profileFolders(profile);
  const agents = ensureOwnerOnlyDir(cwd, folders.agents);
  writeIfChanged(path.join(agents, `${agentName(profile)}.md`), buildAgentFile(profile));
  const settings = ensureOwnerOnlyDir(cwd, folders.settings);
  writeIfChanged(path.join(settings, "settings.json"), `${JSON.stringify(HOME_SETTINGS, null, 2)}\n`);
  return home;
}

export function buildAgyArgs(options) {
  // A value that looks like a flag could turn off agy's permission checks.
  for (const [name, value] of [["model", options.model], ["conversation id", options.conversationId]]) {
    if (value && String(value).startsWith("-")) {
      throw new Error(`The ${name} "${value}" starts with "-", so it was not passed to \`agy\`.`);
    }
  }
  if (options.effort && !VALID_EFFORTS.includes(options.effort)) {
    throw new Error(`Unsupported reasoning effort "${options.effort}". Use one of: ${VALID_EFFORTS.join(", ")}.`);
  }
  return [
    "--input-format",
    "stream-json",
    "--output-format",
    "stream-json",
    "--settings",
    options.settingsFile,
    "--agent",
    agentName(options.profile),
    ...(options.gate ? ["--print-timeout", GATE_PRINT_TIMEOUT] : []),
    ...(options.model ? ["--model", replaceApiKey(options.model)] : []),
    ...(options.effort ? ["--effort", options.effort] : []),
    ...(options.conversationId ? ["--conversation", replaceApiKey(options.conversationId)] : [])
  ];
}

// The plugin's home hides the user's gcloud folder on macOS and Linux. An empty variable counts as unset.
function findAdcFile() {
  if (process.env.GOOGLE_APPLICATION_CREDENTIALS) {
    return null;
  }
  const folder =
    process.env.CLOUDSDK_CONFIG ||
    (process.platform === "win32" ? null : path.join(os.homedir(), ".config", "gcloud"));
  // Not path.join: it drops `link/..`, and the system follows the link first.
  const file = folder && `${folder}${path.sep}${ADC_FILE}`;
  return file && fs.existsSync(file) ? file : null;
}

// With no PATH at all, macOS and Linux look in these two folders. Not path.resolve: it drops `link/..`, and
// the system follows the link first.
function searchPath() {
  return (process.env.PATH ?? "/usr/bin:/bin").split(path.delimiter).map((dir) => (path.isAbsolute(dir) ? dir : `${process.cwd()}/${dir}`));
}

export function buildAgyEnv({ home, workDir, adc = false }) {
  const windows = process.platform === "win32";
  const adcFile = adc ? findAdcFile() : null;
  const own = {
    HOME: home,
    // agy lets file tools reach the temp folder, so that folder is the working folder.
    ...(windows ? { USERPROFILE: home, TEMP: workDir, TMP: workDir } : { TMPDIR: workDir, PWD: workDir }),
    // The system looks up a relative PATH entry from the working folder of the child, which differs
    // between the version check and the run. It counts from the caller's folder, as in a shell.
    ...(!windows && process.env.PATH !== undefined ? { PATH: searchPath().join(path.delimiter) } : {}),
    AGY_CLI_DISABLE_AUTO_UPDATE: "true",
    ...(adcFile ? { GOOGLE_APPLICATION_CREDENTIALS: adcFile } : {})
  };
  // Windows treats environment names without case, so another spelling must not stay next to these. A relative
  // GIT_DIR would name another folder from the working folder of agy, one that no rule protects.
  const inherited = Object.entries(process.env).filter(
    ([name]) => !Object.hasOwn(own, windows ? name.toUpperCase() : name) && !GIT_LOCATION.test(name) && (adc || !ADC_SWITCH.test(name))
  );
  return { ...Object.fromEntries(inherited), ...own };
}

// --- Sign-in route --------------------------------------------------------------------------------

function userSettingsFile() {
  return path.join(os.homedir(), ".gemini", "antigravity-cli", "settings.json");
}

// The one key that the plugin takes from the user's own settings.
function resolveProviderConfig() {
  const file = userSettingsFile();
  let text;
  try {
    text = fs.readFileSync(file, "utf8");
  } catch (error) {
    if (["ENOENT", "ENOTDIR"].includes(error?.code)) {
      return { provider: "google" };
    }
    throw new Error(`Cannot read your \`agy\` settings ${file} (${error.code ?? error.message}). Fix the file and retry.`);
  }
  let settings;
  try {
    settings = JSON.parse(text);
  } catch {
    // Not the parser's message: it quotes the file.
  }
  if (!settings || typeof settings !== "object" || Array.isArray(settings)) {
    throw new Error(`Your \`agy\` settings ${file} are not a valid JSON object. Fix the file and retry.`);
  }
  return { provider: settings.modelProvider === "gemini" ? "gemini" : "google" };
}

/** @returns {{ provider: "google" | "gemini", authMethod: "google" | "adc" | "api-key" }} */
function resolveSignInRoute() {
  const { provider } = resolveProviderConfig();
  if (provider === "gemini") {
    return { provider, authMethod: "api-key" };
  }
  return { provider: "google", authMethod: process.env.AGY_ADC_AUTH === "true" ? "adc" : "google" };
}

// Setup, the commands, the worker and the hooks start in different folders, so a path that is not full
// would name a different file for each.
function assertCredentialPaths(authMethod) {
  for (const name of authMethod === "adc" ? CREDENTIAL_PATH_VARS : []) {
    const value = process.env[name];
    if (value && !isFullyQualified(value)) {
      throw new Error(`${name} must be a full path. Set a full path and retry.`);
    }
  }
}

// --- Stream guard ---------------------------------------------------------------------------------

function realPathOrNull(file) {
  try {
    return typeof file === "string" && path.isAbsolute(file) ? fs.realpathSync.native(file) : null;
  } catch {
    return null;
  }
}

/**
 * Throws unless agy took the plugin's settings, home and working folder.
 * @param {InitEvent} event
 * @param {RunScope} scope
 */
export function checkInit(event, scope) {
  const { permission_mode: mode, agent, cwd } = event.init;
  if (mode !== "request-review") {
    throw new Error(`\`agy\` did not take the plugin's settings: its permission mode is "${mode}", not "request-review".`);
  }
  if (agent !== agentName(scope.profile)) {
    throw new Error(`\`agy\` did not take the plugin's agent: it runs "${agent}", not "${agentName(scope.profile)}".`);
  }
  if (realPathOrNull(cwd) !== scope.realWorkDir) {
    throw new Error(`\`agy\` started in the wrong folder: ${cwd}, not ${scope.workDir}.`);
  }
  assertNoCustomizations(scope.workDir);
}

const fold = (text) => (IGNORES_CASE ? text.toLowerCase() : text);

// The path segments below root, or none when the path does not start with it.
function segmentsBelow(root, file) {
  if (!isInside(fold(root), fold(file))) {
    return [];
  }
  const segments = file.slice(root.length).split(path.sep).filter(Boolean).map(fold);
  // Windows opens "AGENTS.md." and "AGENTS.md::$DATA" as AGENTS.md.
  return process.platform === "win32" ? segments.map((segment) => segment.replace(/:.*$/, "").replace(/[ .]+$/, "")) : segments;
}

function holdsProtectedWritePath(segments) {
  const single = [...CUSTOMIZATION_NAMES, ...RULE_FILES].map(fold);
  return segments.some(
    (segment, index) => single.includes(segment) || (segment === ".gemini" && segments[index + 1] === "config.json")
  );
}

// macOS and Linux follow a link before the ".." that comes after it; path.resolve does not. Windows does as
// path.resolve does. It is not known which of the two agy uses, so a path must pass in both forms.
function resolveStepPath(workDir, file) {
  if (process.platform === "win32") {
    return resolveRealPath(path.resolve(workDir, file));
  }
  let current = path.isAbsolute(file) ? path.sep : workDir;
  for (const part of file.split(path.sep)) {
    if (part !== "..") {
      current = path.join(current, part);
      continue;
    }
    const real = resolveRealPath(current);
    if (!real) {
      return null;
    }
    current = path.dirname(real);
  }
  return resolveRealPath(current);
}

/**
 * Throws when a step uses a tool or a path outside the profile, or shows that agy refused a tool.
 * @param {StepUpdatePayload} step
 * @param {RunScope} scope
 */
export function checkStep(step, scope) {
  if (step.subagent_info != null) {
    throw new Error("`agy` started a subagent, which the plugin does not allow. The run was stopped.");
  }
  if (step.step_type !== "tool" && step.tool_name == null && step.tool_info == null) {
    return;
  }

  const infoName = step.tool_info?.name;
  const tool = step.tool_name ?? infoName;
  if (step.tool_name != null && infoName != null && step.tool_name !== infoName) {
    throw new Error(`\`agy\` gave two names for one tool, "${step.tool_name}" and "${infoName}". The run was stopped.`);
  }
  if (!PROFILES[scope.profile].tools.includes(tool)) {
    throw new Error(
      `\`agy\` used the tool "${tool ?? ""}", which a ${scope.profile} run does not allow (path: ${step.tool_info?.parameters?.Path ?? "none"}). The run was stopped.`
    );
  }

  const file = step.tool_info?.parameters?.Path;
  if (typeof file !== "string" || !file) {
    throw new Error("`agy` changed its stream output: a file tool step has no `Path`. The plugin was tested with `agy` 1.6.2.");
  }
  const given = path.resolve(scope.workDir, file);
  const reals = [resolveRealPath(given), resolveStepPath(scope.workDir, file)];
  if (reals.some((real) => !real || !isInside(scope.realWorkDir, real))) {
    throw new Error(`\`agy\` used ${tool} on ${file}, which is outside ${scope.workDir}. The run was stopped.`);
  }
  // Below the given root when the path starts with it, else below the real root.
  const asGiven = segmentsBelow(scope.workDir, given);
  const segments = [asGiven.length > 0 ? asGiven : segmentsBelow(scope.realWorkDir, given), ...reals.map((real) => segmentsBelow(scope.realWorkDir, real))];
  if (scope.gitDirs.some((dir) => reals.some((real) => isInside(dir, real))) || segments.some((list) => list.includes(".git"))) {
    throw new Error(`\`agy\` used ${tool} on ${file}, which is in a git folder. The run was stopped.`);
  }
  if (WRITE_TOOLS.includes(tool) && segments.some(holdsProtectedWritePath)) {
    throw new Error(
      `\`agy\` used ${tool} on ${file}, which can change what later runs do. The run was stopped, but the file may be written: check it.`
    );
  }

  // On the original text: a key that holds one of these words must not hide the refusal.
  const errorText = String(step.tool_info?.error?.message ?? "");
  if (/permission check failed|deny rule/i.test(errorText)) {
    throw new Error(`\`agy\` refused ${tool} on ${file}: ${replaceCutApiKey(errorText)}`);
  }
}

function describeResultError(error) {
  const text = typeof error === "string" ? error : error == null ? "" : error.message ?? JSON.stringify(error);
  return String(text);
}

/**
 * The reason that a finished run failed, or null. agy exits 0 after a refused tool, so the exit code
 * alone proves nothing.
 * @param {{ exit: PrintModeExit, result: ResultPayload | null, protocolError: Error | null, forcedExit: boolean, messageSent: boolean, ready: boolean, stderr: string, rawStderr?: string, workDir: string }} run
 */
export function checkResult({ exit, result, protocolError, forcedExit, messageSent, ready, stderr, rawStderr = stderr, workDir }) {
  const withStderr = (message) => new Error(stderr ? `${message}\n${stderr}` : message);
  const outputOpen = /** @type {{ outputOpen?: boolean } | null} */ (protocolError)?.outputOpen;
  if (protocolError && !outputOpen) {
    return protocolError;
  }
  // Before a failed stop and an output that stays open, which would hide agy's own error. A SUCCESS that also names an error proves nothing.
  const reported = describeResultError(result?.error);
  if (result && (result.status !== "SUCCESS" || reported)) {
    const error = withStderr(`\`agy\` ended with the status ${result.status}. ${replaceCutApiKey(reported)}`.trim());
    // On the original text, as in checkStep.
    return !ready || /API_KEY_INVALID|API key not valid/i.test(`${reported}\n${rawStderr}`) ? new Error(`${error.message}\n${SETUP_HINT}`) : error;
  }
  if (protocolError) {
    return protocolError;
  }
  if (exit.error) {
    return Object.assign(isMissingProgram(exit.error, workDir) ? new Error(INSTALL_MESSAGE) : exit.error, { didNotRun: true });
  }
  const how = exit.signal ? `signal ${exit.signal}` : `exit ${exit.exitCode}`;
  if (!result) {
    const error = withStderr(`\`agy\` stopped before it sent a result (${how}).`);
    // agy ends before init when nobody is signed in.
    return ready ? error : new Error(`${error.message}\n${SETUP_HINT}`);
  }
  if (!messageSent) {
    return withStderr("`agy` reported success, but the whole prompt could not be sent to it.");
  }
  const denied = result.denied_actions;
  if (denied != null && !(Array.isArray(denied) && denied.length === 0)) {
    const names = Array.isArray(denied) ? denied.map((entry) => replaceCutApiKey(String(entry?.action ?? "unknown"))).join(", ") : JSON.stringify(denied);
    return withStderr(`\`agy\` refused an action that the run needs: ${names}.`);
  }
  // On the original text, as in checkStep.
  if (/auto-denied/i.test(rawStderr)) {
    return withStderr("`agy` refused an action that the run needs.");
  }
  if (!forcedExit && exit.exitCode !== 0) {
    return withStderr(`\`agy\` reported success but then failed (${how}).`);
  }
  return null;
}

// --- Runs -----------------------------------------------------------------------------------------

/**
 * @param {TurnCaptureState} state
 * @param {PrintModeEvent} event
 * @param {RunScope} scope
 */
function applyTurnEvent(state, event, scope) {
  if (event.event === "result") {
    state.result = event.result;
    state.threadId ??= cleanId(event.result.conversation_id);
    emitProgress(state.onProgress, `Turn ${event.result.status === "SUCCESS" ? "completed" : "failed"}.`, "finalizing");
    return;
  }
  if (event.event !== "step_update") {
    return;
  }
  const step = event.step_update;
  checkStep(step, scope);
  state.threadId ??= cleanId(step.conversation_id);
  const tool = step.tool_name ?? step.tool_info?.name;
  if (!tool) {
    return;
  }
  const file = String(step.tool_info?.parameters?.Path);
  const editing = WRITE_TOOLS.includes(tool);
  const phase = editing ? "editing" : "investigating";
  const errorText = step.tool_info?.error?.message;
  if (step.state === "ACTIVE") {
    emitProgress(state.onProgress, `Running tool: ${tool} (${file}).`, phase);
  } else if (errorText) {
    emitProgress(state.onProgress, `Tool ${tool} failed: ${shorten(errorText, 96)}`, phase);
  } else {
    emitProgress(state.onProgress, `Tool ${tool} completed.`, phase);
    if (editing) {
      state.touchedFiles.add(replaceApiKey(file));
    }
  }
}

function cleanId(id) {
  return id == null ? null : replaceApiKey(String(id));
}

/** @param {TurnCaptureState} state */
function applyInit(state, event, scope) {
  const { permission_mode, agent, cwd } = event.init;
  // Before the check, so the log of a refused run shows what agy reported.
  emitProgress(state.onProgress, `agy init: ${JSON.stringify({ permission_mode, agent, cwd })}`, "starting");
  checkInit(event, scope);
  state.threadId = cleanId(event.conversation_id);
  emitProgress(state.onProgress, `Conversation ready (${state.threadId}).`, "starting", { threadId: state.threadId });
}

/** @param {TurnCaptureState} state */
async function captureTurn(client, state) {
  const exit = await client.exitPromise;
  state.stderr = cleanAgyStderr(client.stderr);
  state.error = checkResult({
    exit,
    result: state.result,
    protocolError: client.protocolError,
    forcedExit: client.forcedExit,
    messageSent: client.messageSent,
    ready: client.ready,
    stderr: state.stderr,
    rawStderr: client.stderr,
    workDir: client.cwd
  });
  if (state.error) {
    state.error.message = replaceApiKey(state.error.message);
    emitProgress(state.onProgress, `agy error: ${state.error.message}`, "failed");
  }
  return state.error;
}

// The run folder stays, because a process that still runs can use it. When agy itself has ended, its id
// can go to another program, so no job may keep it for a later cancel.
function buildFailedStopError(reason, stopError, agy, runDir) {
  const { ended, message } = describeFailedStop(agy, stopError);
  const text = [reason, message, `The run folder ${runDir} was kept.`].filter(Boolean).join("\n");
  return Object.assign(new Error(replaceApiKey(text)), {
    keepsRunDir: true,
    ...(ended ? {} : { agyStillRunning: true, agyPid: agy.pid })
  });
}

function buildLeftChildError(reason, client, runDir) {
  const text = `${client.protocolError.message} That program can still run, so the run folder ${runDir} was kept.`;
  return Object.assign(new Error(replaceApiKey([reason, text].filter(Boolean).join("\n"))), { keepsRunDir: true });
}

async function withPrintMode(workDir, runDir, options, fn) {
  /** @type {AgyPrintModeClient | null} */
  let client = null;
  const start = () => {
    client = AgyPrintModeClient.start(workDir, options.launch);
    // Before the caller saves the pid, so that its mark can name the pipe.
    holdChild(client.proc);
    return client.proc?.pid ?? null;
  };
  // A job's guard starts agy inside its locked state update, so a cancel either sees the agy pid or
  // finds a job that never starts agy. A guard that declines does not call start.
  try {
    if (options.guardStart) {
      options.guardStart(start);
    } else {
      start();
    }
  } catch (error) {
    // agy may have started before the guard failed, for example when its pid could not be saved.
    const stopError = client ? await client.close().then(() => null, (closeError) => closeError) : null;
    if (stopError) {
      throw buildFailedStopError(messageOf(error), stopError, client.proc, runDir);
    }
    throw client?.childMayRun ? buildLeftChildError(messageOf(error), client, runDir) : error;
  }
  if (!client) {
    throw new Error("The job was cancelled or removed before `agy` started, so `agy` was not started.");
  }
  const error = await fn(client);
  if (client.childMayRun) {
    throw buildLeftChildError(error && error !== client.protocolError ? error.message : null, client, runDir);
  }
  await client.close().catch((stopError) => {
    throw buildFailedStopError(error?.didNotRun ? null : error?.message, stopError, client.proc, runDir);
  });
}

// A missing working folder gives ENOENT too, and so does an agy script whose interpreter is missing.
function isMissingProgram(error, workDir) {
  return (
    /** @type {NodeJS.ErrnoException | null} */ (error)?.code === "ENOENT" &&
    fs.existsSync(workDir) &&
    !searchPath().some((dir) => fs.existsSync(`${dir}/agy`))
  );
}

function findLauncher() {
  const launcher = resolveLauncher("agy");
  if (launcher.command) {
    return launcher;
  }
  // An agy.cmd that is not an npm shim is a broken install, not a missing one.
  const missing = launcher.detail === "not found";
  throw Object.assign(new Error(missing ? INSTALL_MESSAGE : `Could not run \`agy\`: ${launcher.detail}`), { missing });
}

// On Windows a process that has just ended can hold its working folder for a moment.
function removeRunFolder(runDir) {
  try {
    fs.rmSync(runDir, { recursive: true, force: true, maxRetries: 10, retryDelay: 20 });
    return null;
  } catch (error) {
    return replaceApiKey(`The run folder ${runDir} could not be removed (${error.code ?? error.message}).`);
  }
}

function serializeMessage(prompt) {
  /** @type {import("./print-mode-protocol").UserMessage} */
  const message = { event: "user", message: { role: "user", content: [{ type: "text", text: replaceApiKey(prompt.trim()) }] } };
  return `${JSON.stringify(message)}\n`;
}

export function fitsOneMessage(prompt) {
  return Buffer.byteLength(serializeMessage(prompt), "utf8") <= MAX_MESSAGE_BYTES;
}

function buildUserMessage(prompt, kind = "task") {
  const line = serializeMessage(prompt);
  if (!fitsOneMessage(prompt)) {
    const size = Math.ceil(Buffer.byteLength(line, "utf8") / 1024);
    throw new Error(`The ${kind} prompt is ${size} KiB; the limit is ${MAX_MESSAGE_BYTES / 1024} KiB.`);
  }
  return line;
}

// The patch files are written before agy starts, when print-mode has no signal handler yet, and a signal
// skips finally. They hold the user's code, so they must not stay.
async function prepareInRunFolder(runDir, prepare) {
  const onSignal = (signal) => {
    removeRunFolder(runDir);
    process.exit(SIGNAL_EXIT_CODES[signal]);
  };
  process.on("SIGTERM", onSignal);
  process.on("SIGINT", onSignal);
  try {
    return await prepare();
  } finally {
    process.off("SIGTERM", onSignal);
    process.off("SIGINT", onSignal);
  }
}

/** @param {TurnCaptureState} turnState */
export function buildResultStatus(turnState) {
  return turnState.error ? 1 : 0;
}

async function runAgyTurn(cwd, options) {
  const profile = /** @type {ProfileName} */ (options.profile);
  if (!Object.hasOwn(PROFILES, profile)) {
    throw new Error(`Unknown run profile "${profile}".`);
  }
  const { preparePrompt } = options;
  const prompt = options.prompt?.trim() || options.defaultPrompt || "";
  if (!prompt && !preparePrompt) {
    throw new Error("A prompt is required for this Antigravity run.");
  }
  let message = preparePrompt ? null : buildUserMessage(prompt);
  const launcher = findLauncher();
  // Setup passes the route that it reports, so a settings file that changes meanwhile cannot split the two.
  const route = options.route ?? resolveSignInRoute();
  assertCredentialPaths(route.authMethod);

  const runId = options.runId ?? generateJobId("run");
  const runDir = resolveRunDir(runId);
  let keepsRunDir = false;
  // Outside the try: when this refuses a link, a cleanup would delete through that link.
  ensureRunDir(cwd, runId);
  try {
    const workDir =
      profile === "review" ? ensureOwnerOnlyDir(cwd, path.join(runDir, "work")) : path.resolve(resolveWorkspaceRoot(cwd));
    /** @type {RunScope} */
    const scope = {
      profile,
      workDir,
      realWorkDir: fs.realpathSync.native(workDir),
      // A review can read only its own folder in the plugin data folder, so no git folder is in reach.
      gitDirs: profile === "review" ? [] : findGitDirs(cwd, workDir)
    };
    const settingsFile = path.join(runDir, "settings.json");
    writeFileAtomic(settingsFile, `${JSON.stringify(buildRunSettings(scope, route.provider), null, 2)}\n`);
    const args = buildAgyArgs({ ...options, profile, settingsFile });
    message ??= await prepareInRunFolder(runDir, async () => buildUserMessage(await preparePrompt(workDir), "review"));
    assertNoCustomizations(workDir);
    const home = writeRunProfile(cwd, profile);

    emitProgress(options.onProgress, "Starting Antigravity run.", "starting");
    /** @type {TurnCaptureState} */
    const state = {
      threadId: null,
      result: null,
      touchedFiles: new Set(),
      error: null,
      stderr: "",
      onProgress: options.onProgress ?? null
    };
    const launch = {
      command: launcher.command,
      args: [...launcher.args, ...args],
      message,
      env: buildAgyEnv({ home, workDir, adc: route.authMethod === "adc" }),
      onInit: (event) => applyInit(state, event, scope),
      onEvent: (event) => applyTurnEvent(state, event, scope),
      initTimeoutMs: options.initTimeoutMs,
      resultGraceMs: options.resultGraceMs,
      timeoutMs: options.timeoutMs ?? (options.gate ? GATE_TIMEOUT_MS : undefined),
      terminateImpl: options.terminateImpl
    };
    await withPrintMode(workDir, runDir, { launch, guardStart: options.guardStart }, (client) => captureTurn(client, state));
    return {
      status: buildResultStatus(state),
      threadId: state.threadId,
      // Print mode has one turn per run and streams no reasoning.
      turnId: null,
      reasoningSummary: [],
      finalMessage: replaceCutApiKey(String(state.result?.response ?? "")),
      error: state.error,
      stderr: state.stderr,
      touchedFiles: [...state.touchedFiles]
    };
  } catch (error) {
    keepsRunDir = Boolean(error?.keepsRunDir);
    throw error;
  } finally {
    const leftover = keepsRunDir ? null : removeRunFolder(runDir);
    if (leftover && !emitProgress(options.onProgress, leftover)) {
      process.stderr.write(`${leftover}\n`);
    }
  }
}

/**
 * One run of agy. A run that agy or a check failed gives status 1 and the error; a refusal before the
 * start, and an agy that could not be stopped, throw.
 */
export async function runPrintModeTurn(cwd, options) {
  await ensureAgyAvailable(cwd, options);
  return runAgyTurn(cwd, options);
}

// agy drops the end of a long message, so the size that counts is the whole message, not the diff.
async function prepareReviewPrompt(context, buildPrompt, workDir) {
  if (context.inputMode === "inline-diff" && !context.omitsText) {
    const prompt = buildPrompt({ guidance: context.collectionGuidance, reviewInput: context.content });
    if (fitsOneMessage(prompt)) {
      return prompt;
    }
  }
  const guidance = buildCollectionGuidance({ includeDiff: false });
  const patches = await writeReviewPatches(context, workDir);
  const prompt = buildPrompt({ guidance, reviewInput: formatPatchList(context.repositorySummary, patches) });
  if (fitsOneMessage(prompt)) {
    return prompt;
  }
  const listFile = writePatchList(workDir, context.repositorySummary, patches);
  return buildPrompt({ guidance, reviewInput: `The list of the patch files is in ${listFile}.` });
}

/**
 * agy has no built-in reviewer, so both reviews are one run of the review profile.
 * @param {string} cwd
 * @param {{ context: any, buildPrompt: (parts: { guidance: string, reviewInput: string }) => string, [option: string]: any }} options
 */
export async function runPrintModeReview(cwd, { context, buildPrompt, ...options }) {
  const result = await runPrintModeTurn(cwd, {
    ...options,
    profile: "review",
    conversationId: null,
    preparePrompt: (workDir) => prepareReviewPrompt(context, buildPrompt, workDir)
  });
  return { ...result, reviewText: result.finalMessage };
}

// The gate's hook measures its prompt with this block too.
export function formatContextBlock(files) {
  return `\n\nThese files hold the context. Read them with \`read_file\`:\n${listFiles(files)}`;
}

function listFiles(files) {
  return files.map((file) => `- ${file}`).join("\n");
}

// The gate's hook collects its context before this run has a folder. The block goes to the end and fills no
// placeholder, because the prompt holds text that Claude wrote.
function addContextFiles(prompt, contextDir, workDir) {
  const entries = fs.readdirSync(contextDir, { withFileTypes: true }).filter((entry) => entry.isFile());
  const files = entries.map(({ name }) => {
    const file = path.join(workDir, name);
    // latin1 keeps every byte as it is.
    const text = replaceApiKey(fs.readFileSync(path.join(contextDir, name), "latin1"));
    fs.writeFileSync(file, text, { encoding: "latin1", flag: "wx" });
    return file;
  });
  const named = prompt + formatContextBlock(files);
  if (fitsOneMessage(named)) {
    return named;
  }
  const listFile = path.join(workDir, "patches.txt");
  fs.writeFileSync(listFile, `${listFiles(files)}\n`, { flag: "wx" });
  return `${prompt}\n\nThe list of the files that hold the context is in ${listFile}. Read it and each file with \`read_file\`.`;
}

// The file tools of agy refuse a relative path. The agent file cannot name the folder, because all repos share it.
function nameWorkingFolder(cwd, prompt) {
  return `${prompt}\n\nThe working folder is ${path.resolve(resolveWorkspaceRoot(cwd))}. Give the file tools absolute paths.`;
}

/**
 * A task: read-only unless write is set. A review gate run gets the review profile and the gate's time limits.
 * @param {string} cwd
 * @param {{ prompt?: string, write?: boolean, gate?: boolean, contextDir?: string | null, [option: string]: any }} options
 */
export async function runPrintModeTask(cwd, { write, contextDir, ...options }) {
  const prompt = options.prompt?.trim() || options.defaultPrompt;
  return runPrintModeTurn(cwd, {
    ...options,
    ...(prompt && !options.gate ? { prompt: nameWorkingFolder(cwd, prompt) } : {}),
    profile: options.gate ? "review" : write ? "write" : "read",
    ...(contextDir ? { preparePrompt: async (workDir) => addContextFiles(options.prompt ?? "", contextDir, workDir) } : {})
  });
}

// A background task has no one to show an error to, so what can be refused at once is refused before the queue.
export async function assertTaskCanStart(cwd, prompt) {
  await ensureAgyAvailable(cwd);
  buildUserMessage(nameWorkingFolder(cwd, prompt));
  assertCredentialPaths(resolveSignInRoute().authMethod);
}

export function interruptPrintModeTurn() {
  return { attempted: false, interrupted: false, transport: null, detail: "print mode has no turn interrupt" };
}

// A conversation lives in the agy home of the mode that made it, so only a task of the same mode can go on.
export function findLatestTaskThread(cwd, options = {}) {
  const job = listJobs(cwd)
    .sort((left, right) => String(right.updatedAt ?? "").localeCompare(String(left.updatedAt ?? "")))
    .find(
      (entry) =>
        entry.jobClass === "task" &&
        !entry.stopGateRunId &&
        entry.threadId &&
        Boolean(entry.write) === Boolean(options.write) &&
        entry.status !== "queued" &&
        entry.status !== "running" &&
        !hasPendingStop(entry)
    );
  return job ? { id: job.threadId } : null;
}

// --- Checks ---------------------------------------------------------------------------------------

// A short agy command in an empty run folder, with the review profile's home. Gives the output of a
// command that ended with exit code 0, or the problem.
async function runAgyCheck(cwd, args, options) {
  const command = `agy ${args.join(" ")}`;
  // Before the launcher, so a bad plugin data folder is reported also when agy is missing. Outside the try, as
  // in runAgyTurn.
  assertCheckPlacement(cwd);
  const launcher = findLauncher();
  const runId = generateJobId("check");
  const workDir = resolveRunDir(runId);
  let run;
  let missing = false;
  ensureRunDir(cwd, runId);
  try {
    assertNoCustomizations(workDir);
    const home = writeRunProfile(cwd, "review");
    run = await runShortCommand(workDir, {
      command: launcher.command,
      args: [...launcher.args, ...args],
      env: buildAgyEnv({ home, workDir, adc: options.adc }),
      timeoutMs: options.timeoutMs,
      terminateImpl: options.terminateImpl
    });
    missing = isMissingProgram(run.error, workDir);
  } catch (error) {
    const note = removeRunFolder(workDir);
    throw note ? Object.assign(new Error(`${messageOf(error)} ${note}`), { refused: Boolean(error?.refused) }) : error;
  }
  const leftover = removeRunFolder(workDir);

  const output = [run.stderr, run.stdout].map(cleanAgyStderr).filter(Boolean).join("\n");
  const problem = (reason) => ({
    problem: replaceApiKey([`Could not run \`${command}\`: ${reason}.`, leftover].filter(Boolean).join(" ")),
    // Exit code 1 is the documented answer "not signed in". Any other end is no answer.
    answer: run.timedOut || run.exitCode !== 1 ? null : replaceApiKey([oneLine(output), leftover].filter(Boolean).join(" "))
  });
  if (missing) {
    throw Object.assign(new Error([INSTALL_MESSAGE, leftover].filter(Boolean).join(" ")), { missing: true });
  }
  if (run.timedOut) {
    // With orphans, the process itself has ended, and the message names its children.
    const survivor = run.stopError?.orphans ? "" : run.ended ? "`agy` has ended, but a program that it started can still run: " : `process ${run.pid}: `;
    const stop = run.stopError ? `, and it could not be stopped (${survivor}${oneLine(replaceCutApiKey(run.stopError.message))})` : "";
    return problem(`timed out after ${options.timeoutMs / 1000} s${stop}${output ? `: ${oneLine(output)}` : ""}`);
  }
  if (run.error) {
    return problem(run.error.message);
  }
  if (run.exitCode !== 0) {
    return problem(`${run.signal ? `signal ${run.signal}` : `exit ${run.exitCode}`}${output ? `: ${oneLine(output)}` : ""}`);
  }
  return { stdout: run.stdout, output: cleanAgyStderr(run.stdout) || output, note: leftover };
}

function isBelowMinimum(version) {
  const index = MIN_AGY_VERSION.findIndex((part, at) => version[at] !== part);
  return index !== -1 && version[index] < MIN_AGY_VERSION[index];
}

/**
 * `missing` is true only when there is no agy program, and `refused` only when a customization would run with
 * agy. `message` says what is wrong and the next step.
 * @returns {Promise<{ available: boolean, detail: string, version: string | null, missing: boolean, refused?: boolean, message: string | null }>}
 */
export async function getAgyAvailability(cwd, options = {}) {
  const unavailable = (text, fields = {}) => {
    const message = replaceApiKey(text);
    return {
      available: false,
      detail: message,
      version: null,
      missing: false,
      message,
      ...fields
    };
  };
  let check;
  try {
    check = await runAgyCheck(cwd, ["--version"], { ...options, timeoutMs: options.timeoutMs ?? VERSION_CHECK_TIMEOUT_MS });
  } catch (error) {
    // The placement and customization refusals too: setup reports them.
    return unavailable(oneLine(messageOf(error)), error.missing ? { detail: "not found", missing: true } : { refused: Boolean(error.refused) });
  }
  if (check.problem) {
    return unavailable(check.problem);
  }
  const withNote = (message) => [message, check.note].filter(Boolean).join(" ");
  // On the original text: a wrong key that looks like a version must not hide the version.
  const match = /(\d+)\.(\d+)\.(\d+)/.exec(check.stdout);
  if (!match) {
    return unavailable(withNote(`Could not read the \`agy\` version from its output: "${shorten(check.output, 200)}".`));
  }
  const version = replaceApiKey(match[0]);
  if (isBelowMinimum(match.slice(1, 4).map(Number))) {
    return unavailable(
      withNote(`\`agy\` ${version} is older than ${MIN_AGY_VERSION.join(".")}, the oldest version the plugin supports. Update it (\`agy update\`), check that \`agy --version\` in your own terminal shows ${MIN_AGY_VERSION.join(".")} or later, then run \`/antigravity:setup\` again.`),
      { version, detail: `${version} is not supported` }
    );
  }
  return {
    available: true,
    detail: [version, check.note].filter(Boolean).join(". "),
    version,
    missing: false,
    message: null
  };
}

export async function ensureAgyAvailable(cwd, options = {}) {
  const availability = await getAgyAvailability(cwd, { terminateImpl: options.terminateImpl });
  if (!availability.available) {
    throw new Error(availability.message);
  }
}

export function getSessionRuntimeStatus() {
  return {
    mode: "direct",
    label: "direct startup",
    detail: "Each review or task command starts its own agy process.",
    endpoint: null
  };
}

function buildAuthStatus(fields) {
  return {
    available: true,
    loggedIn: false,
    detail: "not signed in",
    source: "unknown",
    authMethod: null,
    verified: null,
    requiresGoogleAuth: null,
    provider: null,
    ...fields
  };
}

// The check follows the route that agy will use. Only names of variables reach the report.
export async function getAgyAuthStatus(cwd, options = {}) {
  // Setup passes the result it already has, so a stalled CLI costs one version limit, not two.
  const availability = options.availability ?? (await getAgyAvailability(cwd));
  if (!availability.available) {
    return buildAuthStatus({ available: false, detail: availability.detail, source: "availability" });
  }

  let fields = {};
  let checking = false;
  try {
    const route = resolveSignInRoute();
    fields = { ...route, requiresGoogleAuth: route.provider === "google" };
    assertCredentialPaths(route.authMethod);
    checking = true;
    const timeoutMs = options.timeoutMs ?? LOGIN_CHECK_TIMEOUT_MS;
    if (route.authMethod === "api-key") {
      if (!readApiKey()) {
        return buildAuthStatus({ ...fields, detail: "GEMINI_API_KEY is not set", source: "environment" });
      }
      // agy login --status does not check a key.
      const run = await runAgyTurn(cwd, { ...options, route, profile: "review", prompt: LOGIN_CHECK_PROMPT, timeoutMs });
      return buildAuthStatus({
        ...fields,
        ...(run.error?.didNotRun ? { requiresGoogleAuth: null } : {}),
        loggedIn: run.status === 0,
        detail: run.status === 0 ? "GEMINI_API_KEY works" : oneLine(run.error.message.replace(SETUP_HINT, "")),
        source: "login-check",
        verified: run.status === 0
      });
    }
    const check = await runAgyCheck(cwd, ["login", "--status"], {
      adc: route.authMethod === "adc",
      timeoutMs,
      terminateImpl: options.terminateImpl
    });
    if (!check.problem) {
      return buildAuthStatus({
        ...fields,
        loggedIn: true,
        detail: [oneLine(check.output) || "signed in", check.note].filter(Boolean).join(". "),
        source: "login-check",
        verified: true
      });
    }
    // A check that did not run to its end says nothing about the sign-in.
    return buildAuthStatus({
      ...fields,
      ...(check.answer === null
        ? { detail: check.problem, requiresGoogleAuth: null }
        : { detail: ["not signed in", check.answer].filter(Boolean).join(": ") }),
      source: "login-check"
    });
  } catch (error) {
    // A check that could not run says nothing about the sign-in, so setup gives no sign-in steps.
    const unknown = checking ? { requiresGoogleAuth: null } : {};
    return buildAuthStatus({ ...fields, ...unknown, detail: replaceApiKey(oneLine(messageOf(error))), source: "login-check" });
  }
}

// --- Review output --------------------------------------------------------------------------------

// agy gives no structured output in print mode, so the model may wrap its JSON in one code fence.
function stripCodeFence(text) {
  const match = /^\s*```[\w-]*[ \t]*\r?\n([\s\S]*?)\r?\n[ \t]*```\s*$/.exec(text);
  return match ? match[1] : text;
}

// The caller reads an answer only when this finds exactly one block, so a fence left open gives null,
// not the blocks before it.
function fencedBlocks(text) {
  const blocks = [];
  let open = null;
  for (const line of text.split(/\r?\n/)) {
    if (open === null) {
      if (/^[ \t]*```[\w-]*[ \t]*$/.test(line)) {
        open = [];
      }
    } else if (/^[ \t]*```[ \t]*$/.test(line)) {
      blocks.push(open.join("\n"));
      open = null;
    } else {
      open.push(line);
    }
  }
  return open === null ? blocks : null;
}

export function parseStructuredOutput(rawOutput, fallback = {}) {
  if (!rawOutput) {
    return {
      parsed: null,
      parseError: fallback.failureMessage ?? "Antigravity did not return a final structured message.",
      rawOutput: rawOutput ?? "",
      ...fallback
    };
  }

  try {
    return {
      parsed: JSON.parse(stripCodeFence(rawOutput)),
      parseError: null,
      rawOutput,
      ...fallback
    };
  } catch (error) {
    // Only an answer with exactly one fenced block is read; any other answer keeps the first error.
    const blocks = fencedBlocks(rawOutput);
    if (blocks?.length === 1) {
      try {
        return { parsed: JSON.parse(blocks[0]), parseError: null, rawOutput, ...fallback };
      } catch {
        // The block is not JSON either; the first error stays.
      }
    }
    return {
      parsed: null,
      parseError: error.message,
      rawOutput,
      ...fallback
    };
  }
}

export function readOutputSchema(schemaPath) {
  return readJsonFile(schemaPath);
}

function matchesSchemaType(value, type) {
  switch (type) {
    case "object":
      return value !== null && typeof value === "object" && !Array.isArray(value);
    case "array":
      return Array.isArray(value);
    case "string":
      return typeof value === "string";
    case "integer":
      return Number.isInteger(value);
    case "number":
      return typeof value === "number" && Number.isFinite(value);
    case "boolean":
      return typeof value === "boolean";
    default:
      return false;
  }
}

// Codex enforced the schema itself. agy cannot, so the review checks the keywords its schema uses.
export function validateReviewOutput(value, schema, at = "") {
  const where = at ? `\`${at}\`` : "The review output";
  if (schema.type && !matchesSchemaType(value, schema.type)) {
    return `${where} must be of type ${schema.type}.`;
  }
  if (schema.enum && !schema.enum.includes(value)) {
    return `${where} must be one of: ${schema.enum.join(", ")}.`;
  }
  if (typeof value === "string" && schema.minLength !== undefined && [...value].length < schema.minLength) {
    return `${where} must have at least ${schema.minLength} character(s).`;
  }
  if (typeof value === "number") {
    if (schema.minimum !== undefined && value < schema.minimum) {
      return `${where} must be at least ${schema.minimum}.`;
    }
    if (schema.maximum !== undefined && value > schema.maximum) {
      return `${where} must be at most ${schema.maximum}.`;
    }
  }
  if (Array.isArray(value) && schema.items) {
    for (const [index, item] of value.entries()) {
      const error = validateReviewOutput(item, schema.items, `${at}[${index}]`);
      if (error) {
        return error;
      }
    }
  }
  if (matchesSchemaType(value, "object")) {
    for (const key of schema.required ?? []) {
      if (!Object.hasOwn(value, key)) {
        return `${where} is missing \`${key}\`.`;
      }
    }
    for (const [key, item] of Object.entries(value)) {
      // An own-property check: a field named like an inherited name such as `constructor` is unknown too.
      const property = schema.properties && Object.hasOwn(schema.properties, key) ? schema.properties[key] : null;
      if (!property) {
        if (schema.additionalProperties === false) {
          return `${where} has the unknown field \`${key}\`.`;
        }
        continue;
      }
      const error = validateReviewOutput(item, property, at ? `${at}.${key}` : key);
      if (error) {
        return error;
      }
    }
  }
  return null;
}
