// Changed from upstream codex-plugin-cc (Apache-2.0), through copilot-plugin-cc: the fallback state
// root is in the home folder; updateState holds a lock file and writes through a rename; saveState is
// removed, so no writer saves an earlier snapshot; pruning keeps every active job, also removes a job's
// run folder and deletes nothing outside the plugin data folder; state records closed Claude sessions;
// on Windows, a file replace or read, or a lock release, that meets another process is retried; a
// companion that a hook starts counts from the hook's start for the closed-session check; a caller's
// deadline also limits the Windows retries of an update, but not the release of its lock; the
// companion's own data folder export wins over CLAUDE_PLUGIN_DATA; a lock file is linked into place
// with its owner already written; the state and jobs folders, the job files, the run folders and the
// agy homes are owner-only on macOS and Linux, also under CLAUDE_PLUGIN_DATA; a data folder path that
// is not fully qualified, a data folder that overlaps the workspace, and a link in place of a folder in
// the data folder are refused, and so is a job id with path parts; the name of the state folder comes
// from the real path of the workspace; that name is cut to a length that every system takes; a list of jobs
// from a state file that cannot be read is an error, not an empty list; a lock owner counts as dead when
// its pid now belongs to another process.
import { createHash, randomUUID } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { isKnownReuse, markSelf } from "./process.mjs";
import { resolveWorkspaceRoot } from "./workspace.mjs";

const STATE_VERSION = 1;
const PLUGIN_DATA_ENV = "CLAUDE_PLUGIN_DATA";
// The SessionStart hook exports the data folder under this name for Claude's Bash tool. Another
// plugin, such as the Codex plugin, exports CLAUDE_PLUGIN_DATA there too, and the last export wins.
export const COMPANION_PLUGIN_DATA_ENV = "ANTIGRAVITY_COMPANION_PLUGIN_DATA";
const FALLBACK_DIR_NAME = ".antigravity-companion";
const STATE_FILE_NAME = "state.json";
const JOBS_DIR_NAME = "jobs";
const RUNS_DIR_NAME = "runs";
const AGY_HOME_DIR_NAME = "agy-home";
const MAX_JOBS = 50;
const DEFAULT_LOCK_TIMEOUT_MS = 5000;
const LOCK_RETRY_MS = 25;
const WINDOWS_RETRY_MS = 2000;
const WINDOWS_RETRY_STEP_MS = 5;
const LOCK_RELEASE_RETRY_MS = 250;
// A folder name has at most 255 characters, and the hash follows the slug.
const MAX_SLUG_LENGTH = 200;
const CLOSED_SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;

function nowIso() {
  return new Date().toISOString();
}

function defaultState() {
  return {
    version: STATE_VERSION,
    config: {
      stopReviewGate: false
    },
    jobs: [],
    closedSessions: [],
    removedJobs: []
  };
}

// Each lookup starts git, and a locked update makes several. The root of a folder does not change
// while a companion runs.
const workspaceRoots = new Map();

function resolveWorkspaceRoots(cwd) {
  if (!workspaceRoots.has(cwd)) {
    const workspaceRoot = resolveWorkspaceRoot(cwd);
    let canonicalWorkspaceRoot = workspaceRoot;
    try {
      canonicalWorkspaceRoot = fs.realpathSync.native(workspaceRoot);
    } catch {
      canonicalWorkspaceRoot = workspaceRoot;
    }
    workspaceRoots.set(cwd, { workspaceRoot, canonicalWorkspaceRoot });
  }
  return workspaceRoots.get(cwd);
}

