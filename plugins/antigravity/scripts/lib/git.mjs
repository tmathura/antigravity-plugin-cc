// Changed from upstream codex-plugin-cc (Apache-2.0), through copilot-plugin-cc: every git call writes
// no index and starts no fsmonitor hook or textconv program; non-ASCII file names are not quoted;
// untracked symlinks, and untracked files whose real path is outside the repository or in a .git folder
// (behind a folder link or a junction), are not read; the untracked files that Git for Windows lists
// behind a junction become the junction itself, and their Git Status lines are dropped; the diff is
// inline up to the byte limit whatever the file count; the review sections remove only trailing new
// lines, so Git Status keeps the leading space of its first line; the default branch from origin/HEAD is
// origin/<name> when there is no local branch of that name; git output has no 1 MiB limit; above the
// inline limit the guidance points agy at one patch file per changed or untracked file, which
// writeReviewPatches streams to disk, and no untracked file body stays inline; the value of
// GEMINI_API_KEY is replaced in every text and patch file, and git then runs without --binary;
// git sends neither its output nor its trace to a file that the user's settings name; a review from a
// subfolder sees the untracked files of the whole repository; a nested repository alone is no change;
// a review target that the user names needs no look at the working tree;
// the default branch that the plugin detects wins over a tag of the same name;
// adds listGitDirs, which names the git folders that a run must not touch.
import fs from "node:fs";
import path from "node:path";
import process from "node:process";

import { API_KEY_MARK, holdsApiKey, isProbablyText, readApiKey, replaceApiKey } from "./fs.mjs";
import { formatCommandFailure, runCommand, runCommandChecked, runCommandStreaming } from "./process.mjs";

const MAX_UNTRACKED_BYTES = 24 * 1024;
const MAX_UNTRACKED_PATCH_BYTES = 16 * 1024 * 1024;
const COPY_CHUNK_BYTES = 64 * 1024;
const TEXT_SAMPLE_BYTES = 4096;
const PATCH_LIST_FILE = "patches.txt";
// Codex runs git itself above upstream's 2 files. The agy review can only read files, so any number of
// files stays inline up to the byte limit.
const DEFAULT_INLINE_DIFF_MAX_FILES = Infinity;
// agy drops the end of a long message, so a prompt has at most 128 KiB.
const DEFAULT_INLINE_DIFF_MAX_BYTES = 128 * 1024;
// Reviews run these calls before agy starts, so no agy control covers what git itself starts.
// git diff refreshes .git/index even with --no-optional-locks unless diff.autoRefreshIndex is off.
const SAFE_GIT_OPTIONS = ["--no-optional-locks", "-c", "core.fsmonitor=false", "-c", "diff.autoRefreshIndex=false"];
// Git then prints a non-ASCII name as it is, so the status, the file lists and the patches agree.
// Git still quotes a name with a tab, a newline, a quote or a backslash.
const PATH_OPTIONS = ["-c", "core.quotePath=false"];
// Git colours a piped output too when the user forces it, and a coloured "diff --git" line starts no patch.
const COLOR_OPTIONS = ["-c", "color.ui=false", "-c", "color.diff=false"];

// Git encodes a binary patch, so a key in one could not be seen and replaced.
function diffArgs(...args) {
  return ["diff", ...(readApiKey() ? [] : ["--binary"]), "--no-ext-diff", "--submodule=diff", ...args];
}

function safeGitArgs(args) {
  if (args[0] === "diff") {
    return [...SAFE_GIT_OPTIONS, ...PATH_OPTIONS, ...COLOR_OPTIONS, "diff", "--no-textconv", ...args.slice(1)];
  }
  return [...SAFE_GIT_OPTIONS, ...PATH_OPTIONS, ...COLOR_OPTIONS, ...args];
}

// Git for Windows can send its output to a file, and a trace can go to a file on every system. The
// output would then be missing here, and the file would hold text that nothing has cleaned.
function gitEnv() {
  const kept = Object.entries(process.env).filter(([name]) => !/^GIT_(REDIRECT_|TRACE)/i.test(name));
  // The user's git config can name trace files too, and only these variables turn those off.
  return { ...Object.fromEntries(kept), GIT_TRACE2: "0", GIT_TRACE2_PERF: "0", GIT_TRACE2_EVENT: "0" };
}

// Git is directly executable on Windows. Repository-derived arguments must never pass through a shell.
// Node stops a command at 1 MiB of output by default, and the file list of a large change can pass that.
function git(cwd, args, options = {}) {
  return runCommand("git", safeGitArgs(args), { cwd, env: gitEnv(), maxBuffer: Infinity, ...options, shell: false });
}