export function resolveStateDir(cwd) {
  const { canonicalWorkspaceRoot } = resolveWorkspaceRoots(cwd);
  const slugSource = path.basename(canonicalWorkspaceRoot) || "workspace";
  const slug = slugSource.replace(/[^a-zA-Z0-9._-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, MAX_SLUG_LENGTH) || "workspace";
  const hash = createHash("sha256").update(canonicalWorkspaceRoot).digest("hex").slice(0, 16);
  return path.join(resolvePluginDataDir(), "state", `${slug}-${hash}`);
}

// Not the shared temp folder: another local user could create it first and plant job records.
function fallbackDir() {
  return path.join(os.homedir(), FALLBACK_DIR_NAME);
}

// A hook gets CLAUDE_PLUGIN_DATA from Claude Code for this plugin, or none, which means the fallback.
// A companion export inherited from the shell that started Claude must not win over either, also in
// the companion that the hook starts.
export function useHookPluginData(env = process.env) {
  if (env[PLUGIN_DATA_ENV]) {
    env[COMPANION_PLUGIN_DATA_ENV] = env[PLUGIN_DATA_ENV];
  } else {
    delete env[COMPANION_PLUGIN_DATA_ENV];
  }
}

// On Windows "\\data" and "/data" are absolute, but they depend on the current drive.
export function isFullyQualified(dir) {
  return process.platform === "win32" ? /^(?:[a-z]:[\\/]|[\\/]{2}[^\\/]+[\\/][^\\/])/i.test(dir) : path.isAbsolute(dir);
}

export function resolvePluginDataDir(env = process.env) {
  for (const name of [COMPANION_PLUGIN_DATA_ENV, PLUGIN_DATA_ENV]) {
    if (!env[name]) {
      continue;
    }
    // Each process would resolve such a path against its own folder.
    if (!isFullyQualified(env[name])) {
      throw new Error(`${name} must be a full path, but it is "${env[name]}". Nothing was written. Set a full path and retry.`);
    }
    // The system can follow a link before a ".." after it, so every use gets the path that was checked.
    return path.resolve(env[name]);
  }
  return fallbackDir();
}

// The real path of a folder that may not exist yet, or null when a link on the way leads nowhere: a
// folder made through that link would land at its target.
export function resolveRealPath(target) {
  const missing = [];
  for (let current = path.resolve(target); ; current = path.dirname(current)) {
    try {
      return path.join(fs.realpathSync.native(current), ...missing);
    } catch {
      // Not there, or a link that leads nowhere.
    }
    try {
      fs.lstatSync(current);
    } catch (error) {
      if (!["ENOENT", "ENOTDIR"].includes(error?.code) || path.dirname(current) === current) {
        return null;
      }
      missing.unshift(path.basename(current));
      continue;
    }
    try {
      // Another process can make the folder between the two calls above. A link that leads nowhere fails again.
      return path.join(fs.realpathSync.native(current), ...missing);
    } catch {
      return null;
    }
  }
}

function isSameOrInside(parent, child) {
  const relative = path.relative(parent, child);
  return relative.split(path.sep)[0] !== ".." && !path.isAbsolute(relative);
}

function listLevels(from, to) {
  const levels = [];
  let level = from;
  for (const part of path.relative(from, to).split(path.sep).filter(Boolean)) {
    level = path.join(level, part);
    levels.push(level);
  }
  return levels;
}

// A read-only run must write nothing in the workspace, so every folder the plugin writes into passes
// this check first. dir is the folder that is about to be used, in the plugin data folder.
export function assertPluginDataPlacement(cwd, dir = resolvePluginDataDir()) {
  const dataDir = path.resolve(resolvePluginDataDir());
  const realDataDir = resolveRealPath(dataDir);
  const { workspaceRoot } = resolveWorkspaceRoots(cwd);
  const realWorkspaceRoot = resolveRealPath(workspaceRoot);
  if (!realDataDir) {
    throw new Error(`The plugin data folder ${dataDir} cannot be resolved to a real folder. Nothing was written.`);
  }
  if (!realWorkspaceRoot) {
    throw new Error(`The workspace ${workspaceRoot} cannot be resolved to a real folder. Nothing was written.`);
  }
  if (isSameOrInside(realDataDir, realWorkspaceRoot) || isSameOrInside(realWorkspaceRoot, realDataDir)) {
    throw new Error(
      `The plugin data folder ${realDataDir} and the workspace ${realWorkspaceRoot} overlap. Nothing was written. Start Claude Code in a project folder, or set a plugin data folder outside the workspace.`
    );
  }
  const target = path.resolve(dir);
  if (!isSameOrInside(dataDir, target)) {
    throw new Error(`${target} is not in the plugin data folder ${dataDir}. Nothing was written.`);
  }
  for (const level of listLevels(dataDir, target)) {
    const real = resolveRealPath(level);
    // Also a link that stays inside is refused: pruning through runs/ could then delete the state folder.
    if (!real || path.relative(path.join(realDataDir, path.relative(dataDir, level)), real) !== "") {
      throw new Error(`${level} is a link to another folder, or cannot be resolved. Nothing was written. Remove it and retry.`);
    }
  }
}

export function resolveStateFile(cwd) {
  return path.join(resolveStateDir(cwd), STATE_FILE_NAME);
}

export function resolveJobsDir(cwd) {
  return path.join(resolveStateDir(cwd), JOBS_DIR_NAME);
}

export function ensurePluginDataDir(env = process.env) {
  const dataDir = resolvePluginDataDir(env);
  // The SessionStart hook can export the fallback folder too, so the check is on the folder itself.
  if (path.resolve(dataDir) === path.resolve(fallbackDir()) && process.platform !== "win32") {
    // Others must not read the logs, or change the pids that cancel signals. A folder that already
    // exists keeps its old mode unless it is changed here. A Windows profile folder is private already.
    fs.mkdirSync(dataDir, { recursive: true, mode: 0o700 });
    fs.chmodSync(dataDir, 0o700);
  }
  fs.mkdirSync(dataDir, { recursive: true });
  return dataDir;
}

// Best effort: a link's target is not the plugin's to change, and a folder or file it cannot close
// must not stop status or cancel. Returns false when the path could not be checked or is a link.
export function makeOwnerOnly(file, mode) {
  if (process.platform === "win32") {
    return true;
  }
  let stat;
  try {
    stat = fs.lstatSync(file);
  } catch {
    return false;
  }
  if (stat.isSymbolicLink()) {
    return false;
  }
  if ((stat.mode & 0o777) !== mode) {
    try {
      fs.chmodSync(file, mode);
    } catch {
      // The folder or file stays as it is; it is open whatever the plugin does.
    }
  }
  return true;
}

// The job files hold the prompts and agy's answers. Folders from an older version are tightened
// too; jobs only when its workspace folder is a real one.
export function ensureStateDir(cwd) {
  const jobsDir = resolveJobsDir(cwd);
  assertPluginDataPlacement(cwd, jobsDir);
  ensurePluginDataDir();
  fs.mkdirSync(jobsDir, { recursive: true, mode: 0o700 });
  if (makeOwnerOnly(path.dirname(jobsDir), 0o700)) {
    makeOwnerOnly(jobsDir, 0o700);
  }
}

// Makes dir and each level above it, up to the plugin data folder, owner-only, also when they exist.
export function ensureOwnerOnlyDir(cwd, dir) {
  assertPluginDataPlacement(cwd, dir);
  ensurePluginDataDir();
  for (const level of listLevels(path.resolve(resolvePluginDataDir()), path.resolve(dir))) {
    fs.mkdirSync(level, { recursive: true, mode: 0o700 });
    if (process.platform !== "win32") {
      // Not makeOwnerOnly, which ignores a failure: review context must not go into an open folder.
      fs.chmodSync(level, 0o700);
    }
  }
  return dir;
}

// A stored id can be damaged, and it becomes part of a path that is deleted. Upper case could name
// another job's files on a disk that ignores case.
function isDeletableId(id) {
  return typeof id === "string" && /^[a-z0-9_-]+$/.test(id);
}

// No dot: Windows drops one at the end, and two dots leave the folder.
function assertFolderName(name) {
  if (typeof name !== "string" || !/^[A-Za-z0-9_-]+$/.test(name)) {
    throw new Error(`"${name}" cannot be used as a folder name.`);
  }
  return name;
}

export function resolveRunsDir() {
  return path.join(resolvePluginDataDir(), RUNS_DIR_NAME);
}

export function resolveRunDir(jobId) {
  return path.join(resolveRunsDir(), assertFolderName(jobId));
}

export function ensureRunDir(cwd, jobId) {
  return ensureOwnerOnlyDir(cwd, resolveRunDir(jobId));
}

export function resolveAgyHomeDir(profile) {
  return path.join(resolvePluginDataDir(), AGY_HOME_DIR_NAME, assertFolderName(profile));
}

export function ensureAgyHomeDir(cwd, profile) {
  return ensureOwnerOnlyDir(cwd, resolveAgyHomeDir(profile));
}

export function loadState(cwd, options = {}) {
  const stateFile = resolveStateFile(cwd);
  try {
    const parsed = JSON.parse(readTextFile(stateFile, `${stateFile}.lock`, options.deadline));
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      throw new Error("not a JSON object");
    }
    return {
      ...defaultState(),
      ...parsed,
      config: {
        ...defaultState().config,
        ...(parsed.config ?? {})
      },
      jobs: Array.isArray(parsed.jobs) ? parsed.jobs : [],
      closedSessions: Array.isArray(parsed.closedSessions) ? parsed.closedSessions : [],
      removedJobs: Array.isArray(parsed.removedJobs) ? parsed.removedJobs : []
    };
  } catch (error) {
    if (error?.code === "ENOENT") {
      return defaultState();
    }
    // An update must not save the empty default over job records that cancel still needs.
    if (options.strict) {
      throw new Error(
        `Cannot read the job state ${stateFile} (${error.message}). It was not changed. Fix or delete it and retry.`
      );
    }
    return defaultState();
  }
}

// A finished job names a pid only when a stop did not finish, a cancel's or its own: its processes
// may still run, and a cancel needs the pids.
export function hasPendingStop(job) {
  return (job.status === "cancelled" || job.status === "failed") && Boolean(job.pid || job.agyPid);
}

export function isActiveJob(job) {
  return job.status === "queued" || job.status === "running" || hasPendingStop(job);
}

// The cap counts finished jobs only: pruning a running job would lose the pids that cancel needs.
function pruneJobs(jobs) {
  let finishedJobs = 0;
  return [...jobs]
    .sort((left, right) => String(right.updatedAt ?? "").localeCompare(String(left.updatedAt ?? "")))
    .filter((job) => isActiveJob(job) || ++finishedJobs <= MAX_JOBS);
}

function pruneClosedSessions(closedSessions) {
  const cutoff = Date.now() - CLOSED_SESSION_TTL_MS;
  return closedSessions.filter((entry) => Date.parse(entry?.closedAt ?? "") >= cutoff);
}

function removeFileIfExists(filePath) {
  if (filePath && fs.existsSync(filePath)) {
    fs.unlinkSync(filePath);
  }
}

function listJobItems(cwd, jobId) {
  return {
    jobFile: resolveJobFile(cwd, jobId),
    logFile: path.join(resolveJobsDir(cwd), `${jobId}.log`),
    runDir: resolveRunDir(jobId)
  };
}