function withoutApiKey(error) {
  error.message = replaceApiKey(error.message);
  return error;
}

function gitChecked(cwd, args, options = {}) {
  try {
    return runCommandChecked("git", safeGitArgs(args), { cwd, env: gitEnv(), maxBuffer: Infinity, ...options, shell: false });
  } catch (error) {
    throw withoutApiKey(error);
  }
}

function listUniqueFiles(...groups) {
  return [...new Set(groups.flat().filter(Boolean))].sort();
}

function normalizeMaxInlineFiles(value) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < 0) {
    return DEFAULT_INLINE_DIFF_MAX_FILES;
  }
  return Math.floor(parsed);
}

function normalizeMaxInlineDiffBytes(value) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < 0) {
    return DEFAULT_INLINE_DIFF_MAX_BYTES;
  }
  return Math.floor(parsed);
}

function measureGitOutputBytes(cwd, args, maxBytes) {
  const result = git(cwd, args, { maxBuffer: maxBytes + 1 });
  if (result.error && /** @type {NodeJS.ErrnoException} */ (result.error).code === "ENOBUFS") {
    return maxBytes + 1;
  }
  if (result.error) {
    throw withoutApiKey(result.error);
  }
  if (result.status !== 0) {
    throw new Error(replaceApiKey(formatCommandFailure(result)));
  }
  return Buffer.byteLength(result.stdout, "utf8");
}

function measureCombinedGitOutputBytes(cwd, argSets, maxBytes) {
  let totalBytes = 0;
  for (const args of argSets) {
    const remainingBytes = maxBytes - totalBytes;
    if (remainingBytes < 0) {
      return maxBytes + 1;
    }
    totalBytes += measureGitOutputBytes(cwd, args, remainingBytes);
    if (totalBytes > maxBytes) {
      return totalBytes;
    }
  }
  return totalBytes;
}

function buildBranchComparison(cwd, base) {
  const mergeBase = gitChecked(cwd, ["merge-base", "HEAD", base]).stdout.trim();
  return {
    mergeBase,
    commitRange: `${mergeBase}..HEAD`
  };
}

// Not trim(): a folder name can end with a space (or, except on Windows, a carriage return), and the check that keeps the plugin data folder out
// of the workspace needs the real path.
function readRootPath(stdout) {
  return stdout.replace(process.platform === "win32" ? /\r?\n$/ : /\n$/, "");
}

export function ensureGitRepository(cwd) {
  const result = git(cwd, ["rev-parse", "--show-toplevel"]);
  const errorCode = result.error && "code" in result.error ? result.error.code : null;
  if (errorCode === "ENOENT") {
    throw new Error("git is not installed. Install Git and retry.");
  }
  if (result.status !== 0) {
    throw new Error("This command must run inside a Git repository.");
  }
  return readRootPath(result.stdout);
}

// The git folder and the common folder, which differ in a worktree. Each has its own call, because a
// folder name can hold a line break. The message is checked in English.
export function listGitDirs(cwd, env = gitEnv()) {
  const dirs = ["--git-dir", "--git-common-dir"].map((flag) => {
    const result = git(cwd, ["rev-parse", flag], { env: { ...env, LC_ALL: "C" } });
    // A missing working folder gives ENOENT too.
    if (result.error && "code" in result.error && result.error.code === "ENOENT" && fs.existsSync(cwd)) {
      throw new Error("git is not installed. Install Git and retry.");
    }
    if (result.error || result.status !== 0) {
      throw Object.assign(new Error(replaceApiKey(result.error?.message ?? formatCommandFailure(result))), {
        notRepository: !result.error && /not a git repository/i.test(result.stderr)
      });
    }
    const dir = readRootPath(result.stdout);
    try {
      // Not path.resolve: it drops `link/..`, and git follows the link first.
      return fs.realpathSync.native(path.isAbsolute(dir) ? dir : `${cwd}/${dir}`);
    } catch {
      return path.resolve(cwd, dir);
    }
  });
  return [...new Set(dirs)];
}

// These variables name another git folder than the one on the disk.
export const GIT_LOCATION = /^GIT_(DIR|COMMON_DIR|WORK_TREE)$/i;

// The environment without them, or null when none is set.
export function gitEnvWithoutLocation() {
  const env = gitEnv();
  const names = Object.keys(env).filter((name) => GIT_LOCATION.test(name));
  for (const name of names) {
    delete env[name];
  }
  return names.length > 0 ? env : null;
}