// An item that cannot be checked, for example because Windows holds it, counts as still there.
function hasJobItems(cwd, jobId) {
  return Object.values(listJobItems(cwd, jobId)).some((item) => {
    try {
      return Boolean(fs.lstatSync(item, { throwIfNoEntry: false }));
    } catch {
      return true;
    }
  });
}

// A link in place of the run folder goes, and its target stays.
function removeRunDir(runDir, options = {}) {
  if (fs.lstatSync(runDir, { throwIfNoEntry: false })?.isSymbolicLink()) {
    fs.unlinkSync(runDir);
  } else {
    fs.rmSync(runDir, { recursive: true, force: true, ...options });
  }
}

// Only for a job whose processes have ended. Windows can hold their folder for a moment after that.
export function removeJobRunDir(cwd, jobId) {
  assertPluginDataPlacement(cwd, resolveRunsDir());
  removeRunDir(resolveRunDir(jobId), { maxRetries: 10, retryDelay: 20 });
}

function sleepSync(ms) {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}

function isPidAlive(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return error?.code !== "ESRCH";
  }
}

function makeOwner(deadline) {
  return { pid: process.pid, token: randomUUID(), mark: markSelf(deadline - Date.now()) };
}

// One lock wait gets one check, because each lookup on macOS starts ps: there, an owner is looked up
// once.
function makeOwnerCheck(options, deadline) {
  const isPidAliveImpl = options.isPidAliveImpl ?? isPidAlive;
  const isReused = (owner) => isKnownReuse(owner.pid, owner.mark, deadline - Date.now());
  const lookedUp = new Map();
  return (owner) => {
    if (!isPidAliveImpl(owner.pid)) {
      return false;
    }
    if (process.platform !== "darwin") {
      return !isReused(owner);
    }
    if (!lookedUp.has(owner.token)) {
      lookedUp.set(owner.token, isReused(owner));
    }
    return !lookedUp.get(owner.token);
  };
}