export function getRepoRoot(cwd) {
  return readRootPath(gitChecked(cwd, ["rev-parse", "--show-toplevel"]).stdout);
}

// Gives the full ref, because for a short name git takes a tag before a branch.
function detectDefaultRef(cwd) {
  const symbolic = git(cwd, ["symbolic-ref", "refs/remotes/origin/HEAD"]);
  if (symbolic.status === 0) {
    const remoteHead = symbolic.stdout.trim();
    if (remoteHead.startsWith("refs/remotes/origin/")) {
      const name = remoteHead.replace("refs/remotes/origin/", "");
      const local = git(cwd, ["show-ref", "--verify", "--quiet", `refs/heads/${name}`]);
      return local.status === 0 ? `refs/heads/${name}` : remoteHead;
    }
  }

  const candidates = ["main", "master", "trunk"];
  for (const candidate of candidates) {
    const local = git(cwd, ["show-ref", "--verify", "--quiet", `refs/heads/${candidate}`]);
    if (local.status === 0) {
      return `refs/heads/${candidate}`;
    }
    const remote = git(cwd, ["show-ref", "--verify", "--quiet", `refs/remotes/origin/${candidate}`]);
    if (remote.status === 0) {
      return `refs/remotes/origin/${candidate}`;
    }
  }

  throw new Error("Unable to detect the repository default branch. Pass --base <ref> or use --scope working-tree.");
}

function detectedBranchTarget(cwd, explicit) {
  const fullRef = detectDefaultRef(cwd);
  const baseRef = fullRef.replace(/^refs\/(heads|remotes)\//, "");
  // origin/HEAD can name a branch that is gone; git's error then shows the short name.
  const exists = git(cwd, ["show-ref", "--verify", "--quiet", fullRef]).status === 0;
  return {
    mode: "branch",
    label: replaceApiKey(`branch diff against ${baseRef}`),
    baseRef,
    ...(exists && { fullBaseRef: fullRef }),
    explicit
  };
}

export function getCurrentBranch(cwd) {
  return gitChecked(cwd, ["branch", "--show-current"]).stdout.trim() || "HEAD";
}

// Without the index refresh, --name-only would also list files whose content matches the index but
// whose cached stat data is stale. --numstat compares the content, and quotes paths as --name-only does.
function listUnstagedFiles(cwd) {
  return gitChecked(cwd, ["diff", "--numstat", "--no-renames"])
    .stdout.split("\n")
    .filter(Boolean)
    .map((line) => line.split("\t").slice(2).join("\t"));
}

export function getWorkingTreeState(cwd) {
  // No trim() in the name lists: an unquoted name can end with a no-break space (U+00A0).
  const staged = gitChecked(cwd, ["diff", "--cached", "--name-only"]).stdout.split("\n").filter(Boolean);
  const unstaged = listUnstagedFiles(cwd);
  // -z gives the real names: without it git quotes a name with a tab, a newline, a quote or a
  // backslash, and the file cannot be read.
  const listed = gitChecked(cwd, ["ls-files", "-z", "--others", "--exclude-standard"]).stdout.split("\0").filter(Boolean);
  const { untracked, linkFolders } = collapseLinkFolders(cwd, listed);

  return {
    staged,
    unstaged,
    untracked,
    linkFolders,
    // Git lists a nested repository as "name/". The review skips it, so alone it is nothing to review.
    isDirty: staged.length > 0 || unstaged.length > 0 || untracked.some((name) => !name.endsWith("/"))
  };
}

// Git for Windows walks into a junction as if it were a folder, so it lists the files behind it;
// elsewhere git lists a folder link as one entry. A folder that cannot be checked may be a link, so
// it is treated as one.
function collapseLinkFolders(cwd, listed) {
  const checked = new Map();
  const isLinkFolder = (folder) => {
    if (!checked.has(folder)) {
      let link;
      try {
        link = fs.lstatSync(path.join(cwd, folder)).isSymbolicLink();
      } catch {
        link = true;
      }
      checked.set(folder, link);
    }
    return checked.get(folder);
  };
  const untracked = [];
  const linkFolders = new Set();
  for (const file of listed) {
    // A "nested/" entry (a nested repo, or on Windows a junction to one) ends in an empty part, so
    // "nested" is checked.
    const parts = file.split("/").slice(0, -1);
    let folder = "";
    let link = null;
    for (const part of parts) {
      folder = folder ? `${folder}/${part}` : part;
      if (isLinkFolder(folder)) {
        link = folder;
        break;
      }
    }
    if (!link) {
      untracked.push(file);
    } else if (!linkFolders.has(link)) {
      linkFolders.add(link);
      untracked.push(link);
    }
  }
  return { untracked, linkFolders: [...linkFolders] };
}

const GIT_ESCAPES = { a: "\x07", b: "\b", t: "\t", n: "\n", v: "\v", f: "\f", r: "\r" };

// Git quotes a name with a space, a quote, a backslash or a control character. Reading the quotes
// back, not predicting them, holds whichever names a git version quotes; a broken line must not throw.
export function unquoteGitPath(text) {
  if (!text.startsWith('"')) {
    return text;
  }
  const chars = [...text.slice(1)];
  const bytes = [];
  for (let index = 0; index < chars.length; index += 1) {
    const char = chars[index];
    if (char === '"') {
      break;
    }
    if (char !== "\\" || index + 1 === chars.length) {
      bytes.push(...Buffer.from(char));
      continue;
    }
    index += 1;
    const octal = chars.slice(index, index + 3).join("");
    if (/^[0-7]{3}$/.test(octal)) {
      bytes.push(parseInt(octal, 8) & 0xff);
      index += 2;
    } else {
      bytes.push(...Buffer.from(GIT_ESCAPES[chars[index]] ?? chars[index]));
    }
  }
  return Buffer.from(bytes).toString("utf8");
}

// Git Status walks into a junction too. Matching the folder, not the listed names, also drops a file
// that appears behind the link between the two git calls. A tracked line keeps its name and diff.
export function dropLinkedStatusLines(status, linkFolders) {
  if (linkFolders.length === 0) {
    return status;
  }
  return status
    .split("\n")
    .filter((line) => {
      if (!line.startsWith("?? ")) {
        return true;
      }
      const name = unquoteGitPath(line.slice(3));
      return !linkFolders.some((folder) => name.startsWith(`${folder}/`));
    })
    .join("\n");
}

export function resolveReviewTarget(cwd, options = {}) {
  const repoRoot = ensureGitRepository(cwd);

  const requestedScope = options.scope ?? "auto";
  const baseRef = options.base ?? null;
  const supportedScopes = new Set(["auto", "working-tree", "branch"]);

  if (baseRef) {
    return {
      mode: "branch",
      label: replaceApiKey(`branch diff against ${baseRef}`),
      baseRef,
      explicit: true
    };
  }

  if (requestedScope === "working-tree") {
    return {
      mode: "working-tree",
      label: "working tree diff",
      explicit: true
    };
  }

  if (!supportedScopes.has(requestedScope)) {
    throw new Error(
      `Unsupported review scope "${requestedScope}". Use one of: auto, working-tree, branch, or pass --base <ref>.`
    );
  }

  if (requestedScope === "branch") {
    return detectedBranchTarget(cwd, true);
  }

  // git lists only the untracked files below the folder it runs in.
  if (getWorkingTreeState(repoRoot).isDirty) {
    return {
      mode: "working-tree",
      label: "working tree diff",
      explicit: false
    };
  }

  return detectedBranchTarget(cwd, false);
}

// Only trailing new lines go: a leading space is the staged column of `git status --short`, and a
// file name or a patch line can end in white space.
function formatSection(title, body) {
  return [`## ${title}`, "", body.trim() ? body.replace(/\n+$/, "") : "(none)", ""].join("\n");
}

// Outside the root, or in a .git folder (the repo's or a nested clone's), whose config can hold a
// token. Comparing whole path parts, not a prefix, keeps an in-repo name such as "..notes.txt"
// inside. A case-insensitive file system (Windows, macOS) uses a folder stored as ".GIT" as the
// .git folder, and realpath keeps the stored case.
function isOutsideWorkTree(root, file) {
  const relative = path.relative(root, file);
  const parts = relative.split(path.sep);
  return (
    relative === "" ||
    parts[0] === ".." ||
    parts.some((part) => part.toLowerCase() === ".git") ||
    path.isAbsolute(relative)
  );
}

// Gives the size of an untracked file that may be read, or the reason to skip it.
function checkUntrackedFile(cwd, relativePath) {
  const absolutePath = path.join(cwd, relativePath);
  let stat;
  let isLink;
  try {
    stat = fs.statSync(absolutePath);
    // A folder link or a Windows junction above the file leaves the leaf a plain file, and Git for
    // Windows lists the files behind a junction.
    isLink =
      fs.lstatSync(absolutePath).isSymbolicLink() ||
      isOutsideWorkTree(fs.realpathSync.native(cwd), fs.realpathSync.native(absolutePath));
  } catch {
    return { skipped: "broken symlink or unreadable file" };
  }
  // A link can point outside the repository, for example at a key file.
  if (isLink) {
    return { skipped: "symlink" };
  }
  if (stat.isDirectory()) {
    return { skipped: "directory" };
  }
  return { absolutePath, size: stat.size };
}

function startsAsText(absolutePath) {
  const fd = fs.openSync(absolutePath, "r");
  try {
    const sample = Buffer.alloc(TEXT_SAMPLE_BYTES);
    return isProbablyText(sample.subarray(0, fs.readSync(fd, sample, 0, sample.length, 0)));
  } finally {
    fs.closeSync(fd);
  }
}

// omitsText tells the caller that the inline context would leave out a text file.
function formatUntrackedFile(cwd, relativePath) {
  const skip = (reason, omitsText = false) => ({ text: `### ${relativePath}\n(skipped: ${reason})`, omitsText });
  const file = checkUntrackedFile(cwd, relativePath);
  if (file.skipped) {
    return skip(file.skipped);
  }

  let buffer;
  try {
    if (file.size > MAX_UNTRACKED_BYTES) {
      return skip(`${file.size} bytes exceeds ${MAX_UNTRACKED_BYTES} byte limit`, startsAsText(file.absolutePath));
    }
    buffer = fs.readFileSync(file.absolutePath);
  } catch {
    return skip("broken symlink or unreadable file");
  }
  if (!isProbablyText(buffer)) {
    return skip("binary file");
  }

  const body = buffer.toString("utf8");
  const end = body === "" || body.endsWith("\n") ? "" : "\n";
  return { text: `### ${relativePath}\n\`\`\`\n${body}${end}\`\`\``, omitsText: false };
}

// Stops at the limit, so a large untracked tree is never read whole.
function untrackedTextFits(cwd, files, maxBytes) {
  let total = 0;
  return files.every((file) => (total += Buffer.byteLength(formatUntrackedFile(cwd, file).text)) <= maxBytes);
}

function collectWorkingTreeContext(cwd, state, options = {}) {
  const includeDiff = options.includeDiff !== false;
  // A colour code before "??" would hide a line from the link filter.
  const status = dropLinkedStatusLines(
    gitChecked(cwd, ["-c", "color.status=false", "status", "--short", "--untracked-files=all"]).stdout,
    state.linkFolders
  );
  const changedFiles = listUniqueFiles(state.staged, state.unstaged, state.untracked);
  const repositorySummary = [
    formatSection("Git Status", status),
    formatSection("Staged Diff Stat", gitChecked(cwd, ["diff", "--shortstat", "--cached"]).stdout.trim()),
    formatSection("Unstaged Diff Stat", gitChecked(cwd, ["diff", "--shortstat"]).stdout.trim()),
    formatSection("Changed Files", changedFiles.join("\n"))
  ].join("\n");

  let content = repositorySummary;
  let omitsText = false;
  if (includeDiff) {
    const untracked = state.untracked.map((file) => formatUntrackedFile(cwd, file));
    omitsText = untracked.some((file) => file.omitsText);
    content = [
      formatSection("Git Status", status),
      formatSection("Staged Diff", gitChecked(cwd, diffArgs("--cached")).stdout),
      formatSection("Unstaged Diff", gitChecked(cwd, diffArgs()).stdout),
      formatSection("Untracked Files", untracked.map((file) => file.text).join("\n\n"))
    ].join("\n");
  }

  return {
    mode: "working-tree",
    summary: `Reviewing ${state.staged.length} staged, ${state.unstaged.length} unstaged, and ${state.untracked.length} untracked file(s).`,
    content,
    repositorySummary,
    omitsText,
    changedFiles
  };
}

function collectBranchContext(cwd, baseRef, options = {}) {
  const includeDiff = options.includeDiff !== false;
  const comparison = options.comparison ?? buildBranchComparison(cwd, baseRef);
  const currentBranch = getCurrentBranch(cwd);
  const changedFiles = gitChecked(cwd, ["diff", "--name-only", comparison.commitRange]).stdout.split("\n").filter(Boolean);
  const history = [
    formatSection("Commit Log", gitChecked(cwd, ["log", "--no-show-signature", "--oneline", "--decorate", comparison.commitRange]).stdout.trim()),
    formatSection("Diff Stat", gitChecked(cwd, ["diff", "--stat", comparison.commitRange]).stdout.trim())
  ];
  const repositorySummary = [...history, formatSection("Changed Files", changedFiles.join("\n"))].join("\n");

  return {
    mode: "branch",
    summary: `Reviewing branch ${currentBranch} against ${baseRef} from merge-base ${comparison.mergeBase}.`,
    content: includeDiff
      ? [...history, formatSection("Branch Diff", gitChecked(cwd, diffArgs(comparison.commitRange)).stdout)].join("\n")
      : repositorySummary,
    repositorySummary,
    omitsText: false,
    changedFiles,
    comparison
  };
}

export function buildCollectionGuidance(options = {}) {
  if (options.includeDiff !== false) {
    return "The context below is the whole change.";
  }

  return "Read the patch files listed below (or named in the one list file `patches.txt`) with `read_file`; they are the whole change.";
}

// Holds back the last bytes of each chunk, so that a key split across two chunks is replaced before any
// part of it is written.
export function createRedactingWriter(write) {
  const key = Buffer.from(readApiKey());
  if (key.length === 0) {
    return { write, end() {} };
  }
  let held = Buffer.alloc(0);
  const flush = (bytes) => {
    if (bytes.length > 0) {
      write(bytes);
    }
  };
  return {
    write(chunk) {
      let rest = Buffer.concat([held, chunk]);
      for (let at = rest.indexOf(key); at !== -1; at = rest.indexOf(key)) {
        flush(rest.subarray(0, at));
        write(Buffer.from(API_KEY_MARK));
        rest = rest.subarray(at + key.length);
      }
      const ready = Math.max(0, rest.length - (key.length - 1));
      flush(rest.subarray(0, ready));
      held = Buffer.from(rest.subarray(ready));
    },
    end() {
      flush(held);
      held = Buffer.alloc(0);
    }
  };
}

// Opens a file that must not exist yet. Only then does it count as made here, so a failed call never
// removes a file that was there before.
function openNewFile(file, made) {
  const fd = fs.openSync(file, "wx", 0o600);
  made.push(file);
  return fd;
}

function writeNewFile(file, content, made) {
  const fd = openNewFile(file, made);
  try {
    fs.writeFileSync(fd, content);
  } finally {
    fs.closeSync(fd);
  }
}

function removeMade(made) {
  for (const file of made) {
    try {
      fs.rmSync(file, { force: true });
    } catch {
      // The caller removes the whole folder; the first error is the one to report.
    }
  }
}

// No byte of git's output reaches the file before the key is replaced in it.
async function streamGitOutput(cwd, args, file, made) {
  const fd = openNewFile(file, made);
  try {
    const writer = createRedactingWriter((bytes) => fs.writeFileSync(fd, bytes));
    const result = await runCommandStreaming("git", safeGitArgs(args), { cwd, env: gitEnv(), onStdout: writer.write });
    if (result.error) {
      throw result.error;
    }
    if (result.status !== 0) {
      throw new Error(formatCommandFailure(result));
    }
    writer.end();
  } finally {
    fs.closeSync(fd);
  }
}

// An unresolved conflict gives a "diff --cc" header or a "* Unmerged path" note, in either diff.
const PATCH_HEADERS = ["diff --git ", "diff --cc ", "Submodule ", "* Unmerged path "].map((header) => Buffer.from(header));

function startsPatch(buffer, offset) {
  return PATCH_HEADERS.some(
    (header) => buffer.compare(header, 0, header.length, offset, Math.min(offset + header.length, buffer.length)) === 0
  );
}

// A patch line starts with a space, "+", "-" or "\", and a binary patch line has no space, so only a
// file, submodule or conflict line starts with these words. Bytes before the first one stay in the
// first part, so the parts joined are the exact diff.
function splitPatch(buffer) {
  const starts = [];
  for (let offset = 0; offset < buffer.length; ) {
    if (startsPatch(buffer, offset)) {
      starts.push(offset);
    }
    const end = buffer.indexOf(0x0a, offset);
    offset = end === -1 ? buffer.length : end + 1;
  }
  if (buffer.length > 0) {
    starts[0] = 0;
  }
  return starts.map((start, index) => buffer.subarray(start, starts[index + 1] ?? buffer.length));
}

function firstLine(buffer) {
  const end = buffer.indexOf(0x0a);
  return buffer.toString("utf8", 0, end === -1 ? buffer.length : end);
}

// The line count tells agy where a file ends, because it reads a large file in pieces.
function countLines(buffer) {
  let lines = 0;
  for (let offset = buffer.indexOf(0x0a); offset !== -1; offset = buffer.indexOf(0x0a, offset + 1)) {
    lines += 1;
  }
  return buffer.length > 0 && buffer[buffer.length - 1] !== 0x0a ? lines + 1 : lines;
}

function numberedPatch(dir, name, number, count) {
  const width = Math.max(3, String(count).length);
  return path.join(dir, `${name}-${String(number).padStart(width, "0")}.patch`);
}

async function writeSplitPatch(cwd, args, dir, name, made) {
  const fullPatch = path.join(dir, `${name}.patch`);
  await streamGitOutput(cwd, args, fullPatch, made);
  const parts = splitPatch(fs.readFileSync(fullPatch));
  fs.rmSync(fullPatch);
  return parts.map((part, index) => {
    const file = numberedPatch(dir, name, index + 1, parts.length);
    writeNewFile(file, part, made);
    return { file, label: replaceApiKey(firstLine(part)), lines: countLines(part) };
  });
}

// Copies in chunks and counts them, because the file can grow after its size was checked. A failed read
// gives the reason to skip the file; a failed write throws.
function copyUntrackedText(source, file, maxBytes, chunkBytes, made) {
  let input;
  try {
    input = fs.openSync(source, "r");
  } catch {
    return { skipped: "broken symlink or unreadable file" };
  }
  let bytes = 0;
  let lines = 0;
  let lastByte = 0x0a;
  let skipped = null;
  try {
    const output = openNewFile(file, made);
    try {
      const writer = createRedactingWriter((part) => fs.writeFileSync(output, part));
      const chunk = Buffer.alloc(chunkBytes);
      for (;;) {
        let read;
        try {
          read = fs.readSync(input, chunk, 0, chunk.length, null);
        } catch {
          skipped = "broken symlink or unreadable file";
          break;
        }
        if (read === 0) {
          writer.end();
          break;
        }
        bytes += read;
        if (bytes > maxBytes) {
          skipped = pastTotal(Math.max(bytes, fs.fstatSync(input).size));
          break;
        }
        const part = chunk.subarray(0, read);
        lines += part.reduce((count, byte) => count + (byte === 0x0a ? 1 : 0), 0);
        lastByte = part[read - 1];
        writer.write(part);
      }
    } finally {
      fs.closeSync(output);
    }
  } finally {
    fs.closeSync(input);
  }
  if (skipped) {
    fs.rmSync(file, { force: true });
    return { skipped };
  }
  return { bytes, lines: lastByte === 0x0a ? lines : lines + 1 };
}

function pastTotal(size) {
  return `${size} bytes would pass the total limit for untracked text`;
}

function writeUntrackedPatches(root, untracked, dir, options, made) {
  const files = [];
  const skipped = [];
  const chunkBytes = options.copyChunkBytes ?? COPY_CHUNK_BYTES;
  let remaining = options.maxUntrackedBytes ?? MAX_UNTRACKED_PATCH_BYTES;
  /** @type {(relativePath: string) => { skipped?: string, file?: string, bytes?: number, lines?: number }} */
  const writeOne = (relativePath) => {
    const source = checkUntrackedFile(root, relativePath);
    if (source.skipped) {
      return source;
    }
    try {
      if (!startsAsText(source.absolutePath)) {
        return { skipped: "binary file" };
      }
    } catch {
      return { skipped: "broken symlink or unreadable file" };
    }
    if (source.size > remaining) {
      return { skipped: pastTotal(source.size) };
    }
    const file = numberedPatch(dir, "untracked", files.length + 1, untracked.length);
    return { file, ...copyUntrackedText(source.absolutePath, file, remaining, chunkBytes, made) };
  };
  for (const relativePath of untracked) {
    const result = writeOne(relativePath);
    const name = replaceApiKey(relativePath);
    if (result.skipped) {
      skipped.push({ name, reason: result.skipped });
    } else {
      remaining -= result.bytes;
      files.push({ file: result.file, label: `untracked file ${name}`, lines: result.lines });
    }
  }
  return { files, skipped };
}

// A path cannot be both exact, which agy needs to read the file, and free of the key.
function assertPathWithoutApiKey(file) {
  if (holdsApiKey(file)) {
    throw new Error(
      `The review folder path contains the value of GEMINI_API_KEY (${replaceApiKey(file)}), so it cannot be sent to agy. Use a plugin data folder without it.`
    );
  }
}

// The review agent cannot run git, so above the inline limit it reads the same patches from files.
export async function writeReviewPatches(context, dir, options = {}) {
  const { repoRoot } = context;
  const target = path.resolve(dir);
  assertPathWithoutApiKey(target);
  const made = [];
  try {
    if (context.mode === "branch") {
      return { files: await writeSplitPatch(repoRoot, diffArgs(context.comparison.commitRange), target, "branch", made), skipped: [] };
    }
    const staged = await writeSplitPatch(repoRoot, diffArgs("--cached"), target, "staged", made);
    const unstaged = await writeSplitPatch(repoRoot, diffArgs(), target, "unstaged", made);
    const untracked = writeUntrackedPatches(repoRoot, getWorkingTreeState(repoRoot).untracked, target, options, made);
    return { files: [...staged, ...unstaged, ...untracked.files], skipped: untracked.skipped };
  } catch (error) {
    removeMade(made);
    throw withoutApiKey(error);
  }
}

// The one text that names the patch files. The paths must be the ones that agy will read.
export function formatPatchList(repositorySummary, patches) {
  // Only new lines go: the last file name can end in white space.
  const parts = [replaceApiKey(repositorySummary).replace(/\n+$/, "")];
  if (patches.files.length > 0) {
    parts.push(
      [
        "## Patch Files",
        "",
        ...patches.files.map(({ file, label, lines }) => {
          assertPathWithoutApiKey(file);
          return `- ${file} (${replaceApiKey(label)}, ${lines} lines)`;
        })
      ].join("\n")
    );
  }
  if (patches.skipped.length > 0) {
    parts.push(
      ["## Skipped Files", "", ...patches.skipped.map(({ name, reason }) => `- ${replaceApiKey(name)} (skipped: ${reason})`)].join("\n")
    );
  }
  return `${parts.join("\n\n")}\n`;
}

export function writePatchList(dir, repositorySummary, patches) {
  const file = path.join(path.resolve(dir), PATCH_LIST_FILE);
  assertPathWithoutApiKey(file);
  const text = formatPatchList(repositorySummary, patches);
  const made = [];
  try {
    writeNewFile(file, text, made);
  } catch (error) {
    removeMade(made);
    throw withoutApiKey(error);
  }
  return file;
}

export function collectReviewContext(cwd, target, options = {}) {
  const repoRoot = getRepoRoot(cwd);
  const currentBranch = getCurrentBranch(repoRoot);
  const maxInlineFiles = normalizeMaxInlineFiles(options.maxInlineFiles);
  const maxInlineDiffBytes = normalizeMaxInlineDiffBytes(options.maxInlineDiffBytes);
  let details;
  let includeDiff;
  let diffBytes;

  if (target.mode === "working-tree") {
    const state = getWorkingTreeState(repoRoot);
    diffBytes = measureCombinedGitOutputBytes(
      repoRoot,
      [diffArgs("--cached"), diffArgs()],
      maxInlineDiffBytes
    );
    includeDiff =
      options.includeDiff ??
      (listUniqueFiles(state.staged, state.unstaged, state.untracked).length <= maxInlineFiles &&
        diffBytes <= maxInlineDiffBytes &&
        untrackedTextFits(repoRoot, state.untracked, maxInlineDiffBytes - diffBytes));
    details = collectWorkingTreeContext(repoRoot, state, { includeDiff });
  } else {
    const comparison = buildBranchComparison(repoRoot, target.fullBaseRef ?? target.baseRef);
    const fileCount = gitChecked(repoRoot, ["diff", "--name-only", comparison.commitRange]).stdout.split("\n").filter(Boolean).length;
    diffBytes = measureGitOutputBytes(repoRoot, diffArgs(comparison.commitRange), maxInlineDiffBytes);
    includeDiff = options.includeDiff ?? (fileCount <= maxInlineFiles && diffBytes <= maxInlineDiffBytes);
    details = collectBranchContext(repoRoot, target.baseRef, { includeDiff, comparison });
  }

  return {
    cwd: repoRoot,
    repoRoot,
    branch: replaceApiKey(currentBranch),
    target,
    fileCount: details.changedFiles.length,
    diffBytes,
    inputMode: includeDiff ? "inline-diff" : "self-collect",
    collectionGuidance: buildCollectionGuidance({ includeDiff }),
    ...details,
    summary: replaceApiKey(details.summary),
    content: replaceApiKey(details.content),
    repositorySummary: replaceApiKey(details.repositorySummary),
    changedFiles: details.changedFiles.map(replaceApiKey)
  };
}