function readLockOwner(lockFile) {
  try {
    const owner = JSON.parse(fs.readFileSync(lockFile, "utf8"));
    // A pid of 0 or below names a process group, not an owner, so such a lock counts as unreadable.
    const valid = Number.isInteger(owner?.pid) && owner.pid > 0 && typeof owner.token === "string" && owner.token;
    return valid ? owner : null;
  } catch {
    return null;
  }
}

// A lock with no readable owner is never reclaimed, so a lock name appears only as a link to an owner
// file that is already written. An owner file left by a killed process has a unique name and blocks
// nothing.
function writeOwnerFile(lockFile, owner) {
  const ownerFile = `${lockFile}.${process.pid}.${randomUUID()}.tmp`;
  const fd = fs.openSync(ownerFile, "wx");
  try {
    try {
      fs.writeFileSync(fd, JSON.stringify(owner), "utf8");
    } finally {
      fs.closeSync(fd);
    }
  } catch (error) {
    removeOwnerFile(ownerFile);
    throw error;
  }
  return ownerFile;
}

function removeOwnerFile(ownerFile) {
  try {
    fs.rmSync(ownerFile, { force: true });
  } catch {
    // A leftover owner file blocks nothing; the lock result must not be lost over it.
  }
}

function tryLinkLock(ownerFile, lockFile) {
  try {
    fs.linkSync(ownerFile, lockFile);
    return true;
  } catch (error) {
    // Windows reports EPERM while another process is still deleting the old lock file.
    if (error?.code === "EEXIST" || (error?.code === "EPERM" && process.platform === "win32")) {
      return false;
    }
    throw error;
  }
}

// The locks that this process could not free, with their tokens. They name a live process, so no process
// reclaims them; the next update of this one tries again.
const unreleasedLocks = new Map();

// The release has its own time, also when the caller's deadline has passed.
function releaseLock(lockFile, token, retryMs = LOCK_RELEASE_RETRY_MS) {
  try {
    retryOnWindows(
      () => {
        if (fs.readFileSync(lockFile, "utf8").includes(token)) {
          fs.rmSync(lockFile, { force: true });
        }
      },
      isBusyFileError,
      Date.now() + retryMs
    );
    unreleasedLocks.delete(lockFile);
  } catch (error) {
    // The update's own result or error must not be lost.
    if (error?.code === "ENOENT") {
      unreleasedLocks.delete(lockFile);
    } else {
      unreleasedLocks.set(lockFile, token);
    }
  }
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

// The reclaim locks form a chain. A level whose owner has died is never removed: it points to the next
// level, named by that owner's token, so every reclaimer, also one that read the chain a while ago,
// contends on the same first free level. The token becomes part of a file name, so only a UUID is used.
function nextReclaimLevel(lockFile, owner, seen, isAlive) {
  const token = owner?.token.toLowerCase();
  if (!owner || !UUID.test(token) || seen.has(token) || isAlive(owner)) {
    return null;
  }
  seen.add(token);
  return `${lockFile}.reclaim.${token}`;
}

// Age alone never frees a lock: a long update by a live process must keep it.
function reclaimDeadLock(lockFile, isAlive, deadline) {
  const holder = readLockOwner(lockFile);
  if (!holder || isAlive(holder)) {
    return;
  }

  const reclaimer = makeOwner(deadline);
  const ownerFile = writeOwnerFile(`${lockFile}.reclaim`, reclaimer);
  const passed = [];
  const seen = new Set();
  let reclaimFile = `${lockFile}.reclaim`;
  try {
    while (!tryLinkLock(ownerFile, reclaimFile)) {
      const other = readLockOwner(reclaimFile);
      const next = nextReclaimLevel(lockFile, other, seen, isAlive);
      if (!next) {
        return;
      }
      passed.push([reclaimFile, other.token]);
      reclaimFile = next;
    }
  } finally {
    removeOwnerFile(ownerFile);
  }

  try {
    // A passed level read while its live owner still held it may have been released and taken since.
    if (passed.some(([file, token]) => readLockOwner(file)?.token !== token)) {
      return;
    }
    // Another reclaimer may have freed the dead lock and a live process taken it since the check above.
    const current = readLockOwner(lockFile);
    if (current && !isAlive(current)) {
      fs.rmSync(lockFile, { force: true });
    }
  } catch (error) {
    // The caller's wait loop tries a busy lock file again, within its own time limit.
    if (process.platform !== "win32" || !isBusyFileError(error)) {
      throw error;
    }
  } finally {
    releaseLock(reclaimFile, reclaimer.token);
  }
}

function describeLockBlocker(lockFile, isAlive) {
  const holder = readLockOwner(lockFile);
  if (!holder) {
    return "The lock has no readable owner; if no Antigravity companion is running, delete it and retry.";
  }
  if (isAlive(holder)) {
    return `Process ${holder.pid} holds the lock; retry when it finishes.`;
  }
  const seen = new Set();
  let reclaimFile = `${lockFile}.reclaim`;
  for (;;) {
    const level = readReclaimLevel(reclaimFile);
    if (level.gone) {
      return `Process ${holder.pid} has ended; retry.`;
    }
    if (level.owner && isAlive(level.owner)) {
      return `Process ${level.owner.pid} is freeing the lock of ended process ${holder.pid}; retry when it finishes.`;
    }
    const next = nextReclaimLevel(lockFile, level.owner, seen, () => false);
    if (!next) {
      // A damaged reclaim file, or one that an older version left without its owner, names no process
      // to check, so no one can free it.
      return `Process ${holder.pid} has ended, but ${reclaimFile} blocks freeing its lock; if no Antigravity companion is running, delete ${reclaimFile} and retry.`;
    }
    reclaimFile = next;
  }
}

// A live reclaimer hands a level over by a release and a new link, so a read can fall in the moment the
// level is gone. Each try checks that the level exists, then reads it, so only a level that stays
// unreadable counts as damaged.
function readReclaimLevel(reclaimFile) {
  for (let tries = 0; tries < 3; tries += 1) {
    if (!fs.existsSync(reclaimFile)) {
      return { gone: true };
    }
    const owner = readLockOwner(reclaimFile);
    if (owner) {
      return { owner };
    }
  }
  return {};
}

function acquireStateLock(cwd, options) {
  const lockFile = `${resolveStateFile(cwd)}.lock`;
  const timeoutMs = options.lockTimeoutMs ?? DEFAULT_LOCK_TIMEOUT_MS;
  const deadline = Date.now() + timeoutMs;
  const owner = makeOwner(deadline);
  const isAlive = makeOwnerCheck(options, deadline);
  ensureStateDir(cwd);
  const ownerFile = writeOwnerFile(lockFile, owner);
  try {
    for (;;) {
      for (const [file, token] of [...unreleasedLocks]) {
        // One try: this loop is the retry, and it has the caller's time limit.
        releaseLock(file, token, 0);
      }
      if (tryLinkLock(ownerFile, lockFile)) {
        return { lockFile, token: owner.token };
      }
      reclaimDeadLock(lockFile, isAlive, deadline);
      if (Date.now() >= deadline) {
        throw new Error(
          `Timed out after ${timeoutMs} ms waiting for the state lock ${lockFile}. The state was not changed. ` +
            describeLockBlocker(lockFile, isAlive)
        );
      }
      sleepSync(LOCK_RETRY_MS);
    }
  } finally {
    removeOwnerFile(ownerFile);
  }
}

// On Windows a rename cannot replace a file that another process has open, and a reader can miss the
// file for the moment it is replaced. Each lasts about as long as one read or one rename. A caller with
// its own time limit, such as a hook, passes an earlier deadline.
function retryOnWindows(action, isTransient, callerDeadline = Infinity) {
  const deadline = Math.min(Date.now() + WINDOWS_RETRY_MS, callerDeadline);
  for (;;) {
    try {
      return action();
    } catch (error) {
      if (process.platform !== "win32" || !isTransient(error) || Date.now() >= deadline) {
        throw error;
      }
      sleepSync(WINDOWS_RETRY_STEP_MS);
    }
  }
}

function isBusyFileError(error) {
  return ["EPERM", "EACCES", "EBUSY"].includes(error?.code);
}

// State and job files are replaced only under the state lock, so a missing file is only worth a retry
// while another process holds that lock. A lock with no readable owner may be one that an older version
// was still writing.
function isLockHeldByOther(lockFile) {
  return fs.existsSync(lockFile) && readLockOwner(lockFile)?.pid !== process.pid;
}

// The writer may also have finished, and released the lock, by the time the reader checks.
function readTextFile(filePath, lockFile, deadline) {
  return retryOnWindows(
    () => fs.readFileSync(filePath, "utf8"),
    (error) =>
      isBusyFileError(error) || (error?.code === "ENOENT" && (isLockHeldByOther(lockFile) || fs.existsSync(filePath))),
    deadline
  );
}

// A reader must never see half a file, and a failed write must keep the old one.
export function writeFileAtomic(filePath, text, deadline) {
  const tempFile = `${filePath}.${process.pid}.${randomUUID()}.tmp`;
  try {
    fs.writeFileSync(tempFile, text, { encoding: "utf8", mode: 0o600 });
    retryOnWindows(() => fs.renameSync(tempFile, filePath), isBusyFileError, deadline);
  } catch (error) {
    fs.rmSync(tempFile, { force: true });
    throw error;
  }
}

function writeJsonAtomic(filePath, value, deadline) {
  writeFileAtomic(filePath, `${JSON.stringify(value, null, 2)}\n`, deadline);
}

function writeStateFile(cwd, state, deadline) {
  writeJsonAtomic(resolveStateFile(cwd), state, deadline);
}

// options.deadline, an absolute time in ms, also limits the Windows retries of the read and the save.
export function updateState(cwd, mutate, options = {}) {
  // Pruning deletes run folders, so a runs folder that leads elsewhere stops the update before the lock.
  assertPluginDataPlacement(cwd, resolveRunsDir());
  const lock = acquireStateLock(cwd, options);
  try {
    const state = loadState(cwd, { strict: true, deadline: options.deadline });
    const previousIds = [...state.removedJobs, ...state.jobs.map((job) => job.id)];
    mutate(state);

    const nextJobs = pruneJobs(state.jobs ?? []);
    // Saved before the files are deleted, so a later update can try again what is left. Only a job that was
    // in the state gets here, never one that is being created.
    const retainedIds = new Set(nextJobs.map((job) => job.id));
    const removedIds = new Set([...previousIds, ...(state.jobs ?? []).map((job) => job.id)]);
    const removedJobs = [...removedIds].filter(
      (id) => !retainedIds.has(id) && isDeletableId(id) && hasJobItems(cwd, id)
    );
    const nextState = {
      version: STATE_VERSION,
      config: {
        ...defaultState().config,
        ...(state.config ?? {})
      },
      jobs: nextJobs,
      closedSessions: pruneClosedSessions(state.closedSessions ?? []),
      removedJobs
    };

    writeStateFile(cwd, nextState, options.deadline);

    // Only after the save: a failed save must keep the files that the old state still names.
    for (const jobId of removedJobs) {
      const { jobFile, logFile, runDir } = listJobItems(cwd, jobId);
      // The update is saved; a file that cannot be removed now must not keep the job's other files from going.
      for (const remove of [
        () => removeFileIfExists(jobFile),
        () => removeFileIfExists(logFile),
        () => removeRunDir(runDir)
      ]) {
        try {
          remove();
        } catch {
          // A later update tries again.
        }
      }
    }
    return nextState;
  } finally {
    releaseLock(lock.lockFile, lock.token);
  }
}

export const LAUNCHED_AT_ENV = "ANTIGRAVITY_COMPANION_LAUNCHED_AT";

// A companion that a hook starts counts from the hook's own start: a session that ends while the hook
// still prepares must refuse that companion too.
export function processStartedAtMs() {
  const ownStart = Date.now() - process.uptime() * 1000;
  const launchedAt = Number(process.env[LAUNCHED_AT_ENV]);
  return launchedAt > 0 ? Math.min(ownStart, launchedAt) : ownStart;
}

// A resumed Claude session keeps its id, so only companions from before the close are refused.
export function assertSessionOpen(state, sessionId, startedAtMs = processStartedAtMs()) {
  if (!sessionId) {
    return;
  }
  const closedSinceStart = (state.closedSessions ?? []).some(
    (entry) => entry?.id === sessionId && Date.parse(entry.closedAt) > startedAtMs
  );
  if (closedSinceStart) {
    throw new Error(`Claude session ${sessionId} has ended. Start a new Antigravity job from the current session.`);
  }
}

export function generateJobId(prefix = "job") {
  const random = Math.random().toString(36).slice(2, 8);
  return `${prefix}-${Date.now().toString(36)}-${random}`;
}

export function upsertJob(cwd, jobPatch, options = {}) {
  return updateState(
    cwd,
    (state) => {
      const timestamp = nowIso();
      const existingIndex = state.jobs.findIndex((job) => job.id === jobPatch.id);
      if (existingIndex === -1) {
        assertSessionOpen(state, jobPatch.sessionId);
        state.jobs.unshift({
          createdAt: timestamp,
          updatedAt: timestamp,
          ...jobPatch
        });
        return;
      }
      state.jobs[existingIndex] = {
        ...state.jobs[existingIndex],
        ...jobPatch,
        updatedAt: timestamp
      };
    },
    options
  );
}

// A damaged state file must not look like "no jobs".
export function listJobs(cwd) {
  return loadState(cwd, { strict: true }).jobs;
}

export function setConfig(cwd, key, value) {
  return updateState(cwd, (state) => {
    state.config = {
      ...state.config,
      [key]: value
    };
  });
}

export function getConfig(cwd) {
  return loadState(cwd).config;
}

export function writeJobFile(cwd, jobId, payload, options = {}) {
  ensureStateDir(cwd);
  const jobFile = resolveJobFile(cwd, jobId);
  writeJsonAtomic(jobFile, payload, options.deadline);
  return jobFile;
}

export function readJobFile(jobFile, options = {}) {
  const lockFile = path.join(path.dirname(path.dirname(jobFile)), `${STATE_FILE_NAME}.lock`);
  return JSON.parse(readTextFile(jobFile, lockFile, options.deadline));
}

export function resolveJobLogFile(cwd, jobId) {
  assertFolderName(jobId);
  ensureStateDir(cwd);
  return path.join(resolveJobsDir(cwd), `${jobId}.log`);
}

export function resolveJobFile(cwd, jobId) {
  assertFolderName(jobId);
  ensureStateDir(cwd);
  return path.join(resolveJobsDir(cwd), `${jobId}.json`);
}
