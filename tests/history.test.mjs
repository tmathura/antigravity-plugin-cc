// Copied from claude-runway (`main` at baded10). The tests marked "From copilot-plugin-cc" are from `main`
// of that repo at 3b1cb6d.
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import assert from "node:assert/strict";
import { fileURLToPath, pathToFileURL } from "node:url";

import { initGitRepo, makeTempDir, run, skipFileLinks } from "./helpers.mjs";
import {
  FIELDS_MARK,
  NOT_RECORDED,
  OWN_KEYS,
  PATTERNS,
  REPO,
  build,
  check,
  defaultWrite,
  exportHistory,
  findSensitive,
  headings,
  parseEntry,
  parseTop,
  redact,
  renderTop,
  run as runTool,
  sha256
} from "../scripts/history.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SCRIPT = path.join(ROOT, "scripts", "history.mjs");
const SHA = (letter) => letter.repeat(40);
const URL = `https://github.com/${REPO}`;

// ---------------------------------------------------------------------------------------------
// Fixtures: what GitHub and git give

function issue(number, more = {}) {
  return {
    number,
    title: `Issue ${number}`,
    state: "closed",
    state_reason: "completed",
    labels: [{ name: "enhancement" }],
    user: { login: "tmathura" },
    created_at: "2026-11-01T10:00:00Z",
    updated_at: "2026-11-02T10:00:00Z",
    closed_at: "2026-11-02T10:00:00Z",
    html_url: `${URL}/issues/${number}`,
    body: "## Problem\n\nText.",
    ...more
  };
}

const FULL_BODY = "## Problem\n\nP.\n\n## Change\n\nC.\n\n## Testing\n\nT.\n\n## Plan comparison\n\nPC.\n\n## Review rounds\n\nR.\n\n## State\n\nS.";

function pull(number, more = {}) {
  const ticket = more.ticket ?? number - 1;
  return {
    number,
    title: `[#${ticket}] Change ${ticket}`,
    state: "closed",
    draft: false,
    labels: [],
    user: { login: "tmathura" },
    created_at: "2026-11-01T11:00:00Z",
    updated_at: "2026-11-03T10:00:00Z",
    closed_at: "2026-11-03T10:00:00Z",
    merged_at: "2026-11-03T10:00:00Z",
    merge_commit_sha: SHA("a"),
    head: { ref: `feature/${ticket}-change` },
    base: { ref: "main" },
    html_url: `${URL}/pull/${number}`,
    body: FULL_BODY,
    ...more
  };
}

function comment(number, more = {}) {
  return {
    issue_url: `https://api.github.com/repos/${REPO}/issues/${number}`,
    user: { login: "tmathura" },
    created_at: "2026-11-03T12:00:00Z",
    updated_at: "2026-11-03T12:00:00Z",
    html_url: `${URL}/issues/${number}#issuecomment-${more.id ?? 1}`,
    body: "A comment.",
    ...more
  };
}

function release(tag, more = {}) {
  return {
    tag_name: tag,
    name: tag,
    draft: false,
    prerelease: false,
    author: { login: "tmathura" },
    created_at: "2026-11-03T13:00:00Z",
    published_at: "2026-11-03T13:00:00Z",
    target_commitish: SHA("a"),
    html_url: `${URL}/releases/tag/${tag}`,
    body: "Notes.",
    ...more
  };
}

const thread = (more = {}) => ({
  id: "T1",
  isResolved: true,
  isOutdated: false,
  path: "a.ts",
  line: 3,
  comments: {
    pageInfo: { hasNextPage: false },
    nodes: [{ author: { login: "coderabbitai" }, createdAt: "2026-11-03T09:00:00Z", url: `${URL}/pull/2#discussion_r1`, body: "A finding." }]
  },
  ...more
});

// An export PR for ticket 1.
const exportPull = (more = {}) =>
  pull(9, { ticket: 1, head: { ref: "export/1-history" }, title: "[#1] Export the history of #1", merged_at: "2026-11-04T10:00:00Z", merge_commit_sha: SHA("c"), ...more });

// The place of a find in a draft of `release()`.
const DRAFT_PLACE = `${URL}/releases (the draft release that was created at 2026-11-03T13:00:00Z)`;

function httpError(text) {
  return Object.assign(new Error(text), { stderr: text });
}

// A fake `gh` and `git` for one state of GitHub. `fail(args)` makes a call throw.
function fakes(state) {
  const calls = [];
  const paged = (items) => JSON.stringify(state.pageSize ? chunk(items, state.pageSize) : [items]);
  const gh = (args) => {
    calls.push(args.join(" "));
    if (state.fail?.("gh", args)) {
      throw httpError("gh: HTTP 500");
    }
    const target = args[args.length - 1];
    if (args[1] === "graphql") {
      const query = args.find((arg) => arg.startsWith("query="));
      // `gh` reads more pages only with both options and the cursor, and only by the first `pageInfo`.
      const paging = args.includes("--paginate") && args.includes("--slurp") && /^[^]*?after:\$endCursor[^]*?pageInfo\{ hasNextPage endCursor \}/.test(query);
      const answer = (pages) => JSON.stringify(paging ? pages : pages[0]);
      const id = args.find((arg) => arg.startsWith("id="))?.slice(3);
      if (id !== undefined) {
        // The pages of comments of one thread. With none given, its own comments are the last page.
        const own = Object.values(state.threads).flat().find((item) => item.id === id).comments;
        const pages = state.threadComments?.[id] === undefined ? [own] : state.threadComments[id];
        return answer(pages === null ? [{ data: { node: null } }] : pages.map((comments) => ({ data: { node: { comments } } })));
      }
      const number = Number(args.find((arg) => arg.startsWith("n=")).slice(2));
      if (state.noThreads) {
        return answer([{ data: { repository: { pullRequest: null } } }]);
      }
      const pages = chunk(state.threads?.[number] ?? [], state.pageSize ?? 100);
      return answer(
        pages.map((nodes, index) => ({
          data: { repository: { pullRequest: { reviewThreads: { pageInfo: { hasNextPage: index < pages.length - 1 || state.moreThreads === number }, nodes } } } }
        }))
      );
    }
    const api = target.replace(`repos/${REPO}/`, "");
    if (api.startsWith("issues/comments")) {
      return paged(state.comments ?? []);
    }
    if (api.startsWith("issues?")) {
      return paged([...(state.issues ?? []), ...(state.pulls ?? []).map((item) => ({ ...item, pull_request: {} }))]);
    }
    if (api.startsWith("pulls?")) {
      return paged((state.pulls ?? []).map((item) => ({ ...item, head: { repo: { full_name: REPO }, ...item.head } })));
    }
    let match = /^pulls\/(\d+)\/(files|reviews)/.exec(api);
    if (match) {
      const list = match[2] === "files" ? state.files?.[match[1]] : state.reviews?.[match[1]];
      return paged(match[2] === "files" ? (list ?? []).map((file) => (typeof file === "string" ? { filename: file } : file)) : list ?? []);
    }
    if (api.startsWith("releases")) {
      return paged(state.releases ?? []);
    }
    match = /^git\/ref\/tags\/(.+)$/.exec(api);
    if (match) {
      const tag = state.tags?.[match[1]];
      if (!tag) {
        throw httpError("gh: Not Found (HTTP 404)");
      }
      return JSON.stringify({ object: typeof tag === "string" ? { type: "commit", sha: tag } : { type: "tag", sha: tag.object } });
    }
    match = /^git\/tags\/(.+)$/.exec(api);
    if (match) {
      const tag = Object.values(state.tags).find((item) => item.object === match[1]);
      return JSON.stringify({ object: { sha: tag.commit } });
    }
    throw new Error(`unexpected gh call: ${args.join(" ")}`);
  };
  const git = (args) => {
    calls.push(`git ${args.join(" ")}`);
    if (state.fail?.("git", args)) {
      throw httpError("git: fatal");
    }
    if (args[0] === "fetch" || args[0] === "ls-files") {
      return "";
    }
    if (args[0] === "merge-base") {
      return "branch-start\n";
    }
    if (args[0] === "check-ignore") {
      throw new Error("not ignored");
    }
    if (args[0] === "diff") {
      return (state.changed ?? []).join("\n");
    }
    if (args[0] === "ls-tree") {
      return state.noPackage?.includes(args[1]) ? "" : `100644 blob ${SHA("b")}\tpackage.json\n`;
    }
    if (args[0] === "show") {
      const [ref, file] = args[1].split(/:(.*)/);
      if (file === "package.json") {
        if (state.badPackage) {
          return "not json";
        }
        return JSON.stringify({ version: state.versions?.[ref] ?? "0.1.0" });
      }
      if (state.base?.[file] === undefined) {
        throw new Error("no such file at the ref");
      }
      return state.base[file];
    }
    throw new Error(`unexpected git call: ${args.join(" ")}`);
  };
  return { gh, git, calls };
}

function chunk(items, size) {
  const pages = [];
  for (let at = 0; at < items.length; at += size) {
    pages.push(items.slice(at, at + size));
  }
  return pages.length > 0 ? pages : [[]];
}

function runExport(root, state, more = {}) {
  const log = [];
  const { gh, git, calls } = fakes(state);
  const code = exportHistory({ root, gh, git, log: (line) => log.push(line), ...more });
  return { code, log: log.join("\n"), calls };
}

const read = (root, file) => fs.readFileSync(path.join(root, file), "utf8");
const exists = (root, file) => fs.existsSync(path.join(root, file));
const DEVELOPMENT = "docs/development.md";
// A repo root with the one hand-written file that the generated pages link to.
function makeRoot() {
  const root = makeTempDir();
  fs.mkdirSync(path.join(root, "docs"));
  fs.writeFileSync(path.join(root, DEVELOPMENT), "# Development\n");
  return root;
}
// The files that the command wrote.
const tree = (root) =>
  fs
    .readdirSync(root, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => path.relative(root, path.join(entry.parentPath, entry.name)).split(path.sep).join("/"))
    .filter((file) => file !== DEVELOPMENT)
    .sort();
const snapshot = (root) => Object.fromEntries(tree(root).map((file) => [file, read(root, file)]));

// The entry text with one field set by hand.
const setField = (text, name, value) => text.replace(new RegExp(`(## ${name}\\n\\n)[^\\n]*`), (_, start) => `${start}${value}`);

// One ticket: issue 1, merged PR 2.
const ONE = () => ({ issues: [issue(1)], pulls: [pull(2)], threads: { 2: [thread()] } });
const ENTRY = "docs/history/2026/11/ticket-001.md";
const RAW_PULL = "docs/history/github/2026/11/pull-002.md";
const RAW_ISSUE = "docs/history/github/2026/11/issue-001.md";

// Made-up values, built from parts so that no file in the repo holds a real-looking secret.
const TOKEN = ["gh", "p_", "a1B2".repeat(9)].join("");
const TOKEN_2 = ["gh", "p_", "z9Y8".repeat(9)].join("");
const EMAIL = ["jane.doe", "corp.example.io"].join("@");
const EMAIL_2 = ["john.roe", "corp.example.io"].join("@");

// ---------------------------------------------------------------------------------------------
// Raw copies

test("the top block reads back to the same values", () => {
  const values = { kind: "issue", number: 7, title: 'A "title": with\\odd text', labels: ["bug"], closed_at: null };
  assert.deepEqual(parseTop(`${renderTop(values)}\nbody`), values);
});

test("a broken top block is an error", () => {
  assert.throws(() => parseTop("# no block\n"), /top block/);
  assert.throws(() => parseTop("---\nkind: \"issue\"\n"), /no end line/);
  assert.throws(() => parseTop("---\nkind: issue\n---\n"), /not JSON/);
  assert.throws(() => parseTop("---\nnumber: 1\n---\n"), /no `kind`/);
  // The message names the line by its number, and never repeats its text.
  assert.throws(
    () => parseTop(`---\nkind: "issue"\nToken ${TOKEN}\n---\n`),
    (error) => /^line 3 of the top block is not `key: value`$/.test(error.message) && !error.message.includes(TOKEN)
  );
});

test("a title with Markdown link text makes no link in the built pages", () => {
  const root = makeRoot();
  const title = "Fix [label](missing.md) rendering";
  const state = {
    // A label can hold the same text: a type label goes into an entry, each label into open.md.
    issues: [
      issue(1, { title, labels: [{ name: "bug" }, { name: "a](missing.md)" }] }),
      issue(5, { title, state: "open", closed_at: null, labels: [{ name: "a](missing.md)" }] })
    ],
    pulls: [pull(2), pull(3, { title: `Show ${title}` })]
  };
  assert.equal(runExport(root, state).code, 0);
  assert.deepEqual(check(root), []);
  assert.match(read(root, "docs/history/open.md"), /Fix \[label\]\\\(missing\.md\) rendering\]\(/);
  // A label is in a code span, where check reads no link: its text stays exact.
  assert.ok(read(root, "docs/history/open.md").includes("(`a](missing.md)`)"));
});

test("a problem that check returns never holds sensitive text of a file", () => {
  const root = makeRoot();
  assert.equal(runExport(root, ONE()).code, 0);
  fs.mkdirSync(path.join(root, "docs/decisions"), { recursive: true });
  const record = "docs/decisions/0001-x.md";
  // The third target only looks like a path in the history folder: it names no file, so it is
  // cleaned like other text.
  fs.writeFileSync(
    path.join(root, record),
    `# 0001. X\n\nSee [a](missing.md) and\n[b](${["/Users", "janedoe"].join("/")}/notes.md) and\n[c](../../docs/history/${TOKEN}).\n`
  );
  const problems = check(root).filter((problem) => problem.startsWith(`${record}: `));
  assert.ok(!problems.join("\n").includes(TOKEN));

  // A target with a `..` part that leaves the history folders, and one that only ends like a
  // history path, are cleaned too, also when the file that the text names exists.
  fs.mkdirSync(path.join(root, "acme-client"));
  fs.writeFileSync(path.join(root, "acme-client/none.md"), "x\n");
  fs.writeFileSync(path.join(root, "docs/history/none.md"), "x\n");
  // The same for a listed word and for a secret pattern that end inside such a path.
  const keyed = `${["pass", "word="].join("")}docs/history/Zx81kq00aa11`;
  fs.writeFileSync(
    path.join(root, record),
    "# 0001. X\n\n[d](docs/history/../../acme-client/none.md) and [e](../acmedocs/history/none.md) and\n" +
      `[f](../acme+docs/history/none.md) and [g](notes.md#${keyed}).\n`
  );
  const listed = check(root, { terms: ["acme-client", "acmedocs", "acme+docs"] }).filter((problem) => problem.includes("points to no file"));
  assert.equal(listed.length, 4);
  assert.ok(!listed.join("\n").includes("acme") && !listed.join("\n").includes("Zx81kq00aa11"), listed.join("\n"));

  // The path of a file that exists stays whole, also after `../`, and also with a listed word.
  // (One `..` too many makes the link dead.)
  fs.writeFileSync(path.join(root, record), "# 0001. X\n\n[h](../../../docs/history/none.md).\n");
  assert.ok(check(root, { terms: ["none"] }).includes(`${record}: the link to ../../../docs/history/none.md points to no file`));
  assert.ok(problems.includes(`${record}: the link to missing.md points to no file`));
  assert.ok(problems.some((problem) => /the link to .*\[removed: home folder path\].* points to no file$/.test(problem)), problems.join("\n"));
  assert.ok(!problems.join("\n").includes("janedoe"));
});

test("more read and write failures give exit 2 and leave the files as they were", () => {
  // A package.json that is no JSON, and an answer with no review threads.
  for (const [more, message] of [
    [{ badPackage: true }, /package\.json at a+ is not JSON/],
    [{ noThreads: true }, /gh gave no review threads for #2/]
  ]) {
    const root = makeRoot();
    const result = runExport(root, { ...ONE(), ...more });
    assert.equal(result.code, 2);
    assert.match(result.log, message);
    assert.deepEqual(tree(root), []);
  }

  // A kept copy on disk with a broken top block.
  const root = makeRoot();
  const state = { issues: [issue(1), issue(5)], pulls: [pull(2)] };
  assert.equal(runExport(root, state).code, 0);
  const kept = "docs/history/github/2026/11/issue-005.md";
  fs.writeFileSync(path.join(root, kept), read(root, kept).replace('kind: "issue"', "kind: issue"));
  const before = snapshot(root);
  const broken = runExport(root, { ...state, issues: [issue(1)] });
  assert.equal(broken.code, 2);
  assert.match(broken.log, /issue-005\.md: the value of `kind` in the top block is not JSON/);
  assert.deepEqual(snapshot(root), before);
  fs.rmSync(path.join(root, kept));

  // The marker file cannot be written: every pending file goes, and no old file changes.
  const whole = snapshot(root);
  const noMarker = runExport(root, { ...state, issues: [issue(1, { title: "A new title" })] }, {
    write: (full, text) => {
      if (full.endsWith(".all-pending-files-are-complete")) {
        throw new Error("disk full");
      }
      defaultWrite(full, text);
    }
  });
  assert.equal(noMarker.code, 2);
  assert.match(noMarker.log, /cannot write docs\/history\/\.all-pending-files-are-complete: disk full/);
  assert.deepEqual(snapshot(root), whole);

  // A marker that holds no list.
  fs.writeFileSync(path.join(root, "docs/history/.all-pending-files-are-complete"), "{}");
  const noList = runExport(root, state);
  assert.equal(noList.code, 2);
  assert.match(noList.log, /cannot read docs\/history\/\.all-pending-files-are-complete: it holds no list/);
});

test("a release whose tag starts with run- is a release copy, not a release run entry", () => {
  const root = makeRoot();
  assert.equal(runExport(root, { ...ONE(), releases: [release("run/1", { id: 61, body: "Notes of 61." })] }).code, 0);
  const copy = "docs/history/github/2026/11/release-run-1.md";
  assert.equal(parseTop(read(root, copy)).kind, "release");
  assert.deepEqual(check(root), []);
  // The release is deleted, and another release would take its file name: the kept copy stays.
  const clash = runExport(root, { ...ONE(), releases: [release("run-1", { id: 62 })] });
  assert.equal(clash.code, 2);
  assert.match(read(root, copy), /Notes of 61\./);
  // Deleted with no other release: the copy is kept and marked gone, once.
  assert.equal(runExport(root, ONE()).code, 0);
  assert.equal(parseTop(read(root, copy)).gone, true);
  assert.deepEqual(check(root), []);
});

test("headings outside code fences are found", () => {
  assert.deepEqual(headings("## One\r\ntext\n```\n## not this\n```\n##  Two  \n### three"), ["One", "Two"]);
});

test("an export writes the raw copies with LF and is the same on a second run", () => {
  const root = makeRoot();
  const state = ONE();
  state.issues[0].body = "## Problem\r\n\r\nLine.\r\n";
  state.comments = [comment(1, { body: `First\r\ncomment.\n<!-- ${"Ab0+/_-=".repeat(125)} -->\n${"x".repeat(999)}` })];
  state.reviews = { 2: [{ user: { login: "copilot" }, state: "COMMENTED", submitted_at: "2026-11-03T09:30:00Z", commit_id: SHA("b"), html_url: `${URL}/pull/2#r1`, body: "" }] };
  assert.equal(runExport(root, state).code, 0);
  const text = read(root, RAW_ISSUE);
  assert.ok(!text.includes("\r"));
  assert.equal(parseTop(text).title, "Issue 1");
  assert.deepEqual(parseTop(text).headings, ["Problem"]);
  assert.match(text, /\*\*Comment\*\* by `tmathura`, 2026-11-03T12:00:00Z/);
  // Encoded text that nobody can read is left out; a shorter run stays.
  assert.match(text, /<!-- \[left out: 1000 characters of encoded text\] -->\nx{999}\n/);
  const pullText = read(root, RAW_PULL);
  assert.equal(parseTop(pullText).merge_commit, SHA("a"));
  assert.match(pullText, /Review thread on `a\.ts` line 3 \(resolved\)/);
  assert.match(pullText, /_\(empty\)_/);
  const before = snapshot(root);
  assert.equal(runExport(root, state).code, 0);
  assert.deepEqual(snapshot(root), before);
});

test("the reader takes every page, and a PR in the issues list is no issue", () => {
  const root = makeRoot();
  const state = { pageSize: 1, issues: [issue(1), issue(3), issue(5)], pulls: [pull(2), pull(4)] };
  assert.equal(runExport(root, state).code, 0);
  const files = tree(root).filter((file) => file.includes("/github/"));
  assert.deepEqual(
    files.map((file) => path.basename(file)),
    ["README.md", "issue-001.md", "issue-003.md", "issue-005.md", "pull-002.md", "pull-004.md"]
  );
});

for (const [name, fail] of [
  ["a failed read", (tool, args) => tool === "gh" && args.at(-1).includes("releases")],
  ["a failed git fetch", (tool, args) => tool === "git" && args[0] === "fetch"],
  ["a failed git show of the merge commit", (tool, args) => tool === "git" && args[1] === `${SHA("a")}:package.json`],
  ["a failed git show of its parent", (tool, args) => tool === "git" && args[1] === `${SHA("a")}^:package.json`],
  ["a failed read of the PR file list", (tool, args) => tool === "gh" && args.at(-1).includes("/files")]
]) {
  test(`${name} gives exit 2 and leaves the files of an earlier run as they were`, () => {
    const root = makeRoot();
    const state = ONE();
    state.pulls.push(pull(9, { ticket: 1, head: { ref: "export/1-history" }, title: "[#1] Export the history of #1" }));
    state.files = { 9: ["docs/history/README.md"] };
    assert.equal(runExport(root, state).code, 0);
    const before = snapshot(root);
    state.issues.push(issue(5));
    const result = runExport(root, { ...state, fail });
    assert.equal(result.code, 2);
    assert.deepEqual(snapshot(root), before);
  });
}

test("text that is not JSON, and a thread list or comment list with a next page, give exit 2 and no file", () => {
  for (const change of [
    (state) => ({ ...state, moreThreads: 2 }),
    (state) => ({ ...state, threads: { 2: [thread({ comments: { pageInfo: { hasNextPage: true }, nodes: [] } })] } })
  ]) {
    const root = makeRoot();
    const result = runExport(root, change(ONE()));
    assert.equal(result.code, 2);
    assert.match(result.log, /more review threads or thread comments/);
    assert.deepEqual(tree(root), []);
  }
  const root = makeRoot();
  const { git } = fakes(ONE());
  const log = [];
  assert.equal(exportHistory({ root, gh: () => "<html>", git, log: (line) => log.push(line) }), 2);
  assert.match(log.join("\n"), /not JSON/);
  assert.deepEqual(tree(root), []);
});

test("every page of threads and of the comments in a thread is read", () => {
  const root = makeRoot();
  const finds = path.join(makeTempDir(), "finds.json");
  const node = (id, body) => ({ author: { login: "tmathura" }, createdAt: "2026-11-03T09:00:00Z", url: `${URL}/pull/2#discussion_r${id}`, body });
  const first = { pageInfo: { hasNextPage: true }, nodes: [node(5, "Comment five.")] };
  const state = {
    ...ONE(),
    pageSize: 1,
    threads: { 2: [thread(), thread({ id: "T2", path: "b.ts", comments: first })] },
    threadComments: { T2: [first, { pageInfo: { hasNextPage: false }, nodes: [node(6, `Ask ${EMAIL}.`)] }] }
  };
  const result = runExport(root, state, { finds });
  assert.equal(result.code, 0, result.log);
  const text = read(root, RAW_PULL);
  assert.match(text, /A finding\.[^]*Review thread on `b\.ts`[^]*Comment five\.[^]*Reply in the thread[^]*Ask \[removed: email address\]\./);
  assert.equal(text.split("Comment five.").length, 2);
  assert.deepEqual(JSON.parse(fs.readFileSync(finds, "utf8")).map((find) => find.place), [`${URL}/pull/2#discussion_r6`]);
  assert.ok(!result.calls.some((call) => call.includes("id=T1")));

  // The second query fails, or GitHub no longer has the thread.
  for (const [more, message] of [
    [{ fail: (tool, args) => args.includes("id=T2") }, /gh failed \(thread comments of #2\)/],
    [{ threadComments: { T2: null } }, /gh gave no thread comments for #2/]
  ]) {
    const other = makeRoot();
    const stopped = runExport(other, { ...state, ...more }, { finds });
    assert.equal(stopped.code, 2);
    assert.match(stopped.log, message);
    assert.deepEqual(tree(other), []);
  }
});

test("a tool that hangs is stopped at the time limit, and the export gives exit 2", () => {
  const root = makeRoot();
  const script =
    `import { exportHistory, run } from ${JSON.stringify(pathToFileURL(SCRIPT).href)};\n` +
    'const hang = () => run(process.execPath, 500)(["-e", "setTimeout(() => {}, 60000)"]);\n' +
    "process.exitCode = exportHistory({ root: process.cwd(), gh: hang, git: hang });";
  const result = run(process.execPath, ["--input-type=module", "-e", script], { cwd: root, timeout: 20_000 });
  assert.equal(result.status, 2, result.error?.message ?? result.stderr);
  assert.match(result.stderr, /failed \(.*ETIMEDOUT/);
  assert.deepEqual(tree(root), []);
  // The limit stops only the direct child, so git itself ends a fetch that stalls.
  assert.match(runTool(process.execPath)(["-p", "[process.env.GIT_HTTP_LOW_SPEED_LIMIT, process.env.GIT_HTTP_LOW_SPEED_TIME].join()"]), /^\d+,\d+\s*$/);
});

test("a git show that is stopped at the time limit is not a file that the base does not have", () => {
  const root = makeRoot();
  assert.equal(runExport(root, ONE()).code, 0);
  const stopped = runExport(
    root,
    {
      ...ONE(),
      base: { [ENTRY]: read(root, ENTRY) },
      fail: (tool, args) => {
        if (tool === "git" && args[1] === `branch-start:${ENTRY}`) {
          throw Object.assign(new Error("spawnSync git ETIMEDOUT"), { code: "ETIMEDOUT" });
        }
      }
    },
    { exportBase: "origin/main" }
  );
  assert.equal(stopped.code, 2);
  assert.match(stopped.log, /git failed \(show .*ticket-001\.md\): spawnSync git ETIMEDOUT/);
});

test("main is fetched after the list of PRs is read, and before a merge commit is read", () => {
  const { code, calls } = runExport(makeRoot(), ONE());
  assert.equal(code, 0);
  const at = (part) => calls.findIndex((call) => call.includes(part));
  assert.ok(at("pulls?state=all") < at("git fetch origin main"));
  assert.ok(at("git fetch origin main") < at("git show"));
});

test("a raw copy that cannot be read gives exit 2 and no write, and a secret in a later copy still gives exit 4", (t) => {
  const root = makeRoot();
  const state = { issues: [issue(1), issue(3), issue(5), issue(6)], pulls: [pull(2)] };
  assert.equal(runExport(root, state).code, 0);
  const before = snapshot(root);
  // Issue 1 is still on GitHub, issue 3 moves to another month, issues 5 and 6 are gone.
  const next = { ...state, issues: [issue(1, { title: "New" }), issue(3, { created_at: "2026-10-01T10:00:00Z" })] };
  const later = "docs/history/github/2026/11/issue-006.md";
  const finds = path.join(makeTempDir(), "finds.json");
  const readFile = fs.readFileSync;
  for (const number of ["001", "003", "005"]) {
    const file = `docs/history/github/2026/11/issue-${number}.md`;
    const attempt = () => {
      const mock = t.mock.method(fs, "readFileSync", (name, ...rest) => {
        if (path.resolve(String(name)) === path.join(root, file)) {
          throw new Error("EACCES: permission denied");
        }
        return readFile(name, ...rest);
      });
      try {
        return runExport(root, next, { finds });
      } finally {
        mock.mock.restore();
      }
    };
    const result = attempt();
    assert.equal(result.code, 2);
    assert.ok(result.log.includes(`cannot read ${file}: EACCES`), result.log);
    assert.deepEqual(snapshot(root), before);
    fs.writeFileSync(path.join(root, later), `${before[later]}token ${TOKEN}\n`);
    assert.equal(attempt().code, 4);
    fs.writeFileSync(path.join(root, later), before[later]);
  }

  // The compare before a write: a folder has the name of the copy, so the read of it fails.
  fs.rmSync(path.join(root, RAW_PULL));
  fs.mkdirSync(path.join(root, RAW_PULL));
  const same = snapshot(root);
  const compared = runExport(root, next);
  assert.equal(compared.code, 2);
  assert.ok(compared.log.includes(`cannot read ${RAW_PULL}: `), compared.log);
  assert.deepEqual(snapshot(root), same);
});

test("an unresolved thread on a closed PR that was not merged is exported with its state", () => {
  const root = makeRoot();
  const state = { pulls: [pull(2, { merged_at: null })], threads: { 2: [thread({ isResolved: false, isOutdated: true })] } };
  assert.equal(runExport(root, state).code, 0);
  assert.match(read(root, RAW_PULL), /\(not resolved, outdated\)/);
  assert.equal(parseTop(read(root, RAW_PULL)).state, "closed");
  assert.ok(!exists(root, ENTRY));
});

test("an export PR gives no file and no entry; a hand-written PR on an export branch gets both", () => {
  const generated = ["docs/history/README.md", "docs/decisions/README.md"];
  const cases = [
    [exportPull(), generated, false],
    [exportPull({ title: "[#1] Fix the export" }), generated, true],
    [exportPull(), [...generated, "scripts/history.mjs"], true],
    // A file that was moved into the history folder from outside it.
    [exportPull(), [...generated, { filename: "docs/history/notes.md", previous_filename: "CLAUDE.md" }], true]
  ];
  for (const [item, files, exported] of cases) {
    const root = makeRoot();
    assert.equal(runExport(root, { issues: [issue(1)], pulls: [pull(2), item], files: { 9: files } }).code, 0);
    assert.equal(exists(root, "docs/history/github/2026/11/pull-009.md"), exported);
    assert.equal(exists(root, "docs/history/2026/11/pr-009.md"), exported);
  }
  // A hand-written file on the second page of the file list still counts.
  const root = makeRoot();
  const state = { pageSize: 1, issues: [issue(1)], pulls: [pull(2), exportPull()], files: { 9: ["docs/history/README.md", "CLAUDE.md"] } };
  assert.equal(runExport(root, state).code, 0);
  assert.ok(exists(root, "docs/history/github/2026/11/pull-009.md"));
});

test("the text of an export PR is checked, also when its merge commit is not here", () => {
  const files = { 9: ["docs/history/README.md"] };
  const noCommit = (tool, args) => tool === "git" && args[0] === "show" && args[1].startsWith(SHA("c"));
  const text = `Token ${TOKEN}`;
  const base = { issues: [issue(1)], pulls: [pull(2), exportPull()], files, fail: noCommit };
  const place = `${URL}/pull/9`;
  const root = makeRoot();
  assert.equal(runExport(root, base).code, 0);
  assert.ok(!exists(root, "docs/history/github/2026/11/pull-009.md"));
  for (const [more, where] of [
    [{ pulls: [pull(2), exportPull({ body: text })] }, place],
    [{ comments: [comment(9, { html_url: `${place}#c`, body: text })] }, `${place}#c`],
    [{ reviews: { 9: [{ user: { login: "copilot" }, state: "COMMENTED", submitted_at: "2026-11-03T09:30:00Z", commit_id: SHA("b"), html_url: `${place}#r`, body: text }] } }, `${place}#r`],
    [{ threads: { 9: [thread({ comments: { pageInfo: { hasNextPage: false }, nodes: [{ author: null, createdAt: "2026-11-03T09:00:00Z", url: `${place}#d`, body: text }] } })] } }, `${place}#d`],
    [{ files: { 9: [`docs/history/${TOKEN}.md`] } }, place],
    // The old name of a moved file. It is outside the history folder, so this is no export PR.
    [{ files: { 9: [{ filename: "docs/history/a.md", previous_filename: `${TOKEN}.md` }] }, fail: null }, place]
  ]) {
    const stopped = makeRoot();
    const finds = path.join(makeTempDir(), "finds.json");
    const result = runExport(stopped, { ...base, ...more }, { finds });
    assert.equal(result.code, 4, `${where}: ${result.log}`);
    assert.deepEqual(JSON.parse(fs.readFileSync(finds, "utf8")), [{ kind: "GitHub token", group: "secret", place: where, sha256: sha256(TOKEN) }]);
    assert.deepEqual(tree(stopped), []);
  }
});

test("a PR from a fork, or into another branch than main, is no export PR", () => {
  for (const more of [
    { head: { ref: "export/1-history", repo: { full_name: "someone/antigravity-plugin-cc" } } },
    { head: { ref: "export/1-history", repo: null } }, // the fork was deleted
    { base: { ref: "feature/1-change" } }
  ]) {
    const root = makeRoot();
    assert.equal(runExport(root, { issues: [issue(1)], pulls: [pull(2), exportPull(more)], files: { 9: ["docs/history/README.md"] } }).code, 0);
    assert.ok(exists(root, "docs/history/github/2026/11/pull-009.md"), JSON.stringify(more));
  }
});

// ---------------------------------------------------------------------------------------------
// Releases and release runs

test("the tag commit decides the release state", () => {
  const cases = [
    [{}, {}, "merged, not a release"],
    [{ versions: { [SHA("a")]: "0.2.0" }, releases: [release("v0.2.0")], tags: { "v0.2.0": SHA("a") } }, {}, /^released as v0\.2\.0 \(\[release\]\(\.\.\/\.\.\/github\/2026\/11\/release-v0\.2\.0\.md\), no release run table on the PR\)$/],
    // The target is a branch name; the tag commit still decides.
    [{ versions: { [SHA("a")]: "0.2.0" }, releases: [release("v0.2.0", { target_commitish: "main" })], tags: { "v0.2.0": SHA("a") } }, {}, /^released as v0\.2\.0/],
    // An annotated tag points to its commit through the tag object.
    [{ versions: { [SHA("a")]: "0.2.0" }, releases: [release("v0.2.0")], tags: { "v0.2.0": { object: SHA("9"), commit: SHA("a") } } }, {}, /^released as v0\.2\.0/],
    [{ versions: { [SHA("a")]: "0.2.0" }, releases: [release("v0.2.0", { draft: true, published_at: null })] }, {}, "merged with version 0.2.0, not released"],
    [{ versions: { [SHA("a")]: "0.2.0" }, releases: [release("v0.2.0")], tags: { "v0.2.0": SHA("f") } }, {}, "merged with version 0.2.0, not released"],
    // The tag is not found (HTTP 404): no tag commit, and no failed export.
    [{ versions: { [SHA("a")]: "0.2.0" }, releases: [release("v0.2.0")] }, {}, "merged with version 0.2.0, not released"],
    [{ versions: { [SHA("a")]: "0.2.0" } }, {}, "merged with version 0.2.0, not released"]
  ];
  for (const [more, , want] of cases) {
    const root = makeRoot();
    assert.equal(runExport(root, { ...ONE(), ...more }).code, 0);
    const state = /^- State: (.*)$/m.exec(read(root, ENTRY))[1];
    if (typeof want === "string") {
      assert.equal(state, want);
    } else {
      assert.match(state, want);
    }
  }
});

test("a draft release gets no file, and its copy goes under the month of its creation when it is published later", () => {
  const root = makeRoot();
  const draft = release("v0.2.0", { draft: true, published_at: null });
  const state = { ...ONE(), versions: { [SHA("a")]: "0.2.0" }, releases: [draft] };
  const first = runExport(root, state);
  assert.equal(first.code, 0);
  assert.ok(!first.calls.some((call) => call.includes("git/ref/tags")));
  const file = "docs/history/github/2026/11/release-v0.2.0.md";
  assert.ok(!exists(root, file));
  state.releases = [{ ...draft, draft: false, published_at: "2026-12-02T09:00:00Z" }];
  state.tags = { "v0.2.0": SHA("a") };
  assert.equal(runExport(root, state).code, 0);
  assert.equal(parseTop(read(root, file)).tag_commit, SHA("a"));
  assert.ok(!exists(root, "docs/history/github/2026/12/release-v0.2.0.md"));
  assert.match(read(root, ENTRY), /- State: released as v0\.2\.0/);
});

test("a secret in a draft release is reported and does not stop the export; after the release is published it does", () => {
  const out = makeTempDir();
  const finds = path.join(out, "finds.json");
  const acknowledged = path.join(out, "acknowledged.json");
  const draft = (more) => ({ ...ONE(), releases: [release("v0.2.0", { id: 71, draft: true, published_at: null, ...more })] });
  const published = { draft: false, published_at: "2026-11-03T13:00:00Z" };
  const copies = (root) => tree(root).filter((file) => /\/release-/.test(file));
  for (const more of [{ name: TOKEN }, { author: { login: TOKEN } }, { target_commitish: TOKEN }, { body: `Token ${TOKEN}` }, { tag_name: TOKEN }]) {
    const root = makeRoot();
    assert.equal(runExport(root, draft(more)).code, 2); // no --finds file, so nothing reports the find
    assert.deepEqual(tree(root), []);
    const result = runExport(root, draft(more), { finds });
    assert.equal(result.code, 0, result.log);
    assert.deepEqual(JSON.parse(fs.readFileSync(finds, "utf8")), [{ kind: "GitHub token", group: "secret", place: DRAFT_PLACE, sha256: sha256(TOKEN) }]);
    assert.deepEqual(copies(root), []);
    assert.ok(![result.log, ...result.calls].join("\n").includes(TOKEN));
  }
  const root = makeRoot();
  assert.equal(runExport(root, draft({ tag_name: null })).code, 0);

  // The owner acknowledged the find in the draft. The published text is public, so it is new.
  fs.copyFileSync(finds, acknowledged);
  const body = `Token ${TOKEN}`;
  assert.equal(runExport(root, draft({ body }), { acknowledged }).code, 0);
  assert.equal(runExport(root, draft({ body, ...published }), { finds, acknowledged }).code, 4);
  assert.deepEqual(copies(root), []);

  // A published release that is a draft again keeps the copy of what was public.
  assert.equal(runExport(root, draft(published)).code, 0);
  assert.equal(runExport(root, draft({ body: "Unsent notes." })).code, 0);
  assert.equal(copies(root).length, 1);
  assert.equal(parseTop(read(root, copies(root)[0])).gone, true);
  assert.match(read(root, copies(root)[0]), /Notes\./);
  assert.deepEqual(check(root), []);
});

test("the release run table of the owner becomes an entry; the newest wins; a moved one leaves no old file", () => {
  const root = makeRoot();
  const table = "Release run v0.2.0\r\n\r\n| Step | Result |\n| --- | --- |\n| 1 | pass |";
  const state = {
    ...ONE(),
    versions: { [SHA("a")]: "0.2.0" },
    comments: [
      comment(2, { id: 1, body: table }),
      comment(2, { id: 2, user: { login: "someone" }, created_at: "2026-11-05T12:00:00Z", body: "Release run v0.2.0\n\nfake" }),
      comment(1, { id: 3, body: "Release run v0.9.9\n\nnot on a PR" }),
      comment(2, { id: 5, body: "Release run v0.3.0\n\na version that this PR did not set" })
    ]
  };
  assert.equal(runExport(root, state).code, 0);
  assert.ok(!exists(root, "docs/history/2026/11/release-run-v0.3.0.md"));
  const runFile = "docs/history/2026/11/release-run-v0.2.0.md";
  const top = parseTop(read(root, runFile));
  assert.deepEqual([top.kind, top.version, top.pr, top.ticket, top.merge_commit], ["release-run", "v0.2.0", 2, 1, SHA("a")]);
  assert.match(read(root, runFile), /\| 1 \| pass \|/);
  assert.ok(!read(root, runFile).includes("fake"));
  assert.ok(!exists(root, "docs/history/2026/11/release-run-v0.9.9.md"));
  assert.match(read(root, ENTRY), /not released \(\[release run\]\(release-run-v0\.2\.0\.md\)\)/);
  assert.match(read(root, "docs/history/2026/11/README.md"), /\[Release run v0\.2\.0\]\(release-run-v0\.2\.0\.md\), PR #2\./);

  state.comments.push(comment(2, { id: 4, created_at: "2026-12-01T08:00:00Z", body: "Release run v0.2.0\n\n| 1 | fail |" }));
  // A newer table in a later month replaces the text. The file stays in the month of the
  // merge of its PR, so a link to it from another entry or a decision record stays good.
  assert.equal(runExport(root, state).code, 0);
  assert.match(read(root, runFile), /\| 1 \| fail \|/);
  assert.equal(parseTop(read(root, runFile)).date, "2026-12-01T08:00:00Z");
  assert.ok(!exists(root, "docs/history/2026/12/release-run-v0.2.0.md"));
  assert.match(read(root, ENTRY), /\(\[release run\]\(release-run-v0\.2\.0\.md\)\)/);
  fs.writeFileSync(path.join(root, ENTRY), setField(read(root, ENTRY), "Left open", "See [the run](release-run-v0.2.0.md)."));
  assert.deepEqual(check(root), []);

  // The table comment is deleted on GitHub: the entry file stays, marked gone, and no longer counts.
  state.comments = [];
  assert.equal(runExport(root, state).code, 0);
  assert.equal(parseTop(read(root, runFile)).gone, true);
  assert.match(read(root, ENTRY), /- State: merged with version 0\.2\.0, not released$/m);
  assert.match(read(root, "docs/history/2026/11/README.md"), /Release run v0\.2\.0\]\([^)]+\), PR #2, no longer on GitHub\./);
  assert.match(read(root, "docs/history/README.md"), /^- \[2026-11\]\(2026\/11\/README\.md\): 1 merged change, 0 release runs; /m);
  assert.deepEqual(check(root), []); // the hand-written link to the run file still holds
});

// ---------------------------------------------------------------------------------------------
// Entries

test("an entry points to the sections of the PR body, or says not recorded", () => {
  const root = makeRoot();
  const state = ONE();
  state.pulls[0].body = "## Problem\n\nP.\n\n## Change\n\nC.";
  assert.equal(runExport(root, state).code, 0);
  const text = read(root, ENTRY);
  assert.match(text, /^# #1 Issue 1\n/);
  assert.match(text, /- Issue: \[#1\]\(\.\.\/\.\.\/github\/2026\/11\/issue-001\.md\), label `enhancement`/);
  assert.match(text, /- PR: \[#2\]\(\.\.\/\.\.\/github\/2026\/11\/pull-002\.md\), merged 2026-11-03/);
  assert.match(text, new RegExp(`- Commit on \`main\`: \`${SHA("a")}\``));
  assert.match(text, /- Planning notes: none in the repo/);
  const { fields, notes } = parseEntry(text);
  assert.equal(notes, "");
  assert.equal(fields["What changed"], "See `## Change` in [PR #2](../../github/2026/11/pull-002.md).");
  assert.equal(fields["Why"], "See `## Problem` and `## Change` in [PR #2](../../github/2026/11/pull-002.md).");
  for (const name of ["Options dropped", "What was checked", "Review result", "Left open"]) {
    assert.equal(fields[name], NOT_RECORDED);
  }
  const gaps = read(root, "docs/history/gaps.md");
  assert.equal(gaps.match(/ticket-001\.md/g).length, 4);
  assert.match(gaps, /\[#1 Issue 1\]\(2026\/11\/ticket-001\.md\): Left open/);
});

test("a second build keeps hand-written text and note lines, and refreshes generated fields and the header", () => {
  const root = makeRoot();
  const state = { ...ONE(), versions: { [SHA("a")]: "0.2.0" } };
  state.pulls[0].body = "## Problem\n\nP.";
  assert.equal(runExport(root, state).code, 0);
  assert.equal(parseEntry(read(root, ENTRY)).fields["Why"], "See `## Problem` in [PR #2](../../github/2026/11/pull-002.md).");
  const edited = read(root, ENTRY)
    .replace(FIELDS_MARK, `${FIELDS_MARK}\n- Backfilled: 2026-11-15. Sources: the PR.`)
    .replace(`## Left open\n\n${NOT_RECORDED}`, "## Left open\n\nNothing was left open (source: session transcript, 2026-11-14).");
  fs.writeFileSync(path.join(root, ENTRY), edited);

  state.pulls[0].body = "## Change\n\nC.\n\n## Testing\n\nT.";
  state.releases = [release("v0.2.0")];
  state.tags = { "v0.2.0": SHA("a") };
  assert.equal(runExport(root, state).code, 0);
  const { fields, notes } = parseEntry(read(root, ENTRY));
  assert.equal(notes, "- Backfilled: 2026-11-15. Sources: the PR.");
  assert.equal(fields["Left open"], "Nothing was left open (source: session transcript, 2026-11-14).");
  assert.equal(fields["What changed"], "See `## Change` in [PR #2](../../github/2026/11/pull-002.md).");
  assert.equal(fields["Why"], "See `## Change` in [PR #2](../../github/2026/11/pull-002.md).");
  assert.equal(fields["What was checked"], "See `## Testing` in [PR #2](../../github/2026/11/pull-002.md).");
  assert.match(read(root, ENTRY), /- State: released as v0\.2\.0/);
  assert.deepEqual(check(root), []);

  // The section is removed again: the pointer goes back to `not recorded`.
  state.pulls[0].body = "## Change\n\nC.";
  assert.equal(runExport(root, state).code, 0);
  assert.equal(parseEntry(read(root, ENTRY)).fields["What was checked"], NOT_RECORDED);
});

test("planning notes come from the repo's folders, else from the issue's plan comparison", () => {
  for (const [folder, issueBody, want] of [
    [".specify/specs/001-some-feature", "", /\[`\.specify\/specs\/001-some-feature\/`\]\(\.\.\/\.\.\/\.\.\/\.\.\/\.specify\/specs\/001-some-feature\)/],
    [".specify/bugs/001-some-bug", "", /\[`\.specify\/bugs\/001-some-bug\/`\]/],
    [".specify/specs/010-other", "## Plan comparison\n\nx", /the `## Plan comparison` of \[issue #1\]\(\.\.\/\.\.\/github\/2026\/11\/issue-001\.md\)/],
    [".specify/specs/010-other", "", /none in the repo/]
  ]) {
    const root = makeRoot();
    fs.mkdirSync(path.join(root, folder), { recursive: true });
    const state = ONE();
    state.issues[0].body = issueBody;
    assert.equal(runExport(root, state).code, 0);
    assert.match(/^- Planning notes: (.*)$/m.exec(read(root, ENTRY))[1], want);
    assert.deepEqual(check(root), []);
  }
});

test("a merged PR with no ticket gets a pr entry that points to the PR text", () => {
  const root = makeRoot();
  const state = { pulls: [pull(3, { title: "build(deps): Bump a from 1 to 2", body: "Bumps a.", user: { login: "dependabot[bot]" } })] };
  assert.equal(runExport(root, state).code, 0);
  const file = "docs/history/2026/11/pr-003.md";
  const text = read(root, file);
  assert.match(text, /^# PR #3 build\(deps\): Bump a from 1 to 2\n/);
  assert.match(text, /- Issue: none \(a PR with no ticket\)/);
  assert.match(text, /- Planning notes: none$/m);
  const { fields } = parseEntry(text);
  assert.equal(fields["What changed"], "See the text of [PR #3](../../github/2026/11/pull-003.md).");
  assert.equal(fields["Why"], "See the text of [PR #3](../../github/2026/11/pull-003.md).");
  assert.equal(read(root, "docs/history/gaps.md").match(/pr-003\.md/g).length, 4);
  assert.deepEqual(check(root), []);
});

test("the generated pages list the entries, the open items and the state", () => {
  const root = makeRoot();
  const open = Array.from({ length: 17 }, (_, index) =>
    issue(20 + index, { state: "open", closed_at: null, labels: index === 0 ? [{ name: "bug" }, { name: "question" }] : [] })
  );
  const state = {
    issues: [issue(1), ...open],
    pulls: [pull(2), pull(60, { ticket: 59, state: "open", merged_at: null, merge_commit_sha: null, closed_at: null, updated_at: "2026-11-09T08:00:00Z" })],
    versions: { [SHA("a")]: "0.2.0" },
    releases: [release("v0.2.0")],
    tags: { "v0.2.0": SHA("a") }
  };
  fs.mkdirSync(path.join(root, "docs/decisions"), { recursive: true });
  fs.writeFileSync(path.join(root, "docs/decisions/0001-keep-history.md"), "# 0001. Keep history\n\n- Status: accepted\n- Date: 2026-11-15\n");
  assert.equal(runExport(root, state).code, 0);

  const current = read(root, "docs/history/current-state.md");
  // The newest event, not GitHub's "updated" time (2026-11-09 in the open PR of this fixture).
  assert.match(current, /- Newest date of an issue, a PR, a release or a release run in the raw copies: 2026-11-03T13:00:00Z/);
  assert.ok(!Object.values(snapshot(root)).join("\n").includes("updated_at"));
  assert.match(current, /- Last release: \[v0\.2\.0\]\(github\/2026\/11\/release-v0\.2\.0\.md\), published 2026-11-03/);
  assert.match(current, /- Decision records: 1 /);
  assert.match(current, /- 2026-11-03: \[#1 Issue 1\]\(2026\/11\/ticket-001\.md\), released as v0\.2\.0 \(release, no release run table on the PR\)/);
  assert.match(current, /## Open issues \(17\)/);
  assert.match(current, /`question`\): waits for the owner/);
  assert.match(current, /- and 2 more: \[the full list\]\(open\.md\)/);
  assert.equal(current.match(/^- \[#\d+ Issue/gm).length, 15);
  assert.match(current, /## Open PRs \(1\)\n\n- \[#60 /);
  assert.equal(read(root, "docs/history/open.md").match(/^- \[#\d+ Issue/gm).length, 17);
  assert.match(read(root, "docs/history/2026/11/README.md"), /- 2026-11-03: \[#1 Issue 1\]\(ticket-001\.md\)\. Commit `aaaaaaa`, PR #2, released as v0\.2\.0/);
  assert.match(read(root, "docs/history/README.md"), /\[2026-11\]\(2026\/11\/README\.md\): 1 merged change, 0 release runs; \[21 raw copies\]/);
  assert.match(read(root, "docs/decisions/README.md"), /- \[0001\. Keep history\]\(0001-keep-history\.md\): accepted, 2026-11-15/);
  assert.deepEqual(check(root), []);
});

test("the index gives a count of one in the singular and every other count in the plural", () => {
  const root = makeRoot();
  const october = { created_at: "2026-10-01T10:00:00Z" };
  const december = { created_at: "2026-12-01T09:00:00Z", merged_at: "2026-12-02T10:00:00Z", closed_at: "2026-12-02T10:00:00Z" };
  const table = (version) => `Release run ${version}\n\n| 1 | pass |`;
  const state = {
    issues: [issue(1, october), issue(3, october), issue(5, october)],
    pulls: [pull(2), pull(4, { merge_commit_sha: SHA("b") }), pull(6, { ...december, merge_commit_sha: SHA("c") })],
    versions: { [SHA("a")]: "0.2.0", [SHA("b")]: "0.3.0", [SHA("c")]: "0.4.0" },
    comments: [
      comment(2, { id: 1, body: table("v0.2.0") }),
      comment(4, { id: 2, body: table("v0.3.0") }),
      comment(6, { id: 3, created_at: "2026-12-02T12:00:00Z", body: table("v0.4.0") })
    ]
  };
  assert.equal(runExport(root, state).code, 0);
  const index = read(root, "docs/history/README.md");
  assert.match(index, /^- \[2026-11\]\(2026\/11\/README\.md\): 2 merged changes, 2 release runs; \[2 raw copies\]\(github\/2026\/11\/README\.md\)$/m);
  assert.match(index, /^- \[2026-12\]\(2026\/12\/README\.md\): 1 merged change, 1 release run; \[1 raw copy\]\(github\/2026\/12\/README\.md\)$/m);
  assert.deepEqual(check(root), []);
});

test("a month with a release run and no merged change gives a count of zero in the plural", () => {
  const root = makeRoot();
  const out = makeTempDir();
  const terms = path.join(out, "terms.txt");
  // The private term hides the base branch of the PR, so the PR is no merge into main; its run entry stays.
  fs.writeFileSync(terms, "main\n");
  const state = { issues: [issue(1)], pulls: [pull(2)], versions: { [SHA("a")]: "0.2.0" }, comments: [comment(2, { id: 1, body: "Release run v0.2.0\n\n| 1 | pass |" })] };
  assert.equal(runExport(root, state, { terms, finds: path.join(out, "finds.json") }).code, 0);
  assert.match(read(root, "docs/history/README.md"), /^- \[2026-11\]\(2026\/11\/README\.md\): 0 merged changes, 1 release run; \[2 raw copies\]/m);
});

test("an item that GitHub no longer has keeps its raw copy, marked gone, and is no longer open", () => {
  const root = makeRoot();
  const state = { issues: [issue(1), issue(5, { state: "open", closed_at: null, created_at: "2026-10-01T10:00:00Z" })], pulls: [pull(2)] };
  assert.equal(runExport(root, state).code, 0);
  const file = "docs/history/github/2026/10/issue-005.md";
  const before = read(root, file);
  assert.match(read(root, "docs/history/open.md"), /#5 Issue 5/);

  const gone = { ...state, issues: [issue(1)] };
  assert.equal(runExport(root, gone).code, 0);
  assert.equal(read(root, file), before.replace("\n---\n\n#", "\ngone: true\n---\n\n#"));
  assert.ok(!read(root, "docs/history/open.md").includes("#5 Issue 5"));
  assert.match(read(root, "docs/history/github/2026/10/README.md"), /issue-005\.md\), no longer on GitHub/);
  // A raw copy that is gone still counts, unlike a release run that is gone.
  assert.match(read(root, "docs/history/README.md"), /^- 2026-10: no merged change; \[1 raw copy\]\(github\/2026\/10\/README\.md\)$/m);
  assert.deepEqual(check(root), []);

  // The proof for an export PR: the kept file may differ from the base only by the gone line.
  assert.equal(runExport(root, { ...gone, base: { [file]: before, [ENTRY]: read(root, ENTRY) } }, { exportBase: "origin/main" }).code, 0);
  const edited = runExport(root, { ...gone, base: { [file]: before.replace("Text.", "Other text."), [ENTRY]: read(root, ENTRY) } }, { exportBase: "origin/main" });
  assert.equal(edited.code, 5);
  assert.match(edited.log, /issue-005\.md: GitHub no longer has this item/);

  // A secret in the kept copy that no earlier export found (a pattern that is new): it is
  // listed with the file as its place, the export stops, and no file changes. The secret is in
  // a value of the top block. A kept file with a broken top block that is read before it (exit
  // 2 alone) does not hide it, and the text of that broken file is checked too.
  const marked = read(root, file);
  fs.writeFileSync(path.join(root, file), marked.replace(/^title: .*$/m, `title: ${JSON.stringify(`Issue ${TOKEN}`)}`));
  const broken = "docs/history/github/2026/10/issue-004.md";
  fs.writeFileSync(path.join(root, broken), `---\nkind: "issue"\nno value\n---\nToken ${TOKEN}\n`);
  // A second broken file: one run names every file to repair.
  const second = "docs/history/github/2026/10/issue-003.md";
  fs.writeFileSync(path.join(root, second), '---\nkind: "issue"\nno value\n---\n');
  const finds = path.join(makeTempDir(), "finds.json");
  const withSecret = snapshot(root);
  const stopped = runExport(root, gone, { finds });
  assert.equal(stopped.code, 4);
  assert.ok(!stopped.log.includes(TOKEN));
  assert.ok(stopped.log.includes(`${broken}: line 3 of the top block`) && stopped.log.includes(`${second}: line 3 of the top block`));
  assert.deepEqual(
    JSON.parse(fs.readFileSync(finds, "utf8")).map((find) => [find.kind, find.place]).sort(),
    [["GitHub token", `the kept copy ${broken}`], ["GitHub token", `the kept copy ${file}`]]
  );
  assert.deepEqual(snapshot(root), withSecret);
  fs.rmSync(path.join(root, broken));
  fs.rmSync(path.join(root, second));
  fs.writeFileSync(path.join(root, file), marked);

  // The item comes back: the mark goes away.
  assert.equal(runExport(root, state).code, 0);
  assert.equal(read(root, file), before);
});

test("a find on GitHub and a find in a kept copy in one run: the second message gives the total", () => {
  const out = makeTempDir();
  const terms = path.join(out, "terms.txt");
  const finds = path.join(out, "finds.json");
  const root = makeRoot();
  const state = { issues: [issue(1), issue(5, { body: "About Acme." })], pulls: [pull(2)] };
  assert.equal(runExport(root, state).code, 0);
  fs.writeFileSync(terms, "acme\n");
  const result = runExport(root, { ...state, issues: [issue(1, { body: "Acme again." })] }, { finds, terms });
  assert.equal(result.code, 0, result.log);
  assert.match(result.log, /^1 new sensitive find \(0 secret, 1 private\): see the --finds file\.$/m);
  assert.match(result.log, /^2 new sensitive finds in all, with the kept copies \(0 secret, 2 private\): see the --finds file\.$/m);
  assert.equal(JSON.parse(fs.readFileSync(finds, "utf8")).length, 2);
});

test("a month folder that lost its last entry loses its index", () => {
  const root = makeRoot();
  const state = ONE();
  assert.equal(runExport(root, state).code, 0);
  const stale = "docs/history/2026/09/README.md";
  fs.mkdirSync(path.dirname(path.join(root, stale)), { recursive: true });
  fs.writeFileSync(path.join(root, stale), "# old\n");
  assert.ok(check(root).some((problem) => problem.startsWith(`${stale}: a file that \`build\` would remove`)));
  build(root);
  assert.ok(!exists(root, stale));
  assert.deepEqual(check(root), []);
});

// ---------------------------------------------------------------------------------------------
// check

test("check finds a stale page, a broken raw file, a malformed entry and a dead link", () => {
  const make = () => {
    const root = makeRoot();
    const state = ONE();
    state.issues[0].body = "See [details](docs/example.md).\n\n```md\n[x](missing.md)\n```";
    assert.equal(runExport(root, state).code, 0);
    assert.deepEqual(check(root), []); // copied text with relative links does not fail
    return root;
  };
  const edit = (root, file, change) => fs.writeFileSync(path.join(root, file), change(read(root, file)));

  let root = make();
  edit(root, "docs/history/current-state.md", (text) => `${text}\nextra\n`);
  assert.deepEqual(check(root), ["docs/history/current-state.md: stale; run `npm run history -- build`"]);

  root = make();
  edit(root, RAW_PULL, (text) => text.replace('kind: "pull"', "kind: pull"));
  assert.ok(check(root).some((problem) => /pull-002\.md: the value of `kind` in the top block is not JSON/.test(problem)));

  root = make();
  edit(root, ENTRY, (text) => text.replace(FIELDS_MARK, ""));
  assert.ok(check(root).includes(`${ENTRY}: a marker line is missing`));

  root = make();
  edit(root, ENTRY, (text) => text.replace("## Why", "## Reason"));
  assert.ok(check(root).some((problem) => problem.startsWith(`${ENTRY}: the fields are not`)));

  root = make();
  edit(root, ENTRY, (text) => setField(text, "Left open", "See [the notes](../notes.md), [a part](ticket-001.md#why) and [the folder](../11)."));
  assert.deepEqual(check(root), [`${ENTRY}: the link to ../notes.md points to no file`]);

  root = make();
  fs.writeFileSync(path.join(root, "docs/history/2026/11/notes.txt"), "x");
  fs.writeFileSync(path.join(root, "docs/history/2026/11/ticket-044.md"), read(root, ENTRY).replace("- PR: [#2]", "- PR: [#77]"));
  assert.deepEqual(check(root), [
    "docs/history/2026/11/notes.txt: a file name that the history folder does not use",
    "docs/history/2026/11/ticket-044.md: an entry with no merged PR in the raw copies"
  ]);
});

test("check finds a stale generated field, but not a field that was completed by hand", () => {
  const root = makeRoot();
  assert.equal(runExport(root, ONE()).code, 0);
  const lose = (text) => text.replace('"Problem","Change"', '"Problem"');
  fs.writeFileSync(path.join(root, RAW_PULL), lose(read(root, RAW_PULL)));
  // The gap list and the state page count the new gap, so they are stale too.
  assert.ok(check(root).includes(`${ENTRY}: stale; run \`npm run history -- build\``));
  build(root);
  assert.equal(parseEntry(read(root, ENTRY)).fields["Why"], "See `## Problem` in [PR #2](../../github/2026/11/pull-002.md).");
  assert.equal(parseEntry(read(root, ENTRY)).fields["What changed"], NOT_RECORDED);
  fs.writeFileSync(path.join(root, ENTRY), setField(read(root, ENTRY), "What changed", "The command got an option."));
  build(root); // the gap list loses the gap that was filled by hand
  assert.equal(parseEntry(read(root, ENTRY)).fields["What changed"], "The command got an option.");
  assert.deepEqual(check(root), []);
});

test("check finds two decision records with one number, and sensitive text", () => {
  const root = makeRoot();
  assert.equal(runExport(root, ONE()).code, 0);
  fs.mkdirSync(path.join(root, "docs/decisions"), { recursive: true });
  fs.writeFileSync(path.join(root, "docs/decisions/0001-a.md"), "# 0001. A\n\n- Status: accepted\n- Date: 2026-11-15\n");
  fs.writeFileSync(path.join(root, "docs/decisions/0001-b.md"), `# 0001. B\n\n- Status: accepted\n- Date: 2026-11-15\n\nMail ${EMAIL}.\n`);
  assert.throws(() => build(root), /have the same number 0001/); // `build` writes nothing while a number is double
  const problems = check(root);
  assert.ok(problems.includes("docs/decisions: 0001-a.md and 0001-b.md have the same number 0001"));
  assert.ok(problems.includes("docs/decisions/0001-b.md:6: email address"));
  assert.ok(!problems.join("\n").includes(EMAIL));
  assert.deepEqual(check(root, { terms: ["0001. a"] }).filter((problem) => problem.endsWith("private term")), [
    "docs/decisions/0001-a.md:1: private term"
  ]);
});

test("check --export-base accepts generated changes only", () => {
  const root = makeRoot();
  assert.equal(runExport(root, ONE()).code, 0);
  const base = read(root, ENTRY);
  const run = (changed, baseFiles) =>
    check(root, {
      exportBase: "origin/main",
      changedPaths: () => changed,
      gitShow: (ref, file) => baseFiles[file] ?? null
    });
  assert.deepEqual(run([ENTRY, "docs/decisions/README.md"], {}), []);
  assert.deepEqual(run(["CLAUDE.md"], {}), ["CLAUDE.md: changed, but an export changes only docs/history/ and docs/decisions/README.md"]);

  const byHand = setField(base, "Left open", "A note by hand.");
  fs.writeFileSync(path.join(root, ENTRY), byHand);
  assert.deepEqual(run([ENTRY], {}), [`${ENTRY}: the field "Left open" changed by hand`]); // a new entry
  assert.deepEqual(run([ENTRY], { [ENTRY]: base }), [`${ENTRY}: the field "Left open" changed by hand`]); // an entry the base has
  assert.deepEqual(run([ENTRY], { [ENTRY]: byHand }), []); // the base has the same hand-written text

  fs.writeFileSync(path.join(root, ENTRY), base.replace(FIELDS_MARK, `${FIELDS_MARK}\n- Backfilled: today.`));
  assert.deepEqual(run([ENTRY], { [ENTRY]: base }), [`${ENTRY}: the note lines changed by hand`]);
});

// ---------------------------------------------------------------------------------------------
// Sensitive text

test("each pattern kind is found, and the allowed forms are not", () => {
  const join = (...parts) => parts.join("");
  const cases = [
    ["private key", join("-----BEGIN RSA ", "PRIVATE KEY-----\nMIIEow\n", "-----END RSA ", "PRIVATE KEY-----")],
    ["Anthropic key", join("sk-", "ant-", "abc123DEF456ghi789JKL0")],
    ["OpenAI key", join("sk-", "proj-", "abc123DEF456ghi789JKL0")],
    ["GitHub token", TOKEN],
    ["GitHub token", join("github_", "pat_", "11ABCDEFG0abcdefghijkl_mnop")],
    ["AWS key id", join("AK", "IA", "ABCDEFGHIJKLMNOP")],
    ["Google key", join("AI", "za", "SyA1234567890abcdefghijklmnopqrstuv")],
    ["Google token", join("ya", "29.", "a0AfB_byC1d2E3f4", ".G5h6I7j8K9-l0M1n2")],
    ["Google token", join("1/", "/0", "gAbC1d2E3f4G5h6-I7j8K9_l0")],
    ["Google token", join("GOC", "SPX-", "AbC1d2E3f4G5h6I7j8K9_l0M")],
    ["Google token", join("A", "Q.", "Ab8RN6C1d2E3f4G5h6I7j8-K9_l0")],
    ["Slack token", join("xo", "xb-", "123456789012-abcdefghij")],
    ["JWT", join("ey", "JhbGciOiJIUzI1NiJ9", ".ey", "JzdWIiOiIxMjM0NTY3ODkwIn0", ".abcdefghijklmnop")],
    ["URL with a password", join("postgres://", "admin:", "hunter2pass", "@db.internal/app")],
    ["signed URL", join("https://x.example.com/file?X-Amz-", "Signature=", "0123456789abcdef0123")],
    ["cookie", join("Set-", "Coo", "kie: session=", "abcdef0123456789")],
    ["connection string", join("Server=x;", "Pass", "word=", "s3cretValue;")],
    ["password or key value", join("pass", "word = ", "'correct-horse-9'")],
    ["password or key value", join("api_", "key: ", "abcDEF123456xyz")],
    ["email address", EMAIL],
    ["phone number", join("+31 ", "6 1234 ", "5678")],
    ["home folder path", join("C:", "\\Users\\", "janedoe", "\\work")],
    ["home folder path", join("C:", "/Users/", "janedoe")],
    ["home folder path", join("/c/", "Users/", "janedoe", "/x")],
    ["home folder path", join("/home/", "janedoe", "/.config")],
    ["home folder path", join("/Users/", "janedoe")]
  ];
  for (const [kind, value] of cases) {
    const finds = findSensitive(`before ${value} after`);
    assert.deepEqual(finds.map((find) => find.kind), [kind], value.slice(0, 12));
    const cleaned = redact(`before ${value} after`, finds);
    assert.ok(!cleaned.includes(finds[0].value), kind);
    assert.ok(cleaned.startsWith("before ") && cleaned.includes(`[removed: ${kind}]`) && cleaned.endsWith(" after"), cleaned);
  }
  const fine = [
    "noreply@anthropic.com",
    "49699333+dependabot[bot]@users.noreply.github.com",
    "git@github.com:tmathura/claude-runway.git",
    "tests@example.com",
    "runway@tmathura-runway and actions/checkout@v7.0.1",
    "the secret: removing the text does not make it safe",
    "`password=` and `api_key=` style values",
    'const secret = path.join(outside, "secret.md");',
    "/Users/<name> and C:\\Users\\<x> and /home/runner/work",
    "https://fossil-scm.org/home/doc/trunk/www/bugtheory.wiki",
    "run 43582747667 and +1 more",
    "task-force-one-two-three-four-five",
    "the prefixes ya29. and GOCSPX- and 1//0, or a short ya29.a0AfB_byC1",
    "See the FAQ.For_more_text_read_the_whole_page",
    "The key starts with AQ. and then more text follows it."
  ];
  for (const text of fine) {
    assert.deepEqual(findSensitive(text), [], text);
  }
  assert.deepEqual(findSensitive("line one\nthe Acme project", ["acme", ""]).map((find) => [find.kind, find.line, find.value]), [["private term", 2, "Acme"]]);
});

test("scan gives exit 0, 1 and 2, and never prints the value", () => {
  const dir = makeTempDir();
  const clean = path.join(dir, "clean.md");
  const dirty = path.join(dir, "dirty.md");
  const terms = path.join(makeTempDir(), "terms.txt"); // outside the folder that the command runs in
  fs.writeFileSync(clean, "Nothing here, only Acme.\n");
  fs.writeFileSync(dirty, `one\ntoken ${TOKEN}\n`);
  fs.writeFileSync(terms, "\nacme\n\n");
  const scan = (...args) => run(process.execPath, [SCRIPT, "scan", ...args], { cwd: dir, timeout: 30_000 });

  assert.equal(scan(clean).status, 0);
  const found = scan(clean, dirty);
  assert.equal(found.status, 1);
  assert.equal(found.stdout.trim(), `${dirty}:2: GitHub token`);
  assert.ok(!found.stdout.includes(TOKEN) && !found.stderr.includes(TOKEN));
  const withTerms = scan("--terms", terms, clean);
  assert.equal(withTerms.status, 1);
  assert.equal(withTerms.stdout.trim(), `${clean}:1: private term`);
  assert.equal(scan().status, 2);
  assert.equal(scan(path.join(dir, "missing.md")).status, 2);
  assert.equal(scan("--terms", path.join(dir, "missing.txt"), clean).status, 2);
  assert.equal(scan("--finds", terms, clean).status, 2);
  assert.equal(scan("--other", clean).status, 2);
  assert.equal(scan(clean, "--terms").status, 2);
  fs.writeFileSync(path.join(dir, "terms.txt"), "acme\n");
  assert.equal(scan("--terms", path.join(dir, "terms.txt"), clean).status, 2); // a list inside the repo
  assert.equal(run(process.execPath, [SCRIPT, "nothing"], { cwd: dir, timeout: 30_000 }).status, 2);
});

test("a private detail is replaced and listed once; a later value in the same place is new", () => {
  const root = makeRoot();
  const out = makeTempDir();
  const finds = path.join(out, "finds.json");
  const acknowledged = path.join(out, "acknowledged.json");
  const terms = path.join(out, "terms.txt");
  fs.writeFileSync(terms, "Acme Corp\n\n");
  const state = ONE();
  state.comments = [comment(1, { id: 7, body: `Ask ${EMAIL} at Acme Corp.` })];
  const first = runExport(root, state, { finds, terms });
  assert.equal(first.code, 0);
  const text = read(root, RAW_ISSUE);
  assert.match(text, /Ask \[removed: email address\] at \[removed: private term\]\./);
  const place = `${URL}/issues/1#issuecomment-7`;
  const listed = JSON.parse(fs.readFileSync(finds, "utf8"));
  assert.deepEqual(listed, [
    { kind: "email address", group: "private", place, sha256: sha256(EMAIL) },
    { kind: "private term", group: "private", place, sha256: sha256("Acme Corp") }
  ]);
  assert.ok(![first.log, fs.readFileSync(finds, "utf8"), ...Object.values(snapshot(root))].join("\n").includes(EMAIL));
  assert.deepEqual(check(root), []);

  // The owner was told: the finds are acknowledged, and a run with the same text lists nothing.
  fs.writeFileSync(acknowledged, JSON.stringify(listed));
  fs.rmSync(finds);
  assert.equal(runExport(root, state, { finds, acknowledged, terms }).code, 0);
  assert.ok(!fs.existsSync(finds));

  // Another address in the same comment gives the same replaced text, and is still a new find.
  state.comments[0].body = `Ask ${EMAIL_2} at Acme Corp.`;
  const before = read(root, RAW_ISSUE);
  assert.equal(runExport(root, state, { finds, acknowledged, terms }).code, 0);
  assert.equal(read(root, RAW_ISSUE), before);
  assert.deepEqual(JSON.parse(fs.readFileSync(finds, "utf8")), [{ kind: "email address", group: "private", place, sha256: sha256(EMAIL_2) }]);
});

test("a public secret stops the export until that exact value is acknowledged", () => {
  const root = makeRoot();
  const out = makeTempDir();
  const finds = path.join(out, "finds.json");
  const acknowledged = path.join(out, "acknowledged.json");
  const state = ONE();
  state.pulls[0].body = `${FULL_BODY}\n\nThe token was ${TOKEN}.`;
  const stopped = runExport(root, state, { finds });
  assert.equal(stopped.code, 4);
  assert.match(stopped.log, /^1 new sensitive find \(1 secret, 0 private\): see the --finds file\.$/m);
  assert.deepEqual(tree(root), []);
  const listed = JSON.parse(fs.readFileSync(finds, "utf8"));
  assert.deepEqual(listed, [{ kind: "GitHub token", group: "secret", place: `${URL}/pull/2`, sha256: sha256(TOKEN) }]);
  assert.ok(!stopped.log.includes(TOKEN) && !fs.readFileSync(finds, "utf8").includes(TOKEN));

  fs.writeFileSync(acknowledged, JSON.stringify(listed));
  assert.equal(runExport(root, state, { finds, acknowledged }).code, 0);
  assert.match(read(root, RAW_PULL), /The token was \[removed: GitHub token\]\./);
  assert.ok(!Object.values(snapshot(root)).join("\n").includes(TOKEN));
  const done = snapshot(root);

  for (const body of [
    `${FULL_BODY}\n\nThe token was ${TOKEN_2}.`, // another token in the same place
    `${FULL_BODY}\n\nThe token was ${TOKEN}. And ${TOKEN_2}.` // a second one of the same kind
  ]) {
    state.pulls[0].body = body;
    assert.equal(runExport(root, state, { finds, acknowledged }).code, 4);
    assert.deepEqual(snapshot(root), done);
  }
  state.pulls[0].body = `${FULL_BODY}\n\nThe token was ${TOKEN}.`;
  state.comments = [comment(1, { id: 8, body: `Also ${TOKEN}.` })]; // the same token in another place
  assert.equal(runExport(root, state, { finds, acknowledged }).code, 4);
});

test("option files inside the repo, or missing, give exit 2", () => {
  const root = makeRoot();
  const out = makeTempDir();
  for (const more of [
    { finds: path.join(root, "finds.json") },
    { acknowledged: path.join(root, "acknowledged.json") },
    { terms: path.join(root, "terms.txt") },
    { acknowledged: path.join(out, "missing.json") },
    { terms: path.join(out, "missing.txt") }
  ]) {
    assert.equal(runExport(root, ONE(), more).code, 2, JSON.stringify(Object.keys(more)));
    assert.deepEqual(tree(root), []);
  }

  // A folder in the repo whose name starts with two dots is inside the repo.
  fs.mkdirSync(path.join(root, "..local"));
  assert.equal(runExport(root, ONE(), { finds: path.join(root, "..local", "finds.json") }).code, 2);
  fs.rmdirSync(path.join(root, "..local"));
  assert.deepEqual(tree(root), []);

  // A path through a link to the repo folder is inside the repo too.
  const alias = path.join(out, "alias");
  fs.symlinkSync(root, alias, "junction");
  assert.equal(runExport(root, ONE(), { finds: path.join(alias, "finds.json") }).code, 2);
  assert.deepEqual(tree(root), []);
  // A link in the repo that points to a file outside it: a write would put a file in the repo.
  const outside = path.join(out, "finds.json");
  fs.writeFileSync(outside, "[]\n");
  try {
    fs.symlinkSync(outside, path.join(root, "finds.json"));
  } catch {
    return; // this system does not let the test make a link to a file
  }
  assert.equal(runExport(root, ONE(), { finds: path.join(root, "finds.json") }).code, 2);
  // The link is still a link, and no history file was written.
  assert.ok(fs.lstatSync(path.join(root, "finds.json")).isSymbolicLink());
  assert.deepEqual(tree(root), []);
});

test("a finds file that cannot be written gives exit 2, no history file, and the place without the value", () => {
  const root = makeRoot();
  const out = makeTempDir();
  const finds = path.join(out, "finds.json");
  const state = ONE();
  state.issues[0].body = `Mail ${EMAIL}.`;
  const result = runExport(root, state, {
    finds,
    write: () => {
      throw new Error("disk full");
    }
  });
  assert.equal(result.code, 2);
  assert.match(result.log, new RegExp(`find: email address \\(private\\) at ${URL}/issues/1`));
  assert.ok(!result.log.includes(EMAIL));
  assert.deepEqual(tree(root), []);
  assert.equal(runExport(root, state).code, 2); // no --finds file at all
  assert.deepEqual(tree(root), []);
});

test("a write that fails part of the way gives exit 2, and a second run completes the tree", () => {
  const clean = makeRoot();
  const state = { issues: [issue(1), issue(3)], pulls: [pull(2)] };
  assert.equal(runExport(clean, state).code, 0);

  const root = makeRoot();
  let writes = 0;
  const result = runExport(root, state, {
    write: (full, text) => {
      writes += 1;
      if (writes === 3) {
        throw new Error("disk full");
      }
      fs.mkdirSync(path.dirname(full), { recursive: true });
      fs.writeFileSync(full, text);
    }
  });
  assert.equal(result.code, 2);
  assert.match(result.log, /^cannot write docs\/history\/.+: disk full$/m);
  assert.deepEqual(tree(root), []); // no target file is touched before every new file is written
  assert.equal(runExport(root, state).code, 0);
  assert.deepEqual(snapshot(root), snapshot(clean));
});

// ---------------------------------------------------------------------------------------------
// Cases from the review rounds

test("a merge or a release run in a month with no new item gives an index with no dead link", () => {
  const root = makeRoot();
  const state = {
    issues: [issue(1)],
    pulls: [pull(2, { merged_at: "2026-12-01T09:00:00Z", closed_at: "2026-12-01T09:00:00Z" })],
    versions: { [SHA("a")]: "0.2.0" },
    comments: [comment(2, { id: 1, created_at: "2027-01-02T09:00:00Z", body: "Release run v0.2.0\n\n| 1 | pass |" })]
  };
  assert.equal(runExport(root, state).code, 0);
  assert.ok(exists(root, "docs/history/2026/12/ticket-001.md"));
  assert.ok(!read(root, "docs/history/2026/12/README.md").includes("raw copies of this month"));
  // The run table was posted in January; its entry is in the month of the merge.
  assert.ok(exists(root, "docs/history/2026/12/release-run-v0.2.0.md") && !exists(root, "docs/history/2027"));
  assert.ok(!exists(root, "docs/history/github/2026/12/README.md"));
  // November holds the raw copies and no merge, so it has only the raw index.
  assert.ok(exists(root, "docs/history/github/2026/11/README.md") && !exists(root, "docs/history/2026/11/README.md"));
  assert.match(read(root, "docs/history/README.md"), /- 2026-11: no merged change; \[2 raw copies\]/);
  assert.match(read(root, "docs/history/README.md"), /^- \[2026-12\]\(2026\/12\/README\.md\): 1 merged change, 1 release run$/m);
  assert.deepEqual(check(root), []);
});

test("--export-base compares with the start of the branch, and a hand-written field of the base must stay", () => {
  const root = makeRoot();
  const state = ONE();
  state.pulls[0].body = "## Problem\n\nP.";
  assert.equal(runExport(root, state).code, 0);
  const generated = read(root, ENTRY);
  const withFact = setField(generated, "Left open", "A fact with its source.");
  const seen = [];
  const problems = check(root, {
    exportBase: "branch-start",
    changedPaths: (ref) => (seen.push(ref), []),
    gitShow: (ref, file) => (seen.push(ref), file === ENTRY ? withFact : null)
  });
  assert.deepEqual(problems, [`${ENTRY}: the field "Left open" changed by hand`]); // the export removed the fact
  assert.deepEqual([...new Set(seen)], ["branch-start"]);

  // The command asks git where the branch left the ref, and compares with that commit.
  const result = runExport(root, { ...state, base: { [ENTRY]: generated } }, { exportBase: "origin/main" });
  assert.equal(result.code, 0);
  assert.ok(result.calls.includes("git merge-base origin/main HEAD"));
  assert.ok(result.calls.includes("git diff --name-only --no-renames branch-start"));
  assert.ok(!result.calls.some((call) => call.includes("--no-renames origin/main")));
  const failed = runExport(root, { ...state, fail: (tool, args) => tool === "git" && args[0] === "merge-base" }, { exportBase: "origin/main" });
  assert.equal(failed.code, 2);
});

test("a public secret gives exit 4 also when the finds file cannot be written", () => {
  for (const more of [{}, { finds: path.join(makeTempDir(), "finds.json"), write: () => { throw new Error("disk full"); } }]) {
    const root = makeRoot();
    const state = ONE();
    state.issues[0].body = `The token was ${TOKEN}.`;
    const result = runExport(root, state, more);
    assert.equal(result.code, 4);
    assert.match(result.log, new RegExp(`find: GitHub token \\(secret\\) at ${URL}/issues/1`));
    assert.ok(!result.log.includes(TOKEN));
    assert.deepEqual(tree(root), []);
  }
});

// The folder is a repo that ignores `local/`, and `out` is a folder outside it.
function wordListFixture() {
  const [root, out] = [makeTempDir(), makeTempDir()];
  initGitRepo(root);
  fs.writeFileSync(path.join(root, ".gitignore"), "local/\n");
  for (const dir of ["local", "..local"]) {
    fs.mkdirSync(path.join(root, dir));
  }
  for (const file of ["local/terms.txt", "..local/terms.txt", "terms.txt"]) {
    fs.writeFileSync(path.join(root, file), "acme\n");
  }
  fs.writeFileSync(path.join(out, "terms.txt"), "acme\n");
  fs.writeFileSync(path.join(root, "text.md"), "Only Acme.\n");
  const scan = (terms) => run(process.execPath, [SCRIPT, "scan", "--terms", terms, "text.md"], { cwd: root, timeout: 30_000 });
  return { root, out, scan };
}

test("the word list must be outside the repo or ignored by git", () => {
  const { root, out, scan } = wordListFixture();
  // Through a link to the repo folder, the list is still in the repo.
  const alias = path.join(out, "alias");
  fs.symlinkSync(root, alias, "junction");
  for (const [terms, status] of [
    [path.join(out, "terms.txt"), 1],
    [path.join("local", "terms.txt"), 1],
    ["terms.txt", 2],
    [path.join("..local", "terms.txt"), 2],
    [path.join(alias, "terms.txt"), 2]
  ]) {
    const result = scan(terms);
    assert.equal(result.status, status, terms);
    assert.match(status === 1 ? result.stdout : result.stderr, status === 1 ? /^text\.md:1: private term/ : /^--terms must name a file outside the repo/, terms);
  }
});

test("a word list that is a link in the repo to a file outside it is refused", { skip: skipFileLinks }, () => {
  const { root, out, scan } = wordListFixture();
  fs.symlinkSync(path.join(out, "terms.txt"), path.join(root, "link.txt"));
  assert.equal(scan("link.txt").status, 2);
});

test("a private word that overlaps a secret does not hide it, and a letter that grows in lower case does not move a find", () => {
  const value = ["corp-pass", "word=", "hunter2hunter2"].join("");
  const finds = findSensitive(`see ${value} now`, ["corp-pass"]);
  assert.deepEqual(finds.map((find) => [find.kind, find.group]), [["connection string", "secret"]]);
  // The two finds become one over the whole span, so no part of the private word stays either.
  assert.equal(redact(`see ${value} now`, finds), "see [removed: connection string] now");

  // A value that holds `[` is still found as a whole.
  for (const withBracket of [["Server=x;Pass", "word=ab[c]Sup3rSecret99;"], ["Pw", "d=[Sup3r]SecretValue"], ["Coo", "kie: sid=ab[cdefghijklmnop"]]) {
    const line = withBracket.join("");
    const found = findSensitive(line);
    assert.equal(found.length, 1, line);
    assert.ok(!redact(line, found).includes("Sup3r") && !redact(line, found).includes("cdefgh"), line);
  }
  // Text that an earlier pass replaced is not read as the value of a secret.
  for (const cleaned of ["Pwd=[removed: phone number]", "Pwd=x[removed: private term]", "password=[removed: private term]", "Cookie: id=[removed: private term]"]) {
    assert.deepEqual(findSensitive(cleaned), [], cleaned);
  }

  const text = "İİİ then Acme here";
  assert.equal(redact(text, findSensitive(text, ["acme"])), "İİİ then [removed: private term] here");
});

test("a pending review is left out, and a PR that merged into another branch needs no local commit", () => {
  const root = makeRoot();
  const review = (state, body) => ({ user: { login: "tmathura" }, state, submitted_at: state === "PENDING" ? null : "2026-11-03T09:30:00Z", commit_id: SHA("b"), html_url: `${URL}/pull/2#r`, body });
  const state = {
    ...ONE(),
    reviews: { 2: [review("PENDING", "An unsent draft."), review("COMMENTED", "A sent review.")] }
  };
  state.pulls.push(pull(4, { ticket: 3, base: { ref: "feature/1-change" }, merge_commit_sha: SHA("d") }));
  const result = runExport(root, state);
  assert.equal(result.code, 0);
  assert.ok(read(root, RAW_PULL).includes("A sent review.") && !read(root, RAW_PULL).includes("An unsent draft."));
  assert.ok(!result.calls.some((call) => call.includes(SHA("d"))));
  assert.equal(parseTop(read(root, "docs/history/github/2026/11/pull-004.md")).version_set, null);
  // It has a raw copy and no entry, because its change is not on `main`.
  assert.deepEqual(tree(root).filter((file) => /\/(ticket|pr)-\d+\.md$/.test(file)), [ENTRY]);
  assert.ok(!read(root, "docs/history/current-state.md").includes("#3 "));
  assert.deepEqual(check(root), []);
});

test("a ticket whose first PR merged into a feature branch gets its entry from the PR into main", () => {
  const root = makeRoot();
  const state = {
    issues: [issue(1)],
    pulls: [
      pull(2, { base: { ref: "feature/9-big" }, merge_commit_sha: SHA("d") }),
      pull(5, { ticket: 1, merged_at: "2026-11-06T10:00:00Z", merge_commit_sha: SHA("e") })
    ]
  };
  assert.equal(runExport(root, state).code, 0);
  assert.match(read(root, ENTRY), /- PR: \[#5\]/);
  assert.match(read(root, ENTRY), new RegExp(`- Commit on \`main\`: \`${SHA("e")}\``));
  assert.ok(!exists(root, "docs/history/2026/11/pr-002.md") && !exists(root, "docs/history/2026/11/pr-005.md"));
});

test("a pending inline comment is left out, and a thread with nothing else too", () => {
  const root = makeRoot();
  const node = (body, state) => ({ author: { login: "tmathura" }, createdAt: "2026-11-03T09:00:00Z", url: `${URL}/pull/2#d`, body, state });
  const comments = (...nodes) => ({ pageInfo: { hasNextPage: false }, nodes });
  const state = {
    ...ONE(),
    threads: {
      2: [
        thread({ path: "sent.ts", comments: comments(node("A sent comment.", "SUBMITTED"), node("An unsent reply.", "PENDING")) }),
        thread({ path: "draft.ts", comments: comments(node("An unsent first comment.", "PENDING")) })
      ]
    }
  };
  assert.equal(runExport(root, state).code, 0);
  const text = read(root, RAW_PULL);
  assert.ok(text.includes("A sent comment.") && !text.includes("unsent") && !text.includes("draft.ts"));
});

test("a private key is replaced as a whole, and another key in the same place is a new find", () => {
  const key = (body) => ["-----BEGIN OPENSSH ", "PRIVATE KEY-----\n", body, "\n-----END OPENSSH ", "PRIVATE KEY-----"].join("");
  const one = key("AAAAB3NzaC1yc2EAAAADAQABAAABAQ\nC7vbqajDhA");
  const text = `before\n${one}\nafter`;
  assert.equal(redact(text, findSensitive(text)), "before\n[removed: private key]\nafter");
  // No end line: everything from the first line to the end of the text goes. A key line can
  // be indented, quoted or cut, so no text after the first line is safe to keep.
  for (const body of ["AAAAB3NzaC1yc2EA".repeat(4), "    AAAAB3NzaC1yc2EAAAADAQ", "> AAAAB3Nza\n> C7vbqajDhA", "Proc-Type: 4,ENCRYPTED\n\nAAAAB3"]) {
    const open = `x ${one.split("\n")[0]}\n${body}\n\nMore text follows.`;
    assert.equal(redact(open, findSensitive(open)), "x [removed: private key]", body);
  }
  // A value that only stands next to a marker is still a secret.
  const next = ["Pw", "d=Sup3rSecretValue", "[removed:x"].join("");
  assert.deepEqual(findSensitive(next).map((find) => find.kind), ["connection string"]);

  const root = makeRoot();
  const out = makeTempDir();
  const finds = path.join(out, "finds.json");
  const acknowledged = path.join(out, "acknowledged.json");
  const state = ONE();
  state.issues[0].body = text;
  assert.equal(runExport(root, state, { finds }).code, 4);
  fs.copyFileSync(finds, acknowledged);
  assert.equal(runExport(root, state, { finds, acknowledged }).code, 0);
  assert.ok(!read(root, RAW_ISSUE).includes("AAAAB3"));
  state.issues[0].body = `before\n${key("BBBBB3NzaC1yc2EAAAADAQABAAABAQ")}\nafter`;
  assert.equal(runExport(root, state, { finds, acknowledged }).code, 4);
});

test("a release that GitHub no longer has is not a release, and a run table counts only for its own PR", () => {
  const root = makeRoot();
  const state = { ...ONE(), versions: { [SHA("a")]: "0.2.0" }, releases: [release("v0.2.0")], tags: { "v0.2.0": SHA("a") } };
  state.pulls.push(pull(8, { ticket: 7, merge_commit_sha: SHA("e"), merged_at: "2026-11-04T10:00:00Z" }));
  state.comments = [comment(8, { id: 1, body: "Release run v0.2.0\n\n| 1 | pass |" })]; // on another PR
  assert.equal(runExport(root, state).code, 0);
  assert.match(read(root, ENTRY), /- State: released as v0\.2\.0 \(\[release\]\([^)]+\), no release run table on the PR\)/);
  assert.equal(runExport(root, { ...state, releases: [] }).code, 0);
  assert.match(read(root, ENTRY), /- State: merged with version 0\.2\.0, not released$/m);
  assert.match(read(root, "docs/history/current-state.md"), /- Last release: none/);
  assert.deepEqual(check(root), []);
});

test("sensitive text in a label, a branch name or a thread path is found too", () => {
  const out = makeTempDir();
  const finds = path.join(out, "finds.json");
  const terms = path.join(out, "terms.txt");
  fs.writeFileSync(terms, "acme\n");
  const root = makeRoot();
  const state = ONE();
  state.issues[0].labels = [{ name: "customer-acme" }];
  state.pulls[0].head = { ref: "feature/1-acme-fix" };
  state.threads = { 2: [thread({ path: "src/acme/a.ts" })] };
  assert.equal(runExport(root, state, { finds, terms }).code, 0);
  assert.ok(!Object.values(snapshot(root)).join("\n").toLowerCase().includes("acme"));
  assert.deepEqual(parseTop(read(root, RAW_ISSUE)).labels, ["customer-[removed: private term]"]);
  assert.deepEqual(JSON.parse(fs.readFileSync(finds, "utf8")).map((find) => find.place).sort(), [`${URL}/issues/1`, `${URL}/pull/2`, `${URL}/pull/2#discussion_r1`]);
  assert.deepEqual(check(root, { terms: ["acme"] }), []);

  // A private word in a release tag: the tag names the release, its file and its URL, so it
  // cannot be replaced. The export stops and writes nothing; the message does not hold the tag.
  const third = makeRoot();
  const refused = runExport(third, { ...ONE(), releases: [release("v1.0-acme")] }, { finds, terms });
  assert.equal(refused.code, 2);
  assert.match(refused.log, /a release tag holds sensitive text: .*the release that was created at 2026-11-03T13:00:00Z/);
  assert.ok(!refused.log.toLowerCase().includes("acme"));
  assert.ok(!refused.calls.some((call) => call.toLowerCase().includes("acme"))); // the tag is not looked up
  // A tag with a character that has a meaning in a URL is encoded in the lookup, and a
  // release with no tag does not stop the export with a crash.
  const odd = runExport(makeRoot(), { ...ONE(), releases: [release("v1#rc", { id: 41 }), release("v2", { id: 42, tag_name: null })] });
  assert.ok(odd.calls.some((call) => call.endsWith("git/ref/tags/v1%23rc")));
  assert.equal(odd.code, 2);
  // With a public secret in the same export, the secret wins over the release with no tag.
  const tagless = { ...ONE(), releases: [release("v2", { id: 42, tag_name: null })] };
  tagless.issues[0].body = `The token was ${TOKEN}.`;
  assert.equal(runExport(makeRoot(), tagless, { finds: path.join(makeTempDir(), "finds.json") }).code, 4);
  assert.match(odd.log, /release 42 has no tag/);
  assert.ok(!fs.readFileSync(finds, "utf8").toLowerCase().includes("acme")); // the place does not hold the tag
  assert.deepEqual(tree(third), []);
  // A release that targets a branch whose name holds the word: that value is replaced.
  assert.equal(runExport(third, { ...ONE(), releases: [release("v1.1", { target_commitish: "feature/acme-work", draft: true })] }, { finds, terms }).code, 0);
  assert.ok(!Object.values(snapshot(third)).join("\n").toLowerCase().includes("acme"));
  // A draft has no copy, so its word is proved by the finds file.
  assert.deepEqual(JSON.parse(fs.readFileSync(finds, "utf8")).map((find) => [find.kind, find.place]), [["private term", DRAFT_PLACE]]);
  assert.equal(runExport(third, { ...ONE(), releases: [release("v1.1", { target_commitish: "feature/acme-work" })] }, { finds, terms }).code, 0);
  assert.equal(parseTop(read(third, "docs/history/github/2026/11/release-v1.1.md")).target, "feature/[removed: private term]-work");

  // Two tags that differ only in the case of letters are one file on Windows.
  const fifth = makeRoot();
  assert.equal(runExport(fifth, { ...ONE(), releases: [release("v1.0-RC1"), release("v1.0-rc1")] }).code, 2);
  assert.deepEqual(tree(fifth), []);

  // A Windows home path in a label: found before it is written as JSON with doubled backslashes.
  const sixth = makeRoot();
  const home = ["C:", "Users", "janedoe", "x"].join("\\");
  const labelled = ONE();
  labelled.issues[0].labels = [{ name: home }];
  assert.equal(runExport(sixth, labelled, { finds, terms }).code, 0);
  assert.ok(!Object.values(snapshot(sixth)).join("\n").includes("janedoe"));

  const second = makeRoot();
  state.issues[0].labels = [{ name: TOKEN }];
  assert.equal(runExport(second, state, { finds, terms }).code, 4);
  assert.deepEqual(tree(second), []);
});

test("a second merged PR of one ticket gets its own entry under its own number and title", () => {
  const root = makeRoot();
  const state = ONE();
  state.pulls.push(pull(6, { ticket: 1, title: "[#1] Fix the first change", merged_at: "2026-11-05T10:00:00Z", merge_commit_sha: SHA("c") }));
  assert.equal(runExport(root, state).code, 0);
  assert.match(read(root, ENTRY), /^# #1 Issue 1\n/);
  const second = read(root, "docs/history/2026/11/pr-006.md");
  assert.match(second, /^# PR #6 \[#1\] Fix the first change\n/);
  assert.match(second, /- Issue: \[#1\]\(/);
  assert.deepEqual(check(root), []);

  // The same ticket number written with a zero in front is still the same ticket.
  const padded = makeRoot();
  const twice = ONE();
  twice.pulls.push(pull(6, { ticket: 1, title: "[#01] Fix the first change", merged_at: "2026-11-05T10:00:00Z", merge_commit_sha: SHA("c") }));
  assert.equal(runExport(padded, twice).code, 0);
  assert.match(read(padded, ENTRY), /- PR: \[#2\]/);
  assert.ok(exists(padded, "docs/history/2026/11/pr-006.md"));
  assert.deepEqual(check(padded), []);
});

test("--export-base finds a history file that was deleted, unless its item moved", () => {
  const root = makeRoot();
  assert.equal(runExport(root, ONE()).code, 0);
  const before = read(root, RAW_ISSUE);
  const run = (changed) => check(root, { exportBase: "branch-start", changedPaths: () => changed, gitShow: (ref, file) => (file === RAW_ISSUE ? before : null) });
  const message = `${RAW_ISSUE}: deleted, but an export deletes only the old path of an item that moved`;
  fs.rmSync(path.join(root, RAW_ISSUE));
  assert.ok(run([RAW_ISSUE]).includes(message));
  // The same item at another path: the old path may go.
  const moved = "docs/history/github/2026/10/issue-001.md";
  fs.mkdirSync(path.dirname(path.join(root, moved)), { recursive: true });
  fs.writeFileSync(path.join(root, moved), before);
  assert.ok(!run([RAW_ISSUE, moved]).includes(message));
});

test("a write that stops half-way leaves the old entry whole, and a second run completes the work", () => {
  const root = makeRoot();
  const state = ONE();
  state.pulls[0].body = "## Problem\n\nP.";
  assert.equal(runExport(root, state).code, 0);
  const withFact = setField(read(root, ENTRY), "Left open", "A fact that no export can make again.");
  fs.writeFileSync(path.join(root, ENTRY), withFact);

  // The header changes (a release), so the entry is written again; that write is cut short.
  const next = { ...state, versions: { [SHA("a")]: "0.2.0" } };
  const cut = (file, text) => {
    fs.writeFileSync(file, text.slice(0, 20));
    throw new Error("disk full");
  };
  const result = runExport(root, next, {
    write: (full, text) => defaultWrite(full, text, full.includes("ticket-001.md") ? cut : fs.writeFileSync)
  });
  assert.equal(result.code, 2);
  assert.equal(read(root, ENTRY), withFact);
  assert.ok(!tree(root).some((file) => /.(partial|pending)$/.test(file)));

  assert.equal(runExport(root, next).code, 0);
  assert.equal(parseEntry(read(root, ENTRY)).fields["Left open"], "A fact that no export can make again.");
  assert.match(read(root, ENTRY), /- State: merged with version 0\.2\.0, not released/);
  assert.deepEqual(check(root), []);
});

test("a long token is found as a secret before long encoded text is left out", () => {
  const root = makeRoot();
  const state = ONE();
  const jwt = ["ey", "JhbGciOiJIUzI1NiJ9", ".ey", "Jz".repeat(600), ".abcdefghijklmnop"].join("");
  state.issues[0].body = `The token: ${jwt}`;
  const result = runExport(root, state, { finds: path.join(makeTempDir(), "finds.json") });
  assert.equal(result.code, 4);
  assert.deepEqual(tree(root), []);
});

test("an entry moves with its hand-written text when the title of its PR is edited after the merge", () => {
  const root = makeRoot();
  const state = ONE();
  state.pulls[0].body = "## Problem\n\nP.";
  assert.equal(runExport(root, state).code, 0);
  const base = setField(read(root, ENTRY), "Left open", "A fact with its source.");
  fs.writeFileSync(path.join(root, ENTRY), base);

  state.pulls[0].title = "Change 1, with no ticket number";
  const moved = "docs/history/2026/11/pr-002.md";
  const result = runExport(root, { ...state, base: { [ENTRY]: base }, changed: [ENTRY, moved] }, { exportBase: "origin/main" });
  assert.equal(result.code, 0, result.log);
  assert.ok(!exists(root, ENTRY));
  assert.equal(parseEntry(read(root, moved)).fields["Left open"], "A fact with its source.");
  assert.match(read(root, moved), /^# PR #2 Change 1, with no ticket number\n/);
  assert.deepEqual(check(root), []);
});

test("a move to a free path that stops at the rename is finished by the next run, and the old path goes", () => {
  const root = makeRoot();
  const state = ONE();
  assert.equal(runExport(root, state).code, 0);
  fs.writeFileSync(path.join(root, ENTRY), setField(read(root, ENTRY), "Left open", "A fact of PR 2."));
  state.pulls[0].title = "[#7] Change for another ticket";
  const target = "docs/history/2026/11/ticket-007.md";
  const stopped = runExport(root, state, {
    rename: (from, to) => {
      if (to.endsWith("ticket-007.md")) {
        throw new Error("the file is locked");
      }
      fs.renameSync(from, to);
    }
  });
  assert.equal(stopped.code, 2);
  assert.ok(exists(root, ENTRY) && exists(root, `${target}.pending`));
  assert.equal(runExport(root, state).code, 0);
  assert.equal(parseEntry(read(root, target)).fields["Left open"], "A fact of PR 2.");
  assert.ok(!exists(root, ENTRY));
  assert.deepEqual(check(root), []);
});

test("a private word that is added to the list later is also replaced in a kept copy", () => {
  const out = makeTempDir();
  const terms = path.join(out, "terms.txt");
  const finds = path.join(out, "finds.json");
  const root = makeRoot();
  const state = { issues: [issue(1), issue(5, { body: "About Acme." })], pulls: [pull(2)] };
  assert.equal(runExport(root, state).code, 0);
  const kept = "docs/history/github/2026/11/issue-005.md";
  const before = read(root, kept);

  // Issue 5 is gone from GitHub, and the word is now on the list. The export runs two times,
  // as the export PR steps do: first plain, then with the proof against the base.
  fs.writeFileSync(terms, "acme\n");
  const next = { ...state, issues: [issue(1)], base: { [kept]: before, [ENTRY]: read(root, ENTRY) }, changed: [kept] };
  assert.equal(runExport(root, next, { finds, terms }).code, 0);
  // The find in the kept copy is listed, with the file as its place.
  assert.deepEqual(
    JSON.parse(fs.readFileSync(finds, "utf8")).map((find) => [find.kind, find.place]),
    [["private term", `the kept copy ${kept}`]]
  );
  const result = runExport(root, next, { finds, terms, exportBase: "origin/main" });
  assert.equal(result.code, 0, result.log);
  assert.match(read(root, kept), /About \[removed: private term\]\./);
  assert.equal(parseTop(read(root, kept)).gone, true);
  assert.ok(!Object.values(snapshot(root)).join("\n").toLowerCase().includes("acme"));
  assert.deepEqual(check(root, { terms: ["acme"] }), []);

  // A listed word that is also a key name of the top block: the block stays whole, and the
  // word goes only from the text.
  fs.writeFileSync(terms, "number\nstate\n");
  assert.equal(runExport(root, { ...next, issues: [issue(1, { body: "## Problem\n\nText." })], pulls: [pull(2, { body: "No number here." })] }, { finds, terms }).code, 0);
  const top = parseTop(read(root, kept));
  assert.deepEqual([top.kind, top.number, top.state, top.gone], ["issue", 5, "closed", true]);
  assert.deepEqual(check(root), []);
  assert.deepEqual(check(root, { terms: ["number"] }), []); // a key name is no find

  // A listed word that equals a number or a flag of the top block is no find either, but a
  // secret that a pattern finds by its name is still found in a block between two `---` lines.
  const inCopies = (words) => check(root, { terms: words }).filter((problem) => problem.includes("/github/") && !problem.includes("README"));
  assert.deepEqual(inCopies(["true"]), []); // `gone: true` is a flag
  assert.ok(inCopies(["closed"]).some((problem) => problem.startsWith(`${kept}:`))); // `state: "closed"` is text
  fs.mkdirSync(path.join(root, "docs/decisions"), { recursive: true });
  fs.writeFileSync(path.join(root, "docs/decisions/0001-x.md"), ["---", ["pass", "word: Hunter2abc123xyz"].join(""), "---", "# 0001. X", ""].join("\n"));
  assert.ok(check(root).includes("docs/decisions/0001-x.md:2: password or key value"));
  // A block that a person wrote is scanned as one text: a key name, a number, and a value on
  // the next line can all hold a find.
  fs.writeFileSync(
    path.join(root, "docs/decisions/0001-x.md"),
    ["---", "acme: true", "customer: 12345", ["api_", "key:"].join(""), ["  sk_live_", "abc123def456"].join(""), "---", "# 0001. X", ""].join("\n")
  );
  assert.deepEqual(
    check(root, { terms: ["acme", "12345"] }).filter((problem) => problem.startsWith("docs/decisions/0001-x.md")),
    ["docs/decisions/0001-x.md:2: private term", "docs/decisions/0001-x.md:3: private term", "docs/decisions/0001-x.md:4: password or key value"]
  );
  fs.rmSync(path.join(root, "docs/decisions/0001-x.md"));
  build(root);
  // A block that this script wrote is read as the export wrote it: each value decoded and on
  // its own, with one find for one place.
  const home = ["C:", "Users", "janedoe", "notes.txt"].join("\\");
  const own = "docs/history/github/2026/11/issue-077.md";
  fs.writeFileSync(
    path.join(root, own),
    renderTop({ kind: "issue", number: 77, title: `a\nb see ${home}`, labels: ["good first", "issue"], author: "acme" }) + "\nText with Acme.\n"
  );
  assert.deepEqual(
    check(root, { terms: ["acme", "first issue", "kind", "77"] }).filter((problem) => problem.startsWith(`${own}:`)),
    [`${own}:4: home folder path`, `${own}:6: private term`, `${own}:9: private term`]
  );
  fs.rmSync(path.join(root, own));
  build(root);

  // A kept copy that was cut right after its top block, with no line break: one top block stays.
  const cut = read(root, kept).split("\n---\n")[0] + "\n---";
  fs.writeFileSync(path.join(root, kept), cut);
  assert.equal(runExport(root, next, { finds, terms }).code, 0);
  assert.equal(read(root, kept).match(/^kind: /gm).length, 1);
  assert.equal(parseTop(read(root, kept)).number, 5);
  assert.equal(runExport(root, next, { finds }).code, 0); // and a run with no list still works
});

test("a release tag that changes only in letter case leaves one copy, and a kept release with a listed word in its tag stops the export", () => {
  const root = makeRoot();
  const state = { ...ONE(), releases: [release("v1.0-RC1", { id: 7 })] };
  assert.equal(runExport(root, state).code, 0);
  assert.equal(runExport(root, { ...state, releases: [release("v1.0-rc1", { id: 7 })] }).code, 0);
  // One file on every kind of disk: the new copy, under one spelling.
  const copies = tree(root).filter((file) => /release-v1\.0-rc1\.md$/i.test(file));
  assert.equal(copies.length, 1);
  assert.equal(parseTop(read(root, copies[0])).tag, "v1.0-rc1");
  assert.deepEqual(check(root), []);

  // A release is deleted on GitHub, and another tag that gives the same file name comes: the
  // kept copy is not replaced.
  const clash = makeRoot();
  assert.equal(runExport(clash, { ...ONE(), releases: [release("v1/rc1", { id: 1, body: "The old notes." })] }).code, 0);
  const copy = "docs/history/github/2026/11/release-v1-rc1.md";
  const oldCopy = read(clash, copy);
  const clashed = runExport(clash, { ...ONE(), releases: [release("v1-rc1", { id: 2 })] });
  assert.equal(clashed.code, 2);
  assert.match(clashed.log, /release-v1-rc1\.md holds the copy of another release with the same file name/);
  assert.equal(read(clash, copy), oldCopy);
  // A secret in that kept copy is found before the clash stops the export: exit 4 wins.
  fs.writeFileSync(path.join(clash, copy), `${oldCopy}Token ${TOKEN}\n`);
  const clashFinds = path.join(makeTempDir(), "finds.json");
  assert.equal(runExport(clash, { ...ONE(), releases: [release("v1-rc1", { id: 2 })] }, { finds: clashFinds }).code, 4);
  assert.deepEqual(JSON.parse(fs.readFileSync(clashFinds, "utf8")).map((find) => [find.kind, find.place]), [["GitHub token", `the kept copy ${copy}`]]);
  // The same for a copy on disk with a broken top block, which the export would write again.
  fs.writeFileSync(path.join(clash, copy), `---\nkind: "release"\nno value\n---\nToken ${TOKEN}\n`);
  assert.equal(runExport(clash, { ...ONE(), releases: [release("v1-rc1", { id: 2 })] }, { finds: clashFinds }).code, 4);
  assert.ok(read(clash, copy).includes(TOKEN)); // no file was written
  fs.writeFileSync(path.join(clash, copy), oldCopy);
  // The same release under a renamed tag (the same number): its copy is updated.
  assert.equal(runExport(clash, { ...ONE(), releases: [release("v1-rc1", { id: 1, body: "The old notes." })] }).code, 0);
  assert.equal(parseTop(read(clash, copy)).tag, "v1-rc1");
  // Another release whose tag differs only in letter case from a kept copy: it stops too.
  const cased = makeRoot();
  assert.equal(runExport(cased, { ...ONE(), releases: [release("V1", { id: 3 })] }).code, 0);
  assert.equal(runExport(cased, { ...ONE(), releases: [release("v1", { id: 4 })] }).code, 2);
  assert.equal(parseTop(read(cased, "docs/history/github/2026/11/release-v1.md")).tag, "V1");

  // A public secret and two releases with one file name in the same export: the secret wins.
  const both = makeRoot();
  const withSecret = { ...ONE(), releases: [release("v1/rc1", { id: 5 }), release("v1-rc1", { id: 6 })] };
  withSecret.issues[0].body = `The token was ${TOKEN}.`;
  const bothFinds = path.join(makeTempDir(), "finds.json");
  assert.equal(runExport(both, withSecret, { finds: bothFinds }).code, 4);
  assert.equal(JSON.parse(fs.readFileSync(bothFinds, "utf8"))[0].kind, "GitHub token");
  assert.deepEqual(tree(both), []);

  // A secret in the notes of a release whose tag is refused, and in a release that comes
  // after two releases with one file name: found in both cases.
  const termsFile = path.join(makeTempDir(), "terms.txt");
  fs.writeFileSync(termsFile, "acme\n");
  for (const releases of [
    [release("v1.0-acme", { id: 8, body: `Token ${TOKEN}` })],
    [release("v1/rc1", { id: 5 }), release("v1-rc1", { id: 6 }), release("v2", { id: 9, body: `Token ${TOKEN}` })]
  ]) {
    const hidden = makeRoot();
    const hiddenFinds = path.join(makeTempDir(), "finds.json");
    assert.equal(runExport(hidden, { ...ONE(), releases }, { finds: hiddenFinds, terms: termsFile }).code, 4);
    assert.ok(JSON.parse(fs.readFileSync(hiddenFinds, "utf8")).some((find) => find.kind === "GitHub token"));
  }

  // A tag that is a token: it is not looked up, no message holds it, and the export ends with exit 4.
  const tokenTag = makeRoot();
  const tagFinds = path.join(makeTempDir(), "finds.json");
  const asTag = runExport(
    tokenTag,
    { ...ONE(), releases: [release(TOKEN, { id: 31 })], fail: (tool, args) => tool === "gh" && args.at(-1).includes("git/ref/tags") },
    { finds: tagFinds }
  );
  assert.equal(asTag.code, 4);
  assert.ok(!asTag.calls.some((call) => call.includes(TOKEN)));
  assert.ok(!asTag.log.includes(TOKEN) && !fs.readFileSync(tagFinds, "utf8").includes(TOKEN));
  // A failed lookup of a plain tag names the release by its number, and its error text is cleaned.
  const failing = fakes({ ...ONE(), releases: [release("v9", { id: 32 })] });
  const lines = [];
  const code = exportHistory({
    root: tokenTag,
    git: failing.git,
    gh: (args) => {
      if (args.at(-1).includes("git/ref/tags")) {
        throw Object.assign(new Error("failed"), { stderr: `gh: HTTP 500 for a request with ${TOKEN}` });
      }
      return failing.gh(args);
    },
    log: (line) => lines.push(line)
  });
  assert.equal(code, 2);
  assert.match(lines.join("\n"), /gh failed \(the tag of release 32\): gh: HTTP 500 for a request with \[removed: GitHub token\]/);

  // A tag rename that changes the file name: the copy moves, by GitHub's number of the release.
  const renamed = makeRoot();
  assert.equal(runExport(renamed, { ...ONE(), releases: [release("v1.0-rc1", { id: 11 })] }).code, 0);
  assert.equal(runExport(renamed, { ...ONE(), releases: [release("v1.0.0", { id: 11 })] }).code, 0);
  assert.deepEqual(tree(renamed).filter((file) => /\/release-/.test(file)), ["docs/history/github/2026/11/release-v1.0.0.md"]);
  // The proof for an export PR: a release copy of the base that another release replaced at
  // the same path is reported.
  const replaced = makeRoot();
  assert.equal(runExport(replaced, { ...ONE(), releases: [release("v1", { id: 51 })] }).code, 0);
  const copyOf51 = read(replaced, "docs/history/github/2026/11/release-v1.md");
  fs.rmSync(path.join(replaced, "docs/history/github/2026/11/release-v1.md"));
  assert.equal(runExport(replaced, { ...ONE(), releases: [release("v1", { id: 52 })] }).code, 0);
  const proof = check(replaced, {
    exportBase: "branch-start",
    changedPaths: () => ["docs/history/github/2026/11/release-v1.md"],
    gitShow: (ref, file) => (file.endsWith("release-v1.md") ? copyOf51 : null)
  });
  assert.ok(proof.includes("docs/history/github/2026/11/release-v1.md: the copy of the item in branch-start is gone, and its file holds another item"));

  // A tag is renamed and a new release takes its old name; and two releases swap their tags.
  const reused = makeRoot();
  assert.equal(runExport(reused, { ...ONE(), releases: [release("v1", { id: 21, body: "Notes of 21." })] }).code, 0);
  assert.equal(runExport(reused, { ...ONE(), releases: [release("v1-old", { id: 21, body: "Notes of 21." }), release("v1", { id: 22, body: "Notes of 22." })] }).code, 0);
  assert.match(read(reused, "docs/history/github/2026/11/release-v1-old.md"), /Notes of 21\./);
  assert.match(read(reused, "docs/history/github/2026/11/release-v1.md"), /Notes of 22\./);
  assert.equal(runExport(reused, { ...ONE(), releases: [release("v1", { id: 21, body: "Notes of 21." }), release("v1-old", { id: 22, body: "Notes of 22." })] }).code, 0);
  assert.match(read(reused, "docs/history/github/2026/11/release-v1.md"), /Notes of 21\./);
  assert.match(read(reused, "docs/history/github/2026/11/release-v1-old.md"), /Notes of 22\./);
  assert.deepEqual(check(reused), []);

  // A release is deleted, and another release with the same tag comes in a later month: the
  // kept copy stays.
  assert.equal(runExport(renamed, { ...ONE(), releases: [release("v1.0.0", { id: 12, created_at: "2026-12-05T10:00:00Z" })] }).code, 0);
  assert.equal(parseTop(read(renamed, "docs/history/github/2026/11/release-v1.0.0.md")).gone, true);
  assert.ok(exists(renamed, "docs/history/github/2026/12/release-v1.0.0.md"));
  assert.deepEqual(check(renamed), []);

  // A marker that names a path outside the history folder deletes nothing there.
  fs.writeFileSync(path.join(cased, "outside.txt"), "keep");
  fs.writeFileSync(path.join(cased, "docs/history/.all-pending-files-are-complete"), JSON.stringify(["docs/history/..\\..\\outside.txt", "docs/history/../../outside.txt"]));
  assert.equal(runExport(cased, { ...ONE(), releases: [release("V1", { id: 3 })] }).code, 0);
  assert.ok(exists(cased, "outside.txt"));
  fs.rmSync(path.join(cased, "outside.txt"));

  // The release is deleted on GitHub, and its tag holds a word that is on the list now.
  const out = makeTempDir();
  const terms = path.join(out, "terms.txt");
  fs.writeFileSync(terms, "acme\n");
  const other = makeRoot();
  assert.equal(runExport(other, { ...ONE(), releases: [release("v1.0-acme")] }).code, 0);
  const before = snapshot(other);
  const result = runExport(other, ONE(), { terms, finds: path.join(out, "finds.json") });
  assert.equal(result.code, 2);
  // The file is named by its path, which is public in the repo.
  const keptRelease = "docs/history/github/2026/11/release-v1.0-acme.md";
  assert.ok(result.log.includes(`a release tag holds sensitive text: the kept copy ${keptRelease} of a release that GitHub no longer has`));
  // The word is in the log only as a part of that path.
  assert.ok(!result.log.replaceAll(keptRelease, "").toLowerCase().includes("acme"));
  assert.deepEqual(snapshot(other), before);

  // A secret in the notes of that kept release is still found: exit 4 wins over the refused
  // tag, and the place of the find is the file.
  const keptText = read(other, keptRelease);
  // The same for a secret that is only in the tag value.
  for (const text of [`${keptText}Token ${TOKEN}\n`, keptText.replace(/^tag: .*$/m, `tag: ${JSON.stringify(TOKEN)}`)]) {
    fs.writeFileSync(path.join(other, keptRelease), text);
    const secretFinds = path.join(makeTempDir(), "finds.json");
    assert.equal(runExport(other, ONE(), { terms, finds: secretFinds }).code, 4);
    const listed = JSON.parse(fs.readFileSync(secretFinds, "utf8"));
    assert.ok(listed.some((find) => find.kind === "GitHub token" && find.place === `the kept copy ${keptRelease}`));
  }
  // A copy with a broken top block: the secret in it is found, and the place and the log name
  // the file by its path, which is public in the repo, with no other text of the file.
  fs.writeFileSync(path.join(other, keptRelease), keptText.replace(/^tag: .*$/m, "Acme Corp").concat(`Token ${TOKEN}\n`));
  const brokenFinds = path.join(makeTempDir(), "finds.json");
  const brokenRun = runExport(other, ONE(), { terms, finds: brokenFinds });
  assert.equal(brokenRun.code, 4);
  assert.ok(JSON.parse(fs.readFileSync(brokenFinds, "utf8")).some((find) => find.kind === "GitHub token" && find.place === `the kept copy ${keptRelease}`));
  assert.ok(brokenRun.log.includes(`${keptRelease}: line `));
  assert.ok(!brokenRun.log.includes("Acme Corp") && !brokenRun.log.includes(TOKEN));
});

test("a bracket placeholder is no secret, and two files for one PR at other paths are an error", () => {
  for (const text of ["Server=x;Password=[your-password];", "Pwd=[PASSWORD]", "AccountKey=[key](http://x.example.com)", ["Coo", "kie: sid=[session-id]"].join("")]) {
    assert.deepEqual(findSensitive(text), [], text);
  }
  // A real value that only ends with a bracket, or that stands in brackets itself, is a find.
  for (const parts of [["Account", "Key=abcdEFGH1234abcd==[1]"], ["Coo", "kie: sid=abcd1234==[link](http://x.example.com)"], ["Pw", "d=[S3cretValue]"]]) {
    assert.equal(findSensitive(parts.join("")).length, 1, parts.join(""));
  }
  // A header with several cookies: a short first value does not hide a long one after it, and
  // a placeholder after a short value is still no secret.
  const header = ["Coo", "kie: theme=light; session=abcDEF0123456789"].join("");
  assert.deepEqual(findSensitive(`see ${header} now`).map((find) => [find.kind, find.value]), [["cookie", header]]);
  assert.deepEqual(findSensitive(["Coo", "kie: theme=light; sid=[session-id]"].join("")), []);
  // A placeholder, a removal marker or another secret before a secret: the whole header is
  // the find, so no value of it stays after the replacement.
  for (const first of ["sid=[session-id]", "id=[removed: private term]", "id=[my id]", "a=abcDEF0123456789"]) {
    const several = ["Coo", `kie: ${first}; session=zyxWVU9876543210`].join("");
    const found = findSensitive(`${several} end`);
    assert.deepEqual(found.map((find) => [find.kind, find.value]), [["cookie", several]], first);
    assert.equal(redact(`${several} end`, found), "[removed: cookie] end");
  }
  // A pair with no value, a space before `;` and a value in quotes do not end the header.
  for (const rest of ["theme=light; flag; session=abcDEF0123456789", "theme=light ; session=abcDEF0123456789", 'a=1; session="abc DEF0123456789"']) {
    const odd = ["Coo", `kie: ${rest}`].join("");
    assert.deepEqual(findSensitive(odd).map((find) => [find.kind, find.value]), [["cookie", odd]], rest);
  }
  // The header stays on its line: a `name=value` at the start of the next line is no cookie.
  assert.deepEqual(findSensitive(["Coo", "kie: theme=light;\nTIMEOUT_SECONDS=1234567890 rest"].join("")), []);
  // In a Set-Cookie header the attributes of the cookie are no secret, and a second cookie
  // after a comma is looked at.
  assert.deepEqual(findSensitive(["Set-Coo", "kie: lang=en; Domain=www.example.com; Max-Age=31536000; HttpOnly"].join("")), []);
  assert.equal(findSensitive(["Set-Coo", "kie: lang=en; Path=/, session=abcDEF0123456789; HttpOnly"].join("")).length, 1);
  assert.equal(findSensitive(["Set-Coo", "kie: lang=en; Path=/,session=abcDEF0123456789; HttpOnly"].join("")).length, 1);
  // More forms that hold a real value: a comma or a `;` in a value, a date or a name with
  // spaces before the cookie, the value on the next line, a cookie with the name of an
  // attribute, and a value after a removal marker.
  for (const parts of [
    ["Coo", "kie: auth=user,5f4dcc3b5aa765d61d8327deb882cf99"],
    ["Coo", 'kie: session="abc,DEF;0123456"'],
    ["Set-Coo", "kie: lang=en; Expires=Wed, 21 Oct 2026 07:28:00 GMT, session=abcDEF0123456789"],
    ["Coo", "kie: name=John Smith; session=abcDEF0123456789"],
    ["Coo", "kie: \n  session=abcDEF0123456789"],
    ["Coo", "kie:\nsession=abcDEF0123456789"],
    ["Coo", 'kie: "session"="abcDEF0123456789"'],
    // The quotes count, as they did before the header was read as a whole.
    ["Coo", 'kie: sid="abcDEF0"'],
    ["Set-Coo", "kie: Path=abcDEF0123456789secret"],
    ["Coo", "kie: k=[removed: private term]abcDEF0123456789"]
  ]) {
    const line = parts.join("");
    const found = findSensitive(line);
    assert.deepEqual(found.map((find) => find.kind), ["cookie"], line);
    assert.ok(!/abcDEF|5f4dcc|0123456/.test(redact(line, found)), line);
  }

  // A marker file that cannot be read: nothing is deleted on a guess.
  const damaged = makeRoot();
  assert.equal(runExport(damaged, ONE()).code, 0);
  fs.writeFileSync(path.join(damaged, "docs/history/.all-pending-files-are-complete"), "[\"docs/hist");
  const unread = runExport(damaged, ONE());
  assert.equal(unread.code, 2);
  assert.match(unread.log, /cannot read docs\/history\/\.all-pending-files-are-complete/);
  assert.ok(exists(damaged, ENTRY));
  fs.rmSync(path.join(damaged, "docs/history/.all-pending-files-are-complete"));

  // A kept release copy with no tag line gives a clear message.
  assert.equal(runExport(damaged, { ...ONE(), releases: [release("v1.0")] }).code, 0);
  const noTagFile = "docs/history/github/2026/11/release-v1.0.md";
  fs.writeFileSync(path.join(damaged, noTagFile), read(damaged, noTagFile).replace(/^tag: .*\n/m, ""));
  const noTag = runExport(damaged, ONE());
  assert.equal(noTag.code, 2);
  assert.match(noTag.log, /release-v1\.0\.md: the top block of a release has no `tag`/);

  const root = makeRoot();
  const state = ONE();
  assert.equal(runExport(root, state).code, 0);
  const copy = "docs/history/2026/11/ticket-044.md";
  fs.writeFileSync(path.join(root, copy), setField(read(root, ENTRY), "Left open", "Another text."));
  state.pulls[0].title = "[#7] Change for another ticket";
  const result = runExport(root, state);
  assert.equal(result.code, 2);
  assert.match(result.log, new RegExp(`${ENTRY} and ${copy}: both are an entry of PR #2; keep one and delete the other`));
  assert.ok(exists(root, ENTRY) && exists(root, copy));

  // A file at the target path that names a PR with no entry in this build is not replaced.
  const other = makeRoot();
  const one = ONE();
  assert.equal(runExport(other, one).code, 0);
  const stray = setField(read(other, ENTRY), "Left open", "Text of a PR that is not merged.").replace("- PR: [#2]", "- PR: [#77]");
  fs.writeFileSync(path.join(other, ENTRY), stray);
  const refused = runExport(other, one);
  assert.equal(refused.code, 2);
  assert.match(refused.log, new RegExp(`${ENTRY}: the entry of PR #77 is in the way of the entry of PR #2`));
  assert.equal(read(other, ENTRY), stray);
});

test("of two PRs that set the same version, the newest run table counts; two entries of one PR with other text stop the build", () => {
  const root = makeRoot();
  const state = {
    issues: [issue(1), issue(3)],
    pulls: [pull(2), pull(4, { merge_commit_sha: SHA("c"), merged_at: "2026-11-06T10:00:00Z" })],
    versions: { [SHA("a")]: "0.3.0", [SHA("c")]: "0.3.0", [`${SHA("c")}^`]: "0.2.9" },
    comments: [
      comment(2, { id: 1, created_at: "2026-11-04T08:00:00Z", body: "Release run v0.3.0\n\n| 1 | fail |" }),
      comment(4, { id: 2, created_at: "2026-11-07T08:00:00Z", body: "Release run v0.3.0\n\n| 1 | pass |" })
    ]
  };
  assert.equal(runExport(root, state).code, 0);
  const runEntry = read(root, "docs/history/2026/11/release-run-v0.3.0.md");
  assert.equal(parseTop(runEntry).pr, 4);
  assert.match(runEntry, /\| 1 \| pass \|/);
  assert.deepEqual(check(root), []);

  // A copy of the entry with the same hand-written text is removed (a move that stopped); a
  // copy with other text stops the build, and both files stay.
  const copy = "docs/history/2026/11/ticket-044.md";
  fs.writeFileSync(path.join(root, copy), read(root, ENTRY));
  build(root);
  assert.ok(!exists(root, copy));
  fs.writeFileSync(path.join(root, copy), setField(read(root, ENTRY), "Left open", "Other text."));
  assert.throws(() => build(root), /ticket-001\.md and .*ticket-044\.md: both are an entry of PR #2 with other text/);
  assert.ok(exists(root, copy) && exists(root, ENTRY));

  // An entry that lost its PR line is refused where it is: with no other file for its PR, and
  // when its PR would move to another path. Its text is never taken for a fresh entry.
  fs.rmSync(path.join(root, copy));
  const whole = read(root, ENTRY);
  fs.writeFileSync(path.join(root, ENTRY), setField(whole, "Left open", "A fact.").replace(/^- PR: .*\n/m, ""));
  const message = new RegExp(`${ENTRY}: an entry with no \`- PR: \\[#n\\]\` line`);
  assert.throws(() => build(root), message);
  const movedState = { ...state, pulls: [pull(2, { title: "Change 1, with no ticket number" }), state.pulls[1]] };
  const refusedMove = runExport(root, movedState);
  assert.equal(refusedMove.code, 2);
  assert.match(refusedMove.log, message);
  assert.ok(!exists(root, "docs/history/2026/11/pr-002.md"));
  assert.match(read(root, ENTRY), /A fact\./);
  fs.writeFileSync(path.join(root, ENTRY), whole);
  assert.equal(runExport(root, state).code, 0);
  fs.writeFileSync(path.join(root, copy), setField(read(root, ENTRY), "Left open", "Other text."));

  // A line inside a top block that is no `key: value` line is scanned with the word list too,
  // and the scan command reads a top block as check does.
  const note = path.join(makeTempDir(), "note.md");
  const home = ["C:", "Users", "janedoe", "x"].join("\\");
  // The file has Windows line ends, as a checkout on Windows can have.
  fs.writeFileSync(note, `---\nkind: "issue"\nAuthor: Acme\ntitle: ${JSON.stringify(`see ${home}`)}\n---\ntext\n`.replace(/\n/g, "\r\n"));
  const words = path.join(makeTempDir(), "terms.txt");
  fs.writeFileSync(words, "acme\nkind\n");
  const scanned = run(process.execPath, [SCRIPT, "scan", "--terms", words, note], { cwd: makeTempDir(), timeout: 30_000 });
  assert.equal(scanned.status, 1);
  assert.deepEqual(scanned.stdout.trim().split(/\r?\n/), [`${note}:3: private term`, `${note}:4: home folder path`]);

  // In a block that this script wrote, a line with another key was added by a person: it is
  // scanned whole, with its key name; a value that is an object is scanned too.
  const added = path.join(makeTempDir(), "added.md");
  fs.writeFileSync(
    added,
    [
      "---",
      'kind: "issue"',
      ["pass", 'word: "Hunter2abc123xyz"'].join(""),
      `title: ${JSON.stringify({ mail: EMAIL })}`,
      // The JSON form doubles each backslash, so the decoded text is scanned too.
      `note: ${JSON.stringify(home)}`,
      // An object under one of this script's keys: the name inside it is part of the find.
      `labels: ${JSON.stringify([{ [["pass", "word"].join("")]: "Hunter2abc123xyz" }])}`,
      "---",
      "text",
      ""
    ].join("\n")
  );
  const addedScan = run(process.execPath, [SCRIPT, "scan", added], { cwd: makeTempDir(), timeout: 30_000 });
  assert.equal(addedScan.status, 1);
  assert.deepEqual(addedScan.stdout.trim().split(/\r?\n/), [
    `${added}:3: password or key value`,
    `${added}:4: email address`,
    `${added}:5: home folder path`,
    `${added}:6: password or key value`
  ]);

  // Each key that the export writes in a top block is one of the script's own keys.
  for (const file of tree(root).filter((name) => read(root, name).startsWith("---\n"))) {
    Object.keys(parseTop(read(root, file))).forEach((key) => assert.ok(OWN_KEYS.has(key), `${file}: ${key}`));
  }

  // A release run entry outside a month folder is an error, not a new folder, and check names
  // the file once.
  const stray = "docs/history/release-run-v9.9.9.md";
  fs.writeFileSync(path.join(root, stray), read(root, "docs/history/2026/11/release-run-v0.3.0.md"));
  assert.deepEqual(
    check(root).filter((problem) => problem.startsWith(`${stray}:`)),
    [`${stray}: a release run entry that is not in a YYYY/MM folder of docs/history`]
  );
  fs.rmSync(path.join(root, stray));

  // A failed git call for the changed paths gives exit 2.
  fs.rmSync(path.join(root, copy));
  const failed = runExport(root, { ...state, fail: (tool, args) => tool === "git" && args[0] === "diff" }, { exportBase: "origin/main" });
  assert.equal(failed.code, 2);
  assert.match(failed.log, /git failed \(the changed paths for --export-base\)/);
});

test("an export that stops at a rename is finished by the build command, old paths too", () => {
  const root = makeRoot();
  const state = ONE();
  state.comments = [comment(2, { id: 1, body: "Release run v0.2.0\n\n| 1 | fail |" })];
  state.versions = { [SHA("a")]: "0.2.0" };
  assert.equal(runExport(root, state).code, 0);
  const oldRun = "docs/history/2026/11/release-run-v0.2.0.md";
  // A second PR, merged in another month, sets the same version again and has a newer table:
  // the run entry of the version moves. The rename of one PR copy fails.
  state.issues.push(issue(3));
  state.pulls.push(pull(4, { merge_commit_sha: SHA("c"), merged_at: "2026-12-02T10:00:00Z" }));
  state.versions = { [SHA("a")]: "0.2.0", [SHA("c")]: "0.2.0", [`${SHA("c")}^`]: "0.1.9" };
  state.comments.push(comment(4, { id: 2, created_at: "2026-12-03T08:00:00Z", body: "Release run v0.2.0\n\n| 1 | pass |" }));
  const stopped = runExport(root, state, {
    rename: (from, to) => {
      if (to.endsWith("pull-004.md")) {
        throw new Error("the file is locked");
      }
      fs.renameSync(from, to);
    }
  });
  assert.equal(stopped.code, 2);
  assert.ok(exists(root, oldRun));
  build(root);
  assert.ok(!exists(root, oldRun));
  assert.match(read(root, "docs/history/2026/12/release-run-v0.2.0.md"), /\| 1 \| pass \|/);
  assert.ok(!tree(root).some((file) => /\.pending$|all-pending/.test(file)));
  assert.deepEqual(check(root), []);

  // A half-written README leftover in docs/decisions is removed too.
  fs.writeFileSync(path.join(root, "docs/decisions/README.md.pending.partial"), "half");
  build(root);
  assert.ok(!exists(root, "docs/decisions/README.md.pending.partial"));
});

test("an entry that moves onto the path of another entry keeps its own text, and so does the other", () => {
  const root = makeRoot();
  const state = ONE();
  state.pulls.push(pull(5, { ticket: 1, title: "[#1] Second change", merged_at: "2026-11-05T10:00:00Z", merge_commit_sha: SHA("c") }));
  assert.equal(runExport(root, state).code, 0);
  const second = "docs/history/2026/11/pr-005.md";
  const moved = "docs/history/2026/11/pr-002.md";
  const baseFirst = setField(read(root, ENTRY), "Left open", "A fact of PR 2.");
  const baseSecond = setField(read(root, second), "Left open", "A fact of PR 5.");
  fs.writeFileSync(path.join(root, ENTRY), baseFirst);
  fs.writeFileSync(path.join(root, second), baseSecond);

  // PR #2 loses its ticket number: it moves to pr-002.md, and PR #5 takes ticket-001.md.
  state.pulls[0].title = "Change 1, with no ticket number";
  const result = runExport(
    root,
    { ...state, base: { [ENTRY]: baseFirst, [second]: baseSecond }, changed: [ENTRY, second, moved] },
    { exportBase: "origin/main" }
  );
  assert.equal(result.code, 0, result.log);
  assert.equal(parseEntry(read(root, moved)).fields["Left open"], "A fact of PR 2.");
  assert.equal(parseEntry(read(root, ENTRY)).fields["Left open"], "A fact of PR 5.");
  assert.match(read(root, ENTRY), /- PR: \[#5\]/);
  assert.ok(!exists(root, second));

  // A new PR that takes a path whose file names another PR does not get that PR's text.
  const other = makeRoot();
  const first = ONE();
  assert.equal(runExport(other, first).code, 0);
  fs.writeFileSync(path.join(other, ENTRY), setField(read(other, ENTRY), "Left open", "A fact of PR 2."));
  first.pulls[0].title = "[#7] Change for another ticket";
  first.pulls.push(pull(9, { ticket: 1, merged_at: "2026-11-06T10:00:00Z", merge_commit_sha: SHA("e") }));
  assert.equal(runExport(other, first).code, 0);
  assert.equal(parseEntry(read(other, "docs/history/2026/11/ticket-007.md")).fields["Left open"], "A fact of PR 2.");
  assert.notEqual(parseEntry(read(other, ENTRY)).fields["Left open"], "A fact of PR 2.");

  // The same swap with a write that fails between the two entries: both old files stay whole.
  const swap = makeRoot();
  const pair = ONE();
  pair.pulls.push(pull(5, { ticket: 3, title: "[#3] Second change", merged_at: "2026-11-05T10:00:00Z", merge_commit_sha: SHA("c") }));
  assert.equal(runExport(swap, pair).code, 0);
  const swapped = "docs/history/2026/11/ticket-003.md";
  fs.writeFileSync(path.join(swap, ENTRY), setField(read(swap, ENTRY), "Left open", "A fact of PR 2."));
  fs.writeFileSync(path.join(swap, swapped), setField(read(swap, swapped), "Left open", "A fact of PR 5."));
  const before = snapshot(swap);
  pair.pulls[0].title = "[#3] Change 1, now for ticket 3";
  pair.pulls[1].title = "[#1] Second change, now for ticket 1";
  let entryWrites = 0;
  const stopped = runExport(swap, pair, {
    write: (full, text) => {
      if (/ticket-00[13]\.md/.test(full) && (entryWrites += 1) === 2) {
        throw new Error("disk full");
      }
      defaultWrite(full, text);
    }
  });
  assert.equal(stopped.code, 2);
  assert.equal(read(swap, ENTRY), before[ENTRY]);
  assert.equal(read(swap, swapped), before[swapped]);
  assert.equal(runExport(swap, pair).code, 0);
  assert.equal(parseEntry(read(swap, swapped)).fields["Left open"], "A fact of PR 2.");
  assert.equal(parseEntry(read(swap, ENTRY)).fields["Left open"], "A fact of PR 5.");

  // The swap back, with a rename that fails after the first entry has its new text: the other
  // entry's new text stays beside its target, and the next run finishes the work.
  const swappedState = snapshot(swap);
  pair.pulls[0].title = "[#1] Change 1";
  pair.pulls[1].title = "[#3] Second change";
  let entryRenames = 0;
  const halfway = runExport(swap, pair, {
    rename: (from, to) => {
      if (/ticket-00[13]\.md$/.test(to) && (entryRenames += 1) === 2) {
        throw new Error("the file is locked");
      }
      fs.renameSync(from, to);
    }
  });
  assert.equal(halfway.code, 2);
  assert.match(halfway.log, /Run the command again to finish/);
  assert.ok(tree(swap).some((file) => file.endsWith(".pending")));
  assert.equal(runExport(swap, pair).code, 0);
  assert.equal(parseEntry(read(swap, ENTRY)).fields["Left open"], "A fact of PR 2.");
  assert.equal(parseEntry(read(swap, swapped)).fields["Left open"], "A fact of PR 5.");
  assert.ok(!tree(swap).some((file) => /\.pending$|all-pending/.test(file)));
  assert.deepEqual(check(swap), []);
  // Put the swapped state back for the checks below.
  pair.pulls[0].title = "[#3] Change 1, now for ticket 3";
  pair.pulls[1].title = "[#1] Second change, now for ticket 1";
  assert.equal(runExport(swap, pair).code, 0);
  assert.deepEqual(snapshot(swap), swappedState);

  // A file that is left from a run that was killed is removed by the next run. A person's own
  // draft in docs/decisions is not.
  fs.writeFileSync(path.join(swap, `${ENTRY}.pending`), "half");
  fs.writeFileSync(path.join(swap, `${RAW_ISSUE}.partial`), "---\nkind");
  fs.writeFileSync(path.join(swap, "docs/decisions/0009-draft.md.pending"), "# a draft\n");
  assert.equal(runExport(swap, pair).code, 0);
  assert.deepEqual(tree(swap).filter((file) => /\.(partial|pending)$/.test(file)), ["docs/decisions/0009-draft.md.pending"]);
  fs.rmSync(path.join(swap, "docs/decisions/0009-draft.md.pending"));

  // An entry of the base whose file now holds the entry of another PR is reported.
  const taken = check(swap, {
    exportBase: "branch-start",
    changedPaths: () => [ENTRY],
    gitShow: (ref, file) => (file === ENTRY ? before[ENTRY].replace("- PR: [#2]", "- PR: [#77]") : null)
  });
  assert.ok(taken.includes(`${ENTRY}: the entry of PR #77 is gone, and its file holds another entry`));

  // A file with no PR line at the path that a moving entry needs is not replaced in silence.
  const blocked = makeRoot();
  const one = ONE();
  assert.equal(runExport(blocked, one).code, 0);
  one.pulls[0].title = "Change 1, with no ticket number";
  const target = path.join(blocked, "docs/history/2026/11/pr-002.md");
  fs.writeFileSync(target, read(blocked, ENTRY).replace(/^- PR: .*\n/m, ""));
  const refused = runExport(blocked, one);
  assert.equal(refused.code, 2);
  assert.match(refused.log, /pr-002\.md: an entry with no `- PR: \[#n\]` line/);

  // A broken entry that would move is reported under the path where it is.
  const broken = makeRoot();
  const third = ONE();
  assert.equal(runExport(broken, third).code, 0);
  fs.writeFileSync(path.join(broken, ENTRY), read(broken, ENTRY).replace(FIELDS_MARK, ""));
  third.pulls[0].title = "Change 1, with no ticket number";
  const failed = runExport(broken, third);
  assert.equal(failed.code, 2);
  assert.match(failed.log, new RegExp(`^${ENTRY}: a marker line is missing$`, "m"));
});

test("the build and check commands work from the command line, and an option file that git ignores is allowed", () => {
  const root = makeRoot();
  assert.equal(runExport(root, ONE()).code, 0);
  initGitRepo(root);
  fs.writeFileSync(path.join(root, ".gitignore"), "local/\n");
  fs.mkdirSync(path.join(root, "local"));
  fs.writeFileSync(path.join(root, "local", "terms.txt"), "Issue 1\n");
  fs.writeFileSync(path.join(root, "terms.txt"), "Issue 1\n");
  const cli = (...args) => run(process.execPath, [SCRIPT, ...args], { cwd: root, timeout: 60_000 });

  assert.equal(cli("check").status, 0);
  assert.equal(cli("build").status, 0);
  const withTerms = cli("check", "--terms", path.join("local", "terms.txt"));
  assert.equal(withTerms.status, 1);
  assert.match(withTerms.stderr, /issue-001\.md:\d+: private term/);
  assert.equal(cli("check", "--terms", "terms.txt").status, 2); // inside the repo and not ignored

  fs.appendFileSync(path.join(root, "docs/history/open.md"), "extra\n");
  const stale = cli("check");
  assert.equal(stale.status, 1);
  assert.match(stale.stderr, /open\.md: stale/);
  assert.equal(cli("build").status, 0);
  assert.equal(cli("check").status, 0);
  assert.equal(cli("build", "extra").status, 2);
});

// The names and values of the samples are joined at run time, so a scan of this file finds nothing.
const PASS = ["pass", "word"].join("");
const API_KEY = ["api", "key"].join("_");
const SECRET = ["sec", "ret"].join("");
const PWD = ["Pw", "d="].join("");
const BEARER = ["Bear", "er "].join("");
const AUTH = ["Author", "ization"].join("");
const VALUE = ["Zx81kq00", "aa11Bv72"].join("");
const KEY_KIND = "password or key value";
const kindsOf = (text, terms) => findSensitive(text, terms).map((find) => find.kind);
const redacted = (text, terms) => redact(text, findSensitive(text, terms));
const utf16 = (text) => Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from(text, "utf16le")]);
const utf16be = (text) => utf16(text).swap16();

test("a key name with a part before it, a quoted value with spaces and other wide forms are replaced whole", () => {
  const home = (separator) => ["C:", "Users", "janedoe"].join(separator);
  const cases = [
    [KEY_KIND, `${API_KEY.toUpperCase()}=${VALUE}`, "MY_PROVIDER_"],
    [KEY_KIND, `${PASS.toUpperCase()}=${VALUE}`, "DB_"],
    [KEY_KIND, `NPM_${["TOK", "EN"].join("")}=${VALUE}`],
    [KEY_KIND, `${["bearer", "token"].join("_")}=${VALUE}`],
    [KEY_KIND, `${SECRET}_key = "${VALUE}"`],
    [KEY_KIND, `${SECRET}_access_key = ${VALUE}/${VALUE}`, "aws_"],
    [KEY_KIND, `${PASS} = "correct horse battery"`],
    [KEY_KIND, `${PASS} = 'correct horse battery'`],
    [KEY_KIND, `${PASS}": "my ${VALUE} here"`, '"'],
    [KEY_KIND, `${PASS}="correct \\"horse\\" battery"`],
    [KEY_KIND, `${PASS}="correct horse\\\\"`], // two backslashes: the quote closes the value
    [KEY_KIND, `${API_KEY}=ab$cd,ef{gh}(i)j`],
    [KEY_KIND, `${API_KEY}=${"Ab1x9".repeat(2_400)}`],
    [KEY_KIND, `API_${["TOK", "EN"].join("")}=12|${VALUE}`],
    [KEY_KIND, `SERVICE_${["TOK", "EN"].join("")}=ab$${VALUE}`],
    [KEY_KIND, `${PASS}="\${NAME}-and-more-text"`],
    [KEY_KIND, `${PASS}="\${NAME:-correct-horse}"`], // the default of a template can be a real value
    [KEY_KIND, `${PASS}: "Zx81!kq00@aa11#Bv72 is old"`],
    [KEY_KIND, `${PASS}: "Zx81!kq00@aa11#Bv72 "`],
    [KEY_KIND, `${PASS}=".Zx81kq00aa11(Bv72cd"`],
    [KEY_KIND, `${PASS}: ".Zx81kq00aa11(Bv72cd"`],
    // The quote before the name closes another value.
    [KEY_KIND, `${PASS}="correct horse battery"`, 'user="bob" '],
    [KEY_KIND, `${PASS}="correct horse battery"`, 'a="" '],
    [KEY_KIND, `${PASS}="correct horse battery"`, 'key1="YWJjZA==" '],
    [KEY_KIND, `${PASS}="correct horse battery"`, 'sep=",", '],
    ["connection string", `${PWD}ab$cd{ef}gh`],
    ["connection string", `${PWD}$ab-cd-ef-gh`],
    ["connection string", `${PWD}\${NAME}-and-more`],
    ["connection string", `${PWD}{${VALUE}}`],
    ["connection string", `${PWD}$ecretPass123`],
    [KEY_KIND, `${PASS}="$ecretPass123"`],
    [KEY_KIND, `${PASS}="{${VALUE}}"`],
    [KEY_KIND, `${SECRET}: "it is ${VALUE}, for now"`],
    ...["()", "[]", "''", "``"].map(([open, close]) => [KEY_KIND, `${SECRET}: "it is ${open}${VALUE}${close} now"`]),
    [KEY_KIND, `${SECRET}: "it is (\\"${VALUE}\\") now"`],
    ["bearer token", `${AUTH}: ${BEARER}${VALUE}`],
    ["bearer token", `${AUTH.toUpperCase()}: ${BEARER.toUpperCase()}${VALUE}==`],
    ["bearer token", `${AUTH}": "${BEARER}${VALUE}`, '"'],
    ["bearer token", `${AUTH.toLowerCase()} = '${BEARER.toLowerCase()}${VALUE}`],
    ["bearer token", `${AUTH}\\": \\"${BEARER}${VALUE}`, '\\"'], // JSON inside JSON
    ["bearer token", `${AUTH}", "${BEARER}${VALUE}`, 'h.set("'],
    ["bearer token", `${AUTH}":["${BEARER}${VALUE}`, '{"'],
    ["bearer token", `${AUTH}:** ${BEARER}${VALUE}`, "**"],
    ["bearer token", `${AUTH}\`: \`${BEARER}${VALUE}`, "`"],
    ["bearer token", `${AUTH}: ${BEARER}${"ABCD".repeat(5)}`],
    ["bearer token", `${AUTH}: ${BEARER}${"ABCD_".repeat(5)}`],
    ["home folder path", home("\\\\")],
    ["home folder path", home("\\\\\\\\")],
    ["home folder path", home("//")],
    ["home folder path", ["", "home", "janedoe"].join("//")],
    ["home folder path", ["", "home", "janedoe"].join("\\\\")],
    ["home folder path", ["//", "home", "janedoe"].join("/"), "file:"],
    ["home folder path", ["", "home", "janedoe"].join("/"), "foo/"],
    ["home folder path", ["", "home", "janedoe"].join("/"), "x\\"],
    ["email address", ["jane.doe", "github.com"].join("@")]
  ];
  for (const [kind, text, prefix = ""] of cases) {
    const cleaned = redacted(`before ${prefix}${text} after`);
    assert.equal(cleaned, `before ${prefix}[removed: ${kind}] after`, text);
    assert.deepEqual(findSensitive(cleaned), [], text);
  }
});

test("a quoted value with no closing quote is read as an unquoted one", () => {
  for (const quote of ['"', "'"]) {
    const cut = `${PASS} = ${quote}${VALUE} and\nmore`;
    assert.equal(redacted(cut), `[removed: ${KEY_KIND}] and\nmore`);
    // An odd number of backslashes: the last quote is part of the value and closes nothing.
    assert.equal(redacted(`${PASS} = ${quote}${VALUE}\\${quote}`), `[removed: ${KEY_KIND}]${quote}`);
  }
});

test("a value longer than the limit of its pattern is replaced to its end", () => {
  const long = "Ab1!".repeat(17_000);
  assert.equal(redacted(`Server=x;${PWD}${long};Port=1`), "Server=x;[removed: connection string];Port=1");
  // The template ends where the text that `allowed` reads is cut.
  assert.equal(redacted(`${PWD}{${"a".repeat(2_998)}}${VALUE};Port=1`), "[removed: connection string];Port=1");
  assert.equal(redacted(`${API_KEY}=${long}, then`), `[removed: ${KEY_KIND}], then`);
  // The outer value is let pass, and the inner one is a find.
  assert.equal(redacted(`${SECRET}: see(${API_KEY}=${long}, then`), `${SECRET}: see([removed: ${KEY_KIND}], then`);
  // A quoted value is complete at its closing quote.
  assert.equal(redacted(`${API_KEY}="${long}",then`), `[removed: ${KEY_KIND}],then`);
});

test("templates, placeholders, prose and GitHub's own addresses are no find", () => {
  const templates = ["${NAME_OF_IT}", "$NAME_OF_IT", "$(get-the-value)", "{{ the_value }}", "${{ the.value }}", "[your-value-here]"];
  for (const text of [
    ...[...templates, "<your value here>", "[your value here]"].map((value) => `${PASS} = "${value}"`),
    ...[...templates, "{the_value}", "$env:NAME_OF_IT", "$(get the value)"].map((value) => `Server=x;${PWD}${value};Port=1`),
    ...["${NAME_OF_IT}", "$NAME_OF_IT", "{the_value}"].flatMap((value) => [`Use ${PWD}${value}.`, `(${PWD}${value}), then`]),
    `${PASS} = "short"`,
    `the ${SECRET}: "removing the text" does not make it safe`,
    `const next_token = parser.read(input, 0);`,
    "next_token = parser.read(input, 0)",
    "next_token = parser.read(input,0)",
    `const ${SECRET} = crypto.randomBytes(32).toString("hex");`,
    `${SECRET}: createHash("sha256")`,
    "client_token=uuid.uuid4(16).hex",
    "list(next_token=resp.next_token)",
    "pad_token=tokenizer.eos_token",
    "const next_token=resp.next_token,timeout=30000;",
    "const next_token=resp.next_token,$timeout=30000;",
    "const next_token=resp.next_token, timeout=30000;",
    "const pad_token=tokenizer.eos_token,max_length=2048;",
    "const pad_token=tokenizer.eos_token, max_length=2048;",
    "csrf_token=get_csrf_token()",
    `the ${SECRET}: "was rotated on 2026-11-15T10:00:00Z by the owner"`,
    `"${SECRET}": "see tests/history-2026.test.mjs for it"`,
    ...["C:\\docs\\history-2026-11-15", "(2026-11-15T10)", "[bugfix-70-find-more]"].map((word) => `${SECRET}: "see ${word} for it"`),
    `${API_KEY}: "\${API_KEY_V2} comes from the env"`,
    ...[
      "<your-api-key-v2> goes here", "step1,step2,step3 are done", "`history-2026.mjs` has it",
      "(2026-11-15T10) is the date", "[bugfix-70-find-more] is it"
    ].map((value) => `${SECRET}: "${value}"`),
    // A string that ends after the `=` or `:` of a key name.
    `"${PASS}=".repeat(9)`,
    `"${PASS}=".repeat(2) + "x"`,
    `For \`"${PASS}=".repeat(7222)\`, thousands of matches`,
    `'${API_KEY}='.concat(value1234567890)`,
    `"${SECRET}:".concat(value1234567890)`,
    `"${PASS}=" + name + "suffix"`,
    `'${PASS}=' + name + 'suffix'`,
    `"${PASS}="+name1 + "b"`,
    `"${SECRET}=", other, "more")`,
    `"${SECRET}: " + other1234567890 + "more"`,
    `"${PASS}="; const x = "y"`,
    `x.includes("${PASS}=") && y.includes("b")`,
    `(x("${PASS}=")||line.includes("b"))`,
    `a === "${PASS}=" ? other : "x"`,
    `input === "${PASS}=" || input === "${["pass", "wd"].join("")}="`,
    `{ a: "${PASS}=" }, { b: "x" }`,
    `echo "${PASS}=" | grep -v "x"`,
    `f("${PASS}=", other,"b")`,
    `"${PASS}=".length + other + "b"`,
    `log("the ${PASS}=" + name + "suffix")`,
    `x["${PASS}="] = another["b"]`,
    `f"${PASS}=" + name + "suffix"`,
    `$"${PASS}=" + name + "suffix"`,
    `"${PASS}='" + name + "'"`,
    `'don\\'t ${PASS}=' + name + 'suffix'`,
    `"say \\"x\\" ${PASS}=" + name + "suffix"`,
    `"${"word ".repeat(26)}${PASS}=" + name + "suffix"`,
    `a == "${PASS}=" and b == "x"`,
    redacted(`"user ${["ab", "cd.io"].join("@")} ${PASS}=" + name + "suffix"`),
    `${PWD}\${databasePassword1};`,
    `${PWD}$env:databasePassword1;`,
    `${AUTH}:\n${BEARER}${VALUE}`,
    ["src", "home", "Button.tsx"].join("\\\\"),
    `${AUTH}: ${BEARER}YOUR_ACCESS_TOKEN`,
    `${AUTH}: ${BEARER}PUT_YOUR_KEY_HERE`,
    `${AUTH}: ${BEARER}\${ACCESS_TOKEN_OF_IT}`,
    `the ${BEARER}${VALUE} of the message`,
    ...["noreply", "git", "action", "actions"].map((name) => `${name}@github.com`),
    "1+someone@users.noreply.github.com",
    "C:\\\\Users\\\\runner\\\\work"
  ]) {
    assert.deepEqual(findSensitive(text), [], text);
  }
  // Only the exact names are GitHub's own.
  assert.deepEqual(kindsOf(["my-noreply", "github.com"].join("@")), ["email address"]);
});

test("an unquoted key value ends at a semicolon, and a template with text after its marker is a find", () => {
  const server = `Server=example.org;${PASS}=`;
  assert.equal(redacted(`${server}abcdefgh;Database=app`), "Server=example.org;[removed: connection string];Database=app");
  assert.equal(redacted(`${API_KEY}=abcdefgh;Database=app`), `[removed: ${KEY_KIND}];Database=app`);
  const template = `${PWD}\${CONFIG_NAME}[removed: private term]`;
  assert.deepEqual(kindsOf(`${template}literal987654`), ["connection string"]);
  assert.deepEqual(kindsOf(`${PWD}\${CONFIG_[removed: private term]};Port=1`), []);
});

test("a value does not hide another key in it", () => {
  const cases = [
    // The outer value is let pass, and the inner one is a find.
    [`${PWD}$(${PWD}${VALUE}; run)`, `${PWD}$([removed: connection string]; run)`],
    [`${SECRET}: "use ${API_KEY}=abcdefghijkl for tests"`, `${SECRET}: "use [removed: ${KEY_KIND}] for tests"`],
    // The outer value ends at the opening quote of the inner one.
    [`${SECRET}="see ${API_KEY}="${VALUE}`, `[removed: ${KEY_KIND}]`],
    [`${SECRET}: "see ${API_KEY}="${VALUE}`, `${SECRET}: "see [removed: ${KEY_KIND}]`],
    // The value of the inner key goes on after the end of an unquoted outer value.
    [`${PASS}=abcdefgh,${API_KEY}="correct horse battery"`, `[removed: connection string]`],
    [`${PASS}=hunter22xx,${SECRET}: ${VALUE}`, `[removed: connection string]`],
    // A string that ends after the name, with a value or another key after it.
    [`"${PASS}="${VALUE}"`, `"[removed: ${KEY_KIND}]`],
    [`cmd /c "app --${PASS}="hunter2 ${VALUE}""`, `cmd /c "app --[removed: ${KEY_KIND}]"`],
    [`f("${PASS}=", ${API_KEY}=${VALUE}, "x")`, `f("${PASS}=", [removed: ${KEY_KIND}], "x")`],
    // A second assignment after a comma, and after an escaped quote.
    [`next_token=x,${API_KEY}=${VALUE}`, `next_token=x,[removed: ${KEY_KIND}]`],
    [`${SECRET}: "a \\" ${API_KEY}="${VALUE}" end`, `${SECRET}: "a \\" [removed: ${KEY_KIND}] end`]
  ];
  for (const [text, cleaned] of cases) {
    assert.equal(redacted(text), cleaned);
    assert.deepEqual(findSensitive(cleaned), [], cleaned);
  }
});

test("the markers of the script are no find, for a listed word or as a value", () => {
  const marked = "[removed: home folder path] and [left out: 1200 characters of encoded text]";
  assert.deepEqual(findSensitive(marked, ["home", "encoded", "1200"]), []);
  assert.equal(redacted(`home ${marked} home`, ["home"]), `[removed: private term] ${marked} [removed: private term]`);
  assert.deepEqual(kindsOf("[removed: home town]", ["home"]), ["private term"]); // not a kind of the script
  assert.deepEqual(kindsOf(marked, ["path] and"]), ["private term"]); // only partly in the marker

  assert.deepEqual(findSensitive(`${PASS} = "a [removed: private term] b"`), []);
  assert.deepEqual(kindsOf(`${PASS} = "[removed: not a kind]"`), [KEY_KIND]);
  assert.equal(redacted(`${API_KEY}=${VALUE}[removed: private term]`), `[removed: ${KEY_KIND}][removed: private term]`);
  // A listed word in a template or a placeholder: the cleaned text is still one.
  for (const text of [`${PASS} = "\${DB_ACME_NAME}"`, `${PASS} = "[your acme value]"`, `${PWD}\${PROD_DB_ACME};`, `${PWD}{the_acme_value}`, `${PWD}$PROD_ACME_DB`, `${PWD}{ACME_DATABASE_123}`, `${SECRET}: "see www.acme.com/page-2026-11-15 for it"`]) {
    const cleaned = redacted(text, ["acme"]);
    assert.ok(cleaned.includes("[removed: private term]"), cleaned);
    assert.deepEqual(findSensitive(cleaned, ["acme"]), [], cleaned);
  }
  // A private detail at the start of a quoted value: the cleaned text has no new find.
  const phone = ["+1", "555", "123", "4567"].join(" ");
  const home = ["", "home", "bobby"].join("/");
  for (const [before, start, after] of [
    [`${PASS}="`, phone, ' ext 12345"'],
    [`${PASS}: "`, home, '/x abcdefgh12345"'],
    [`${SECRET}: "`, phone, ' / build20261115x"'],
    [`${PASS}="`, "-acme", ' correct horse"']
  ]) {
    const cleaned = redacted(before + start + after, ["-acme"]);
    assert.ok(cleaned.startsWith(`${before}[removed: `) && cleaned.endsWith(after), cleaned);
    assert.deepEqual(findSensitive(cleaned, ["-acme"]), [], cleaned);
  }
});

const TOK = ["tok", "en"].join("");
const BASIC = ["Ba", "sic "].join("");
const COMMIT = ["05378362cf8aa74cc1ae", "a0b7a0ac05f99458f51e"].join("");
const ID = ["3f9a1b2c", "4d5e", "4a6b", "8c7d", "9e0f1a2b3c4d"].join("-");
const ONE_CASE = ["q7w2m9x4k1v8", "n3b6t5z0r2y9", "c4h1j7d3"].join("");
const base64 = (text) => Buffer.from(text, "latin1").toString("base64");
// Each case is the text before the find, the find, and the text after it.
const assertReplaced = (kind, cases) => {
  for (const [before, value, after = ""] of cases) {
    const cleaned = redacted(before + value + after);
    assert.equal(cleaned, `${before}[removed: ${kind}]${after}`, before + value + after);
    assert.deepEqual(findSensitive(cleaned), [], cleaned);
  }
};

test("a value that looks random is found after more key names", () => {
  assertReplaced(KEY_KIND, [
    ["", `${TOK}=${VALUE}`, " after"],
    ["", `${TOK}: ${VALUE}`, " after"],
    ["", `${TOK.toUpperCase()}="${VALUE}"`, " after"],
    ["", `${["private", "key"].join("_")}: ${VALUE}`],
    ["", `${["access", "key"].join("_")}=${VALUE}`],
    ["", `${["private", "Key"].join("")}: "${VALUE}"`, ","],
    ["my-", `${TOK}: ${VALUE}`],
    ["db", `${["Pass", "word"].join("")}=${VALUE}`],
    ['"db', `${["Pass", "word"].join("")}": "${VALUE}"`, "}"],
    // The kinds of random values: with a mark in it, letters of one case, a prefix, a UUID.
    ["", `${TOK}=Qbzdef1!ghwjkl`],
    ["", `${TOK}: qb12xd34ef56`],
    ["", `${TOK}: QB12XD34EF56==`],
    ["", `${TOK}: glpat-${VALUE}`],
    ["", `${TOK}: ${["9f8c7b6a", "5e4d", "4321", "8765", "123456abcdef"].join("-")}`],
    // Values that are lined up in a column.
    ["", `${TOK}:${" ".repeat(20)}${VALUE}`, " after"],
    ["db", `${["Pass", "word"].join("")} =${" ".repeat(20)}"${VALUE}"`],
    ["", `${["private", "key"].join("_")}${"\t".repeat(4)}=${"\t".repeat(8)}${VALUE}`],
    ["**", `${TOK}:**${" ".repeat(20)}${VALUE}`]
  ]);
});

test("a value that looks random is found with marks around its name", () => {
  assertReplaced(KEY_KIND, [
    ["**", `${API_KEY}**: ${VALUE}`],
    ['"see **', `${API_KEY}**: ${VALUE}`, '"'],
    ["`", `${TOK}\`: \`${VALUE}`, "`"],
    ['"see <', `${API_KEY}>${VALUE}`, '"'],
    ["<", `${API_KEY}>${VALUE}`, `</${API_KEY}>`],
    ["{", `${API_KEY}}: ${VALUE}`],
    ["{{", `${API_KEY}}}: ${VALUE}`],
    ["{{ ", `${TOK} }}: ${VALUE}`],
    ["{ ", `${TOK} }=${VALUE}`],
    ["{{\t", `${TOK}\t}} = ${VALUE}`],
    ['\\"', `${TOK}\\": \\"${VALUE}\\`, '"'] // JSON inside JSON
  ]);
});

test("a value that looks random is found with a sign or a brace before it", () => {
  assertReplaced(KEY_KIND, [
    ["", `${API_KEY}=$${VALUE}!y`],
    ["", `${PASS}: $${VALUE}!`],
    ["", `${API_KEY}=(${VALUE}`, ")"],
    ["", `${API_KEY}={${VALUE}`, "}"],
    ["", `${API_KEY}={{${VALUE}`, "}}"],
    ["", `${API_KEY}={{ ${VALUE}`, " }}"],
    ["", `${TOK}={{  ${VALUE}`, " }}"],
    ["", `${TOK}={{\t\t${VALUE}`, " }}"],
    ["", `${TOK}={  ${VALUE}`, " }"],
    ["", `${TOK}=(  ${VALUE}`, " )"],
    ["", `${TOK}=\${{  ${VALUE}`, " }}"],
    ["{{ ", `${TOK} }}: {{${" ".repeat(20)}${VALUE}`, " }}"]
  ]);
});

test("a key with a hyphen, in braces or after a colon is found", () => {
  assertReplaced(KEY_KIND, [
    ['"use ', `${API_KEY.replace("_", "-")}: ${VALUE}`, '"'],
    ["'x-", `${API_KEY.replace("_", "-")}: ${VALUE}`, "'"],
    ['"see {', `${API_KEY}: ${VALUE}`, '}"'],
    ["", `${SECRET}: "x:${API_KEY}:${VALUE}"`],
    ["{{", `${API_KEY}: ${VALUE}`, "}}"]
  ]);
});

test("a value after a wide key name is replaced to its end, and no further", () => {
  assertReplaced(KEY_KIND, [
    ["", `${TOK}=${VALUE}`, ",timeout=30000"],
    ["f(", `${TOK}=${VALUE}`, ")"],
    ["", `${TOK}: ${VALUE}.`, " Then"],
    ["", `${TOK}=${VALUE}.${"abc-".repeat(1_000)}`, "; x"],
    ["", `${TOK}=${VALUE}.${"abc-".repeat(5_000)}`, "; x"], // longer than the limit
    ["", `${TOK}=${VALUE}.${"abc-".repeat(5_000)}`, ",timeout=30000"],
    ["", `${TOK}="${VALUE} and more"`, ", x"],
    ["", `${TOK}="prefix ${VALUE}"`, " x"],
    ["", `${TOK}="short.${VALUE}"`, " x"],
    ["", `${TOK}: 'a \\' ${VALUE}'`, " x"],
    ["", `${TOK}="${VALUE}`, " cut"],
    // The random part is not the first one.
    ["", `${TOK}=abcdefghijkl.${VALUE}`, " after"],
    ["", `${TOK}=abcdefghijkl.mnop.${VALUE}`, " after"],
    ["", `${TOK}: authentication.${VALUE}.getToken2`, "(user)"],
    // The text after the value makes no path or name of it.
    ["", `${TOK}: ${VALUE.slice(0, 12)}${["Tok", "en"].join("")}:abcdefghijkl`, " after"],
    ["", `${TOK}: ${VALUE.slice(0, 12)}${["Api", "Key"].join("")}:abcdefghijkl`, " after"],
    ["", `${TOK}=${ID}\\part`, " after"],
    ["", `${TOK}=${COMMIT}:/run/x`, " after"],
    ["", `${TOK}: ${COMMIT}\\nhttps://github.com/acme/app`, " after"],
    ["docker run -e ", `${TOK.toUpperCase()}=${COMMIT}\\n/app/start.sh`, " after"],
    ["", `${["private", "Key"].join("")}: ${ID}\\nsrc/a.js`, " after"],
    ["", `${TOK}=${COMMIT}.example.com/x`, " after"],
    ["", `${TOK}=abcdefghijkl.${COMMIT}\\nnext`, " after"],
    ["", `${TOK}=abcdefghijkl.${COMMIT}:rest`, " after"]
  ]);
});

test("a failed value does not hide a real one after it", () => {
  assertReplaced(KEY_KIND, [
    [`${TOK}=pageState2Fallback,`, `${TOK}=${VALUE}`],
    [`${TOK}=aaaaaaaaaaaa:`, `${TOK}=${VALUE}`]
  ]);
  // The quoted text that fails ends at the opening quote of the real value.
  assertReplaced(KEY_KIND, [[`${TOK}: "a `, `${TOK}: "${VALUE} b"`]]);
  // The text in quotes is a find, and the value of the key in it goes on after its end.
  assertReplaced(KEY_KIND, [["", `${TOK}="${VALUE} ${TOK}="${VALUE} b"`]]);
});

test("in JSON inside JSON, a value ends at its own escaped quote", () => {
  for (const quote of ['"', "'"]) {
    const mark = `\\${quote}`;
    const field = (name, value) => `${mark}${name}${mark}: ${mark}${value}${mark}`;
    const next = `, ${field("id", VALUE)}}${quote}`;
    const text = `${quote}{${field(TOK, "x")}${next}`;
    assert.deepEqual(findSensitive(text), [], text);
    assertReplaced(KEY_KIND, [[`${quote}{${mark}`, `${TOK}${mark}: ${mark}${VALUE}\\`, `${quote}${next}`]]);
  }
});

test("an authorization header is found in a table, in HTML, in a hash and with other schemes", () => {
  assertReplaced("bearer token", [
    ["", `${AUTH}: ${TOK} ${VALUE}`, " after"],
    ["", `${AUTH}: ${BEARER}"${VALUE}`, '" after'],
    ["| ", `${AUTH} | ${BEARER}${VALUE}`, " |"],
    ["| `", `${AUTH}\` | \`${BEARER}${VALUE}`, "` |"],
    ["|", `${AUTH}|${BEARER}${VALUE}`, "|"],
    ["<td>", `${AUTH}</td><td>${BEARER}${VALUE}`, "</td>"],
    ['<td class="x">', `${AUTH}</td> <td class="y"><code>${BEARER}${VALUE}`, "</code></td>"],
    ['"', `${AUTH}" => "${BEARER}${VALUE}`, '"'],
    ["", `${AUTH}: ${TOK} short.${VALUE}~x`, " after"],
    ["| ", `${AUTH} | **${BEARER.trim()}** ${VALUE}`, " |"],
    ["| ", `${AUTH} | \`${BEARER.trim()}\` _${VALUE}_`, " |"],
    ["| ", `${AUTH} | **${TOK}** \`${VALUE}`, "\` |"],
    ["<td>", `${AUTH}</td><td><strong>${BEARER.trim()}</strong> <code>${VALUE}`, "</code></td>"],
    ['"', `${AUTH}: ${BEARER.trim()} \\"${VALUE}`, '\\""'],
    ["| ", `${AUTH} | ${BEARER.trim()} | ${VALUE}`, " |"],
    ["| _", `${AUTH}_ | ${BEARER}${VALUE}`, " |"],
    ["| __", `${AUTH}__ | __${BEARER.trim()}__ | ${VALUE}`, " |"],
    ['"', `${AUTH}": ["${BEARER.trim()}", "${VALUE}`, '"]'],
    ["<b>", `${AUTH}</b>: <b>${BEARER.trim()}</b>\n  <code>${VALUE}`, "</code>"],
    // A space of HTML, and a tag on more than one line.
    ["", `${AUTH}:&nbsp;${BEARER.trim()}&nbsp;${VALUE}`, "&nbsp;"],
    ["<td>", `${AUTH}&#160;</td>\n<td>&#xA0;${BEARER.trim()}&#X20;${VALUE}`, "</td>"],
    ["<td\n>", `${AUTH}</td\n><td\r\n  class="a"\r\n  id="b">${BEARER.trim()} <code\n>${VALUE}`, "</code>"],
    // The name in a header row.
    ["<tr><th>", `${AUTH}</th></tr>\n<tr><td>${BEARER}${VALUE}`, "</td></tr>"],
    ["<h3>", `${AUTH}</h3>\n<p>${BEARER}${VALUE}`, "</p>"],
    ["<td>\n", `${AUTH}\n${" ".repeat(26)}</td>\n<td>${BEARER.trim()}\n${" ".repeat(26)}<b>${VALUE}`, "</b>"]
  ]);
  assertReplaced(KEY_KIND, [
    ["", `${AUTH}: ${BASIC}${base64("user:pass")}`, " after"], // no `=` at the end
    ["", `${AUTH}: ${BASIC}${base64("user:hunter2")}`, " after"], // one or two `=` at the end
    ["", `${AUTH}: ${BASIC}${base64("user:hunter2!x")}`, " after"],
    // A password of signs only.
    ["", `${AUTH}: ${BASIC}${base64("admin:!@#$")}`, " after"],
    ["", `${AUTH}: ${BASIC}${base64("admin:!@#$%^&*")}`, " after"],
    ["", `${AUTH}: ${BASIC}${base64("alice:!@#%^_+-=~")}`, " after"],
    ["", `${AUTH}: ${BASIC}${Buffer.from("user:p\u00e4ssword").toString("base64")}`, " after"],
    ["", `${AUTH}: ${BASIC}${base64(`:${ONE_CASE}`)}`, " after"], // no name, as in Azure DevOps
    ["", `${AUTH}: ${BASIC}${base64(`${ONE_CASE}:`)}`, " after"], // a key as the name, with no password
    ["", `${AUTH}: ${BASIC}${base64("user:pass\n")}`, " after"], // from `echo`
    ["", `${AUTH}: ${BASIC}${base64("user:pass\r\n")}`, " after"],
    ["", `${AUTH}: ${BASIC}${" ".repeat(26)}${base64("user:pass")}`, " after"],
    ["| ", `${AUTH} | ${BASIC}| ${base64("user:pass")}`, " |"],
    ["| ", `${AUTH} | ${BASIC}| ${base64("u:p")}`, " |"],
    ["", `${AUTH}:\u00a0${BASIC.trim()}\u00a0${base64("user:pass")}`, " after"],
    ["<td>", `${AUTH}</td><td>${BASIC.trim()}&#32;${base64("user:pass")}`, "</td>"],
    ["<td>", `${AUTH}</td><td\n  class="a"\n  id="b">${BASIC}${base64("user:pass")}`, "</td>"],
    ["<td>", `${AUTH}</td>\r\n<td><b>${BASIC.trim()}</b>\r\n  <code>${base64("user:pass")}`, "</code></td>"],
    ["| ", `${AUTH} | ${BASIC}${base64("user:pass")}`, " |"],
    ["| ", `${AUTH} | **${BASIC.trim()}** \`${base64("user:pass")}`, "\` |"],
    ["<td>", `${AUTH}</td><td><b>${BASIC.trim()}</b> <code>${base64("user:pass")}`, "</code></td>"],
    ["<td>", `${AUTH}</td><td>${BASIC}${base64("user:pass")}`, "</td>"],
    ['"', `${AUTH}" => "${BASIC}${base64("user:pass")}`, '"']
  ]);
});

test("a Basic value counts only when it is base64 of a name and a password", () => {
  const failed = {
    "bad base64": `${base64("user:pass")}A`,
    "bytes that are no text": base64("us\xff:\x00\x01pass"),
    "a control character": base64("user:\x01pass"),
    "a line break in the text": base64("user:pa\nss"),
    "two line breaks at the end": base64("user:pass\n\n"),
    "no colon": base64("username"),
    "no name and a short password": base64(":hunter2"),
    "a plain word": "authentication1",
    // These read as a name and a colon.
    "a number": "0646",
    "a long number": "24462446",
    "a code": "04E6",
    "a short name with no password": base64("Username:"),
    "a short password of signs": base64("admin:!@#"),
    "a word that reads as a sign after the colon": "eDot"
  };
  for (const [name, value] of Object.entries(failed)) {
    const text = `${AUTH}: ${BASIC}${value}`;
    assert.deepEqual(findSensitive(text), [], name);
    assertReplaced(KEY_KIND, [[`${text} `, `${AUTH}: ${BASIC}${base64("user:pass")}`]]);
  }
  // The word that fails is the header name of the real value.
  assertReplaced(KEY_KIND, [[`${AUTH}: ${BASIC}`, `${AUTH}: ${BASIC}${base64("user:pass")}`]]);
});

test("names in code, templates and prose after a wide key name are no find", () => {
  for (const text of [
    `const ${TOK} = OAuth2AccessToken;`,
    `const ${TOK} = oauth2AccessTokenV2;`,
    `${TOK}: Build20261115Notes`,
    `${TOK} = pageState2Fallback`,
    `${TOK}: pageState2Fallback!`,
    `${TOK}: Deployment2026!`,
    `${TOK}=$(getOAuth2AccessTokenV2)`,
    `${TOK}: "see oauth2AccessTokenV2 in tests/history-2026.test.mjs"`,
    `${TOK} = page.next_token2`,
    `${TOK}: getToken(Abc123Def456)`,
    `${TOK}: Abc123Def456(x)`,
    `${TOK}: Abc123Def456==(x)`,
    `${PASS}={{ dbPasswordV2 }}`,
    `${TOK}=$dbPasswordV2`,
    `${PASS}: "correct horse battery"`,
    `${TOK}: history-2026-11-15-notes`,
    `${TOK}=path/to/cache-v2/Files`,
    `${TOK} = response2Data.accessTokenV2.value`,
    `${TOK} = Response2Data.value`,
    `${TOK} = configuration.oauth2Settings.base64Key;`,
    `${TOK}: configuration.x509Certs[0].Utf8Name`,
    `${TOK} = authenticationClient.getToken2(user)`,
    `${TOK} = authenticationClient.${VALUE}(user)`, // the name of a call
    `{{ ${TOK} }}: {{  value }}`,
    `{{ ${TOK} }} = {{ pageState2Fallback }}`,
    `${AUTH} ${TOK} OAuth2AccessToken`,
    `${AUTH} ${TOK} ${VALUE}`, // no separator after the header name
    `${AUTH}: ${TOK} YOUR_ACCESS_TOKEN`,
    `| ${AUTH} | ${BEARER}oauth2AccessTokenV2 |`,
    `| ${AUTH} | ${BEARER}authentication-scheme-of-2026 |`,
    `| ${AUTH} | The ${TOK} of the user, sent with each request |`,
    `| ${AUTH} | **${BEARER.trim()}** authentication-scheme-of-2026 |`,
    `| ${AUTH} | **${BASIC.trim()}** \`authentication\` |`,
    `| ${AUTH} | ${BEARER.trim()}${VALUE} |`, // nothing after the scheme
    `| ${AUTH} | ${BEARER.trim()} | ${BASIC.trim()} | OAuth2 with PKCE and Es256 |`,
    // The end of a row or a block between the scheme and the text.
    ...["tr", "p", "li", "div", "table", "h2", "LI"].map((tag) => `<${tag}>${AUTH}: ${BEARER.trim()}</${tag}>\n<${tag}>${COMMIT}</${tag}>`),
    `<tr><td>${AUTH}</td><td>${BASIC.trim()}</td></tr>\n<tr><td>${base64("user:pass")}</td></tr>`,
    `${AUTH}: ${BASIC.trim()}, 2446 calls`,
    `${AUTH}\n: ${BEARER.trim()}\n${VALUE}`, // a line break with no tag next to it
    ["", "mnt", "c", "Users", "runner"].join("/")
  ]) {
    assert.deepEqual(findSensitive(text), [], text);
  }
});

test("a random value with a space, a hyphen or a line break before or in it is found", () => {
  assertReplaced(KEY_KIND, [
    ["db", `${["Tok", "en"].join("")}=" ${VALUE}"`],
    ["", `${TOK}: ${["Ab1x9Qz7", "Kp3Lm5Xy"].join("-")}`],
    ["db", `${["Pass", "word"].join("")}=${["aB3dE5f", "G7hJ9kL"].join("")}`],
    ["my-", `${TOK}={{ ${["Xk9mQ2p", "L7wR4tZ"].join("")}`, " }}"],
    ["", `${["private", "key"].join("_")}: ${["Xk9mQ2p", "L7wR4t+Z8vaB3dE", "xQ"].join("/")}`],
    ["db", `${["Pass", "word"].join("")}=${["Xk9m", "Q2pL7#wR4tZ8v"].join("@")}`],
    ["", `${AUTH}: ${BASIC}${base64("u:p")}`],
    // In a path only a UUID and a hash are no secret, and outside a path both are.
    ["", `${TOK}: "https://x.io/hook/${ONE_CASE}"`],
    ["", `${TOK}: acme/${ONE_CASE}`],
    ["", `${TOK}: "https://x.io/hook/${VALUE}"`],
    ["", `${TOK}: ${ID}`],
    ["", `${TOK}: ${COMMIT}`],
    ["", `${TOK}: "see docs/a.md, ${ID}"`],
    ['"{\\"', `${TOK}\\": \\"${ID}\\`, '"}"'],
    ["", `${TOK}: "${COMMIT}\\n"`],
    // In the query of a link and in a connection string, a hash and a UUID are a value.
    ["", `${TOK}: "https://x.io/cb?key=${COMMIT}"`],
    ["", `${TOK}: "https://x.io/cb?a=1&key=${ID}&b=2"`],
    ["", `${TOK}: "Server=tcp://x.io,1433;Key=${COMMIT}"`],
    // A written line break or tab makes no path.
    ["", `${TOK}: "${COMMIT}\\nnext"`],
    ["", `${TOK}: "first\\r\\n${COMMIT}"`],
    ["", `${TOK}: "${ID}\\nsee docs/a.md"`],
    ["", `${TOK}: "run_id=${ID}"`],
    ["", `${TOK}: "Server=tcp://x.io,1433;Key=${ID}"`],
    ["", `${TOK}: "key:\\n${COMMIT}"`],
    ['{"b":"', `${TOK}: '${ID}\\tabc'`, '"}'],
    ["", `${TOK}: "${COMMIT}\\nexample.com"`],
    ["", `${TOK}: "${ID}\\nconfig.json"`],
    ["db", `${["Pass", "word"].join("")}: "${ID}\\nHOST=example.com"`],
    // A link or a path in the next field makes no path of the value.
    ["", `${TOK}: "KEY=${COMMIT}\\nURL=https://x.io"`],
    ["", `${TOK}: "URL=https://x.io\\r\\nkey=${COMMIT}"`],
    ["", `${TOK}: "${COMMIT}\\tDIR=C:\\data"`],
    ["", `${TOK}: "url=https://x.io|key=${ID}"`],
    // Marks that no list or path has, so the groups between them can be short.
    ["", `${TOK}: "${["Xk9", "mQ2", "pL7", "wR4", "tZ8vaB"].join("!")}"`],
    ["", `${TOK}: ${["Xk9m", "Q2p-L7", "wR4+tZ", "8vaB"].join("^")}`]
  ]);
  assertReplaced("bearer token", [
    ["| ", `${AUTH} | ${BEARER}${["Xk9mQ2p", "L7wR4tZ8v_aB3dE"].join("-")}`, " |"],
    ["<td>\n  ", `${AUTH}\n</td>\n<td>\n  ${BEARER}${VALUE}`, "\n</td>"],
    ["<td>", `${AUTH}</td>\r\n\r\n<td>\r\n${" ".repeat(18)}<code>${BEARER}${VALUE}`, "</code>"],
    ["<th>", `${AUTH}</th>\n\n<td>${BEARER}${VALUE}`, "</td>"],
    ["<th>", `${AUTH}</th> \n<td>${BEARER}${VALUE}`, "</td>"],
    ...["\n", "\r\n"].map((end) => [`<tr>${end}  <td>`, `${AUTH}</td>${end}  <td>${BEARER}${VALUE}`, `</td>${end}</tr>`])
  ]);
});

test("paths, names, samples and dates after a wide key name are no find", () => {
  for (const text of [
    `${["private", "key"].join("_")}: certs/Dev1/Key.pem`,
    `${TOK}=src/Api/V2/User`,
    `${TOK}: ~/Projects/App2`,
    `${TOK}: tests/History#L123`,
    `${TOK}: @acme/OAuth2Client`,
    `"${TOK}": "https://example.com/Path/To2"`,
    // The public id of a .NET library.
    `${["PublicKey", "Token"].join("")}=${["b03f5f7f", "11d50a3a"].join("")}`,
    `${["publicKey", "Token"].join("")}="${["31bf3856", "ad364e35"].join("")}"`,
    `${TOK} = utf8ToB64Str;`,
    `${TOK}: x509CertV3Ext2`,
    `${TOK}: ${["abc123", "def456", "ghi789"].join("")}`,
    `${TOK}=${["a1b2c3", "d4e5f6"].join("")}`,
    `${TOK}: ${["00000000", "0000", "0000", "0000", "000000000000"].join("-")}`,
    `${TOK}: ${["12345678", "1234", "1234", "1234", "123456789012"].join("-")}`,
    `${TOK}: Bugfix-122-Find-Missed-Forms`,
    `${TOK}: history-2026-11-15-Notes`,
    `${TOK}: Win10-X64-Vs17-R2-Build9`,
    `${TOK}: Release1-X64-Vs17-R2-Build9`,
    `${TOK}: Win10X64-Build9Rc2`,
    `${TOK}: iPhone15-Ios17B2C`,
    `${TOK}: E2E3Tests-Phase2Run`,
    `"${TOK}": "node20-Win10X64-Build9"`,
    `const ${TOK} = base64ToUtf8String;`,
    `${TOK} = base64Url2Utf8Str16;`,
    `${TOK}: useMd5B64V2Hash1`,
    `${TOK}: 'x509CertV3Ext2'`,
    `${TOK}: src/a/${["3f9a1b", "2c4d5e"].join("")}.js`,
    `${TOK}: ${["a1b2c3d4", "e5f6", "7890", "abcd", "ef1234567890"].join("-")}`,
    `${TOK}: ${["a1b2c3d4e5", "f6a7b8c9d0"].join("")}`,
    `${TOK}=${"a1b2c3d4e5f6".repeat(2)}`,
    `${TOK}: ${["1a2b3c4d5e", "6f7a8b9c0d"].join("")}`,
    // The name of a file and a commit, in a path or a link.
    `"${TOK}": "https://github.com/acme/app/blob/${COMMIT}/README.md"`,
    `${TOK}: acme/app/blob/${COMMIT}/src/App.ts`,
    `"${TOK}": "/static/js/main.${COMMIT}.js"`,
    `${["private", "key"].join("_")}: /var/lib/keys/${ID}.pem`,
    `${["private", "key"].join("_")}: "C:\\ProgramData\\keys\\${COMMIT.slice(0, 12)}.pem"`,
    `${["private", "key"].join("_")}: "C:\\\\ProgramData\\\\keys\\\\${ID}.pem"`,
    `${TOK}: ghcr.io/acme/app@sha256:${COMMIT}`,
    `${TOK}: my-registry-host.example.com/acme/app@sha256:${COMMIT}`,
    `${TOK}=my-service-host.eu-west-1.example.com:8443`,
    // A hash or a UUID after a dot, in a path that goes on after it.
    `${["private", "key"].join("_")}: certificates.${["3f9a1c", "0b7e5d"].join("")}\\keys\\a.pem`,
    `${["private", "key"].join("_")}: CompanyProduct.${ID}\\keys\\a.pem`,
    `${["private", "key"].join("_")}: CompanyProduct.${ID}\\Nginx\\a.pem`,
    `${TOK}: my-registry-host.${COMMIT}:8443/acme/app`,
    // A query or a next field after a value that is no secret.
    `${TOK}: /api/v1/events?trace_id=${COMMIT}`,
    `${TOK}: acme/callback?key=${COMMIT}`,
    `${TOK}=YOUR_ACCESS_TOKEN&client_id=${ID}`,
    `${TOK}=YOUR_ACCESS_TOKEN&user_id=${ID}&x=1`,
    `${TOK.toUpperCase()}=changeme-please\\nIMAGE_ID=${COMMIT}`,
    `${TOK}: YOUR_TOKEN_HERE\\n${COMMIT} fix`,
    `${["private", "key"].join("_")}=certificates.d/Dev1/Key.pem`,
    `"${TOK}": "https%3A%2F%2Fgithub.com%2Facme%2Fapp%2Fblob%2F${COMMIT}"`,
    // Also with a letter or a digit next to it.
    `${TOK}: "https://x.io/a/v${COMMIT}"`,
    `${TOK}: "https://x.io/img/${COMMIT}w200.png"`,
    `${TOK}: "https://github.com/a/b/pull/12/files#diff-${COMMIT}${COMMIT.slice(0, 24)}R12"`,
    `${TOK}: "/var/lib/keys/file${ID}w200.pem"`,
    `${["private", "key"].join("_")}: "C:\\new\\${COMMIT}.pem"`,
    `${["private", "key"].join("_")}: "keys\\Nginx\\${COMMIT}.pem"`,
    `${["private", "key"].join("_")}: ".\\${TOK}-${ID}.json"`,
    `${["private", "key"].join("_")}: ".\\\\${TOK}-${ID}.json"`,
    `${["private", "key"].join("_")}: "keys\\new-${COMMIT}.pem"`,
    `${TOK}: "logs\\run-${ID}.log"`,
    // Here `\r` is the start of a folder name.
    `${TOK}: "C:\\data\\run=${ID}"`,
    `${TOK}: "data\\lake\\run=${ID}"`,
    `${TOK}: "logs\\run=${ID}.log"`,
    `${TOK}: "see https://x.io/a/${COMMIT}\\nURL=https://x.io/b/${ID}"`,
    `${TOK}: "https://x.io/a/${COMMIT}|https://x.io/b/${ID}"`,
    `${TOK}:${" ".repeat(20)}see the docs for Sha256`,
    `| ${TOK}:${" ".repeat(20)}| name of the Response2Data |`,
    `${TOK}:${" ".repeat(20)}\n${VALUE}`,
    // A `=` is a part of a path.
    `${TOK}: "s3://bucket/run_id=${ID}"`,
    `${TOK}: "s3://bucket/date=2026/run=${COMMIT}.parquet"`,
    `${TOK}: "/cache/key=${COMMIT}"`,
    // Lists of short codes.
    `${TOK}: "Node20@Win11-X64-Es2022"`,
    `${TOK}: "1920x1080@60Hz-H264"`,
    `${TOK}: "Ctrl+Shift+F12~Cmd+F5"`,
    `${TOK}: "Mp3~Mp4-H264-Aac2"`,
    `${TOK}: "spec.md#Fr1-Fr2-Sc3-Us4"`,
    `${TOK}: "PR#122-PR#123-Fix4"`,
    `${TOK}: RS256/ES256/HS256-Jwt`,
    `${TOK}=Hs256/Hs384/Hs512`,
    `${TOK}: "x64/arm64/x86-Win10"`,
    `${TOK}: "Ctrl+Shift+F12/Cmd+F5"`,
    `${TOK}: "Q1/Q2/Q3/Q4-2026-Plan"`,
    `${TOK}: "HS256-Jwt-RS256-Es384"`,
    `${TOK}: ${["Xk9mQ2", "pL7wR4", "tZ8vaB"].join("-")}`, // reads as a list of versions
    `${TOK}: "%7B%22id%22%3A%22abc%22%7D"`,
    // A string that ends after the name, in prose.
    `the check of "${TOK}:" in ${COMMIT} and "${SECRET}" too`,
    `"${TOK}=" was added in ${COMMIT}, "x"`,
    `| ${AUTH} | ${BASIC}Only |`,
    `${AUTH}: ${BASIC}Only`
  ]) {
    assert.deepEqual(findSensitive(text), [], text);
  }
});

const NONE = (texts) => texts.forEach((text) => assert.deepEqual(findSensitive(text), [], text));
const KEY = ["private", "key"].join("_");

test("a random value with a mark in it is found, and a next field, an entity and code are not", () => {
  const [one, two] = [["Xk9m", "Q2"].join(""), ["vL7pR4", "tW8zB3nJ"].join("")];
  const letters = ["xKqvTz", "RbWnPdLmSg42"].join("");
  assertReplaced(KEY_KIND, [
    ...["&", "*", "$"].flatMap((mark) => [
      ["", `${TOK}=${one}${mark}${two}`, " after"],
      ["", `${KEY}: ${one}${mark}${two}`, "; x"],
      ["", `${TOK}=${VALUE}${mark}${one}`, " after"]
    ]),
    ["", `${TOK}=${VALUE}&trace_id=${COMMIT}`, " after"],
    ["", `${TOK}=${VALUE}&amp`, ";x=1"],
    // Only after a `&` can a next field or an entity stand.
    ...["*", "$"].flatMap((mark) => [
      ["", `${TOK}=a${mark}${letters}`, "; x"],
      ["", `${TOK}: ${one}${mark}${two}=`, " after"]
    ]),
    // The path after the mark makes no path of the value.
    ...["*", "$"].map((mark) => ["", `${TOK}=${COMMIT}${mark}a/b`, " after"]),
    // In quotes, the short parts are also read as one.
    ...["&", "*"].map((mark) => ["", `${TOK}="${["Xk9", "mQ2", "pL7", "wR4", "tZ8vaB"].join(mark)}"`, " after"])
  ]);
  NONE([
    `${TOK}=abc&trace_id=${COMMIT}`,
    `${TOK}=pageState2Fallback&trace_id=${COMMIT}`,
    `${TOK}=pageState2Fallback&amp;id=${COMMIT}`,
    `${TOK} = tokenFlags2Value&0x9e3779b97f4a7c15`,
    `${TOK} = tokenFlags2Value*0x9e3779b97f4a7c15`,
    `${TOK}=a*b*c*d*e*f*g*h2J`, // only short parts
    `${TOK}: a1*B2*c3*D4*e5*F6`,
    `${TOK}=$HOME2Path$Other3Name`,
    `${TOK} = firstLength2*secondLength3*getSize4(x)`,
    `${TOK}: "src/**/*.test2.mjs"`,
    `${TOK}: "pageState*nextPage&userName"`,
    `${TOK}: "Release2&Build"`,
    `${TOK}: "Test2*Runner.js"`,
    `${TOK}: "Build2*&Release3*"`,
    `${TOK}: "RS256&ES256&PS256a"`,
    `${TOK}: "RS256&256&PS256a"`,
    `${TOK}: "RS256*ES384*PS512x"`,
    `${TOK}: "Ctrl2&Alt3&Del4&F5x"`,
    `${TOK}: "firstName2&lastName3"`,
    // A value in the query of a link looks the same as an id.
    `${TOK}: https://x.io/a?code=${COMMIT}`,
    `${TOK}: https://x.io/a?commit=${VALUE}`
  ]);
});

test("a random value is found after the signs of code and in a YAML text block", () => {
  assertReplaced(KEY_KIND, [
    ["", `${TOK} := ${VALUE}`, " after"],
    ["", `${TOK} := "${VALUE}"`, " after"],
    ["", `${TOK} => ${VALUE}`, " after"],
    ["'", `${TOK}' => '${VALUE}'`, ","],
    ["const ", `${TOK}: string = "${VALUE}"`, ";"],
    ["", `${TOK}?: string = '${VALUE}'`, ";"],
    ["let ", `${TOK}: string | undefined = "${VALUE}"`, ";"],
    ["let ", `${TOK}: Array<string>|null = "${VALUE}"`, ";"],
    ["def f(", `${TOK}: str = ${VALUE}`, "):"],
    ["", `${TOK}:string="${VALUE}"`, " after"],
    ["", `${TOK}: Optional[str] = "${VALUE}"`],
    ["", `${TOK}: Annotated[Optional[str]] = "${VALUE}"`],
    ["char ", `${TOK}: char[64] = "${VALUE}"`, ";"],
    // Before a value in quotes, each name of a type counts.
    ...["SecretString", "Token | null", "number | string", "Final", "models.Token<string>", "a | b | c | d"].map((type) => ["", `${TOK}: ${type} = "${VALUE}"`, " after"]),
    ["", `${TOK}: Final = \`${VALUE}`, "`;"],
    // A mark or a short word of Rust, Go, Kotlin or C# can stand around the type.
    ...["&str", "&'static str"].map((type) => ["const ", `${TOK.toUpperCase()}: ${type} = "${VALUE}"`, ";"]),
    ["", `${TOK}: *string = "${VALUE}"`, " after"],
    ["val ", `${TOK}: String? = "${VALUE}"`, " after"],
    ...["string", "str", "str | None"].map((type) => ["", `${TOK}: ${type} = ${VALUE}`, " after"]),
    // Here the text at the place of the type is the value.
    ["", `${TOK}: ${VALUE}`, " = pageStateFallback after"],
    ["", `${TOK}: ${VALUE} = "pageStateFallback"`, " after"],
    ["", `${TOK}: null|${VALUE} = "x"`, " after"],
    ...["|", ">", "|-", ">+", "|2", "|2-", ">-2", "| "].map((sign) => ["", `${TOK}: ${sign}\n  ${VALUE}`, "\nnext: x"]),
    ["", `${TOK}: |\r\n\t${VALUE}`, "\r\nnext: x"],
    ...["\n", "\r\n"].map((end) => ["", `${TOK}: |- # note${end}  ${VALUE}`, `${end}next: x`]),
    ["", `${TOK}: |\n  ${VALUE}:x`, "\nnext: x"],
    // Empty lines before the first line.
    ...["\n", "\r\n", "  \n", "\t\r\n", "\n".repeat(10)].map((lines) => ["", `${PASS}: |\n${lines}  ${VALUE}`, "\nnext: x"])
  ]);
  NONE([
    `${TOK} := getToken2FromStore(x)`,
    `(${TOK}) => base64ToUtf8String(${TOK})`,
    `${TOK} => ${TOK}.replaceAll2Things(x)`,
    `if (${TOK} => ${TOK}.length > 12)`,
    `${TOK} == otherToken2Value`,
    `${TOK}: string == ${VALUE}`,
    `${TOK}: string => ${VALUE}`,
    `${TOK}: string = process.env.API2TokenName`,
    `${TOK}: Sha256Hash = createHash2(x)`,
    `${TOK}: Map<string, Sha256Value> = new Map()`,
    // Only a type counts there.
    `${TOK}: commit=${COMMIT}`,
    `${TOK}: sha256=${COMMIT}`,
    `${TOK}: id = ${COMMIT}`,
    `${TOK}: textId = ${COMMIT}`,
    ...["commit", "sha256", "SHA1", "hash", "id", "rev", "ref", "md5", "digest", "checksum"].map((label) => `${TOK}: ${label} = "${COMMIT}"`),
    ...["etag", "version", "trace_id", "headSha", "commitHash", "string.id"].map((label) => `${TOK}: ${label} = "${COMMIT}"`),
    `invalid ${TOK}: request_id="${COMMIT}"`,
    // A log field has no space before the `=`.
    ...["session", "revision", "request"].map((field) => `invalid ${TOK}: ${field}="${COMMIT}"`),
    `${TOK}: fingerprint = "SHA256:${[VALUE, VALUE, VALUE].join("").slice(0, 43)}"`,
    `${TOK}: certificate_fingerprint = "${COMMIT}"`,
    `${["api", "key"].join("_")}: commit_sha="${COMMIT}"`,
    ...["text=", "null = ", "text.sha=", "string.id="].map((label) => `${TOK}: ${label}${COMMIT}`),
    `${TOK}: |- # commit ${COMMIT}\n  see the note`,
    `${TOK}: |-#note\n  ${COMMIT}`, // no comment
    `${TOK}: |\n  see commit ${COMMIT}`,
    `${TOK}: |\n${COMMIT}`, // no space before it
    `${TOK}: |\n  ${COMMIT}: x`, // the next key
    `${TOK}: |\n  ${COMMIT} : x`,
    `${TOK}: >-\n    ${COMMIT}:\n      x: 1`,
    ...["\n", "  \n", "\r\n"].flatMap((line) => [`next: ${VALUE}`, `${COMMIT}: x`, `  next: ${VALUE}`, `  ${COMMIT}: x`].map((next) => `${PASS}: |\n${line}${next}`)),
    `| ${TOK}: |\n| ${COMMIT} |`
  ]);
});

test("a random value is found in brackets, and after a name with spaces or tags before its marks", () => {
  assertReplaced(KEY_KIND, [
    ["", `${TOK}=("${VALUE}"`, ")"],
    ["", `${TOK}: ["${VALUE}"`, "]"],
    ["", `${TOK}: [ '${VALUE}'`, " ]"],
    ["", `${TOK}=[["${VALUE}"`, "]]"],
    ["", `${TOK}: [${VALUE}`, "]"],
    ["[", `${TOK}: ${VALUE}`, "](https://x.io)"],
    ["", `${TOK}: [ ${VALUE}`, " ]"],
    ['"', `${TOK} ": "${VALUE}"`, ","],
    ["`", `${TOK} \`: ${VALUE}`, " after"],
    ["**", `${TOK} **: ${VALUE}`, " after"],
    ["<", `${TOK} >${VALUE}`, "</x>"],
    ["<my-", `${TOK} >${VALUE}`, "</x>"],
    ["<", `${TOK}>${VALUE}`, `</${TOK}>`],
    ["</", `${TOK}>${VALUE}`, " after"],
    ...[">>", ">=", ">"].map((sign) => ["", `${TOK}${sign}${COMMIT}`, " after"]),
    ["((", `${TOK} ) ): ${VALUE}`, " after"],
    ["<b>", `${TOK}</b>: ${VALUE}`, " after"],
    ["<b><code>", `${TOK} </code> </b> = ${VALUE}`, " after"]
  ]);
  NONE([
    `${TOK}: [${COMMIT}](https://github.com/x/y/commit/${COMMIT})`,
    `${TOK}: ([v2.${COMMIT}](https://github.com/x/y/commit/${COMMIT}))`,
    `${TOK}: [Sha256HashOfToken]`,
    `${TOK} = [firstToken2Name, second]`,
    `"${TOK}": ["base64ToUtf8String", "x"]`,
    `${TOK}: { type: "string", pattern: "[A-Za-z0-9]{12,}" }`,
    `**${TOK}** : the first of 32 words`,
    `- \`${TOK}\` : \`base64ToUtf8String\``,
    `<b>${TOK} </b>: see base64ToUtf8String`,
    `(the ${TOK} ) ${COMMIT}`, // no sign
    `if (${TOK} > ${COMMIT})`,
    `if (${TOK} >= ${COMMIT})`,
    `${TOK} >> ${COMMIT}`,
    `<b>${TOK}</b> ${COMMIT}`,
    `<td>${TOK}</td> ${COMMIT}`,
    // The text of a link.
    `${TOK}: ["${VALUE}"](https://x.io)`,
    `${TOK}: ['${VALUE}'](https://x.io)`,
    `${TOK}: ( ["${VALUE}"](https://x.io)`,
    `${TOK}: [${COMMIT} ${"more words ".repeat(23)}](https://x.io)`,
    `${TOK}: [${COMMIT}][commit]`,
    `${TOK}: ["${VALUE}"][ref]`
  ]);
});

test("a Basic header in Latin-1 is found, and other bytes that are no UTF-8 are not", () => {
  const header = `${AUTH}: ${BASIC}`;
  assertReplaced(KEY_KIND, ["user:p\u00e4ssword", "k\u00e4the:pass", "j\u00f6rg:\u00fc\u00dfw0rd!", "user:p\u00e4ss\n"].map((login) => ["", header + base64(login), " after"]));
  NONE(["user:p\u00e4ss\u0085x", "us\u00a0r:p\u00e4ss", "p\u00e4ssword"].map((text) => header + base64(text)));
});

test("a home folder path with a small users is found after a drive only", () => {
  const users = ["users", "janedoe"].join("/");
  assertReplaced("home folder path", [
    ["in ", ["C:", "users", "janedoe"].join("\\"), "\\work"],
    ["in ", ["D:", "users", "janedoe"].join("\\"), "\\work"],
    ['"', ["c:", "users", "janedoe"].join("\\\\"), '\\\\work"'],
    ...["c:/", "/c/", "/mnt/c/", "/mnt/d/", "//wsl$/Ubuntu/mnt/c/"].map((drive) => ["in ", drive + users, "/work"])
  ]);
  // A folder with a capital or `home` counts after each letter.
  assertReplaced("home folder path", ["Users", "home"].map((folder) => ["in ", ["/d", folder, "janedoe"].join("/"), "/work"]));
  // Before a second home folder, a small `users` starts no find.
  const homes = [["", "home", "janedoe"], ["", "Users", "janedoe"], ["", "mnt", "c", "Users", "janedoe"], ["C:", "Users", "janedoe"]];
  assertReplaced("home folder path", homes.map((home) => [["c:", "users", ""].join("/"), home.join("/"), "/work"]));
  // With one slash between them, `home` is the name.
  assertReplaced("home folder path", [["in ", ["c:", "users", "home"].join("/"), "/work"]]);
  NONE([
    ...["/", "path:/", "GET:/", "GET /", "/api/", "/api/c/", "https://x.io/", "https://x.io/c1/", "https://x.io/c/"].map((start) => start + users),
    ["c:", "users", "runner"].join("/"),
    ["c:", "users", "", "home", "<name>"].join("/"),
    // One letter is a drive in Git Bash, but most often a part of a web address.
    ...["curl /a/", "${base}/v/", "(/v/"].map((start) => start + users)
  ]);
});

test("a marker of the script makes no find of the text after it", () => {
  const hash = "4e7b4a0c1d".repeat(4);
  for (const { kind } of PATTERNS) {
    const text = `[removed: ${kind}]: ${hash}`;
    assert.deepEqual(findSensitive(text), [], text);
  }
  for (const home of [["", "home", "janedoe"].join("/"), ["C:", "Users", "janedoe"].join("\\")]) {
    const cleaned = redacted(`${TOK}="${home} ${VALUE}"`);
    assert.ok(cleaned.includes("[removed: "), cleaned);
    assert.deepEqual(findSensitive(cleaned), [], cleaned);
  }
  // In a path a marker is a part of the path.
  for (const { kind } of PATTERNS) {
    for (const text of [`ghcr.io/acme/[removed: ${kind}]@sha256:${hash}`, `https://x.io/[removed: ${kind}]-${ID}`]) {
      assert.deepEqual(findSensitive(`${TOK}: "${text}"`), [], text);
    }
  }
  // It adds no letter to a list of short codes.
  for (const { kind } of PATTERNS) {
    for (const text of [`[removed: ${kind}]@PRD1-DB2-K8S3-EU4`, `PRD1-DB2#K8S3-EU4-[removed: ${kind}]`, `PRD1!DB2-K8S3-EU4-[removed: ${kind}]`]) {
      assert.deepEqual(findSensitive(`${TOK}: "${text}"`), [], text);
    }
  }
  // Any other marker hides nothing after it.
  for (const { kind } of PATTERNS.filter((pattern) => pattern.kind !== "home folder path")) {
    assertReplaced(KEY_KIND, [["", `${TOK}: "[removed: ${kind}] ${VALUE}"`]]);
  }
});

const WSL_HOMES = [
  ["", "mnt", "c", "Users", "janedoe"].join("/"),
  ["", "", "wsl.localhost", "Ubuntu", "mnt", "c", "Users", "janedoe"].join("\\"),
  ["", "", "wsl$", "Ubuntu", "mnt", "c", "Users", "janedoe"].join("/"),
  ...["\\", "\\\\"].flatMap((slash) =>
    ["wsl$", "wsl.localhost", "WSL.LOCALHOST"].map((host) => slash + ["", host, "Ubuntu-24.04", "home", "janedoe"].join(slash))
  )
];

test("a home folder path of WSL is found in both spellings", () => {
  assertReplaced("home folder path", WSL_HOMES.map((home) => ["in ", home, `${home[0]}work`]));
  assert.ok(WSL_HOMES.every((home) => findSensitive(home)[0].group === "private"));
});

test("a new form of a secret stops the export, and a home folder path of WSL is only replaced", () => {
  for (const [kind, text] of [
    [KEY_KIND, `my-${TOK}: ${VALUE}`],
    [KEY_KIND, `| ${AUTH} | ${BASIC}${base64("user:pass")} |`],
    ["bearer token", `| ${AUTH} | ${BEARER}${VALUE} |`]
  ]) {
    const root = makeRoot();
    const finds = path.join(makeTempDir(), "finds.json");
    const state = ONE();
    state.issues[0].body = `## Problem\n\n${text}`;
    assert.equal(runExport(root, state, { finds }).code, 4, kind);
    assert.deepEqual(tree(root), []);
    assert.deepEqual(JSON.parse(fs.readFileSync(finds, "utf8")).map((find) => find.kind), [kind]);
  }
  const root = makeRoot();
  const state = ONE();
  state.issues[0].body = `## Problem\n\n${WSL_HOMES.join("\n")}`;
  assert.equal(runExport(root, state, { finds: path.join(makeTempDir(), "finds.json") }).code, 0);
  const written = Object.values(snapshot(root)).join("\n");
  assert.ok(written.includes("[removed: home folder path]") && !written.includes("janedoe"));
});

test("a long line is checked in little time", () => {
  const long = (part) => part.repeat(Math.ceil(50_000 / part.length));
  const lines = ['"', "'", "/", "\\", " ", `${PASS}=`, `${PASS} `, `${PASS}="`, `${PASS}="\\`, `${PWD}\${`, "_token "].map(long);
  lines.push(`${PASS}="${long('"')}`, `${PASS}="${long("\\")}`, `${PASS}=${long(" ")}`, `${PASS}=a${long(",")}`, `${AUTH}: ${BEARER}${long(" ")}`);
  const header = `${AUTH}: `;
  lines.push(...[`${TOK}={`, `${TOK}="${VALUE} `, `${AUTH}<`, `${AUTH}|`, `${header}<a>`, header + BASIC].map(long));
  lines.push(...[`${TOK}=${VALUE} `, `${TOK}="${VALUE}" `, `${TOK}=${VALUE}:`, `${header}${BEARER}${VALUE} `].map(long)); // finds
  lines.push(...[`${TOK}=pageState2Fallback:`, `${TOK}="page state ${TOK}:' `, `${header}${BASIC}dXNlcg== `].map(long)); // failed values
  lines.push(...[`[removed: GitHub ${TOK}]: `, `${TOK}: 1234-`, `${TOK}=" `].map(long));
  lines.push(...[["", TOK], [`${TOK}=`, "a-"], [`${TOK}=`, "A1-"], [header + BEARER, "_"]].map(([start, part]) => start + long(part)));
  lines.push(...["/mnt/c/", "/mnt", "\\\\wsl$\\", "\\\\wsl$\\a\\"].map(long));
  lines.push(...[header + BEARER.trim() + "<", `${header}${BEARER}<a>`, `${header}${BASIC}** `].map(long));
  lines.push(`${TOK}=aaaaaaaaaaaa:`.repeat(16_000));
  lines.push(...[`${TOK}: Xk9/`, `${TOK}="[removed: email address] `, `${AUTH}</td> `, `${AUTH}> |`].map(long));
  lines.push(...[`${AUTH}_|`, `${header}${BEARER}|_`, `${header}${BASIC}<b>|`, `${TOK}="a?b=`, `${TOK}="\\n`].map(long));
  lines.push(header + BEARER + long("|"));
  lines.push(...[`${header}${BEARER}<`, `${header}${BASIC}&nbsp;`, `${AUTH}&#160;`, `${TOK}="\\n.a`].map(long), header + BEARER + long("&nbsp;"), header + BEARER + long("<"));
  const gap = " ".repeat(100);
  lines.push(...[" ", "\t", " \t", "* ", `*${gap}`].flatMap((part) => [`${TOK}:${long(part)}`, `${TOK}${long(part)}:`]));
  lines.push(...[`${TOK}:${gap}`, `${TOK}${gap}=${gap}`, `${TOK}:${`*${gap}`.repeat(6)}`, `${TOK}="a|`].map(long));
  lines.push(...[`${TOK}="/${"\\na=".repeat(700)}" `, `${TOK}="/${"\\n".repeat(1_400)}" `].map(long));
  // Spaces inside the marks, and a value of many parts.
  lines.push(...[" ", "\t"].flatMap((part) => [`${TOK}${long(part)}}:`, `${TOK}={${long(part)}`]));
  lines.push(...[`${TOK}${gap}}}:`, `${TOK}={{${gap}`, `${TOK} }}={{ `, `${TOK}=aaaaaaaaaaaa.`, `${TOK}=aaaaaaaaaaaa/`, `${TOK}=aaaaaaaaaaaa?`].map(long));
  lines.push(`${TOK}:${"a!".repeat(50_000)}.(`, `${TOK}:aaaaaaaaaaaa${long(".a!")}(`, ...[`${TOK}=${"a".repeat(4_400)}.b(`].map(long));
  lines.push(`${PWD}\${A_B_CD} `.repeat(110_000), `${PASS}=`.repeat(7_222), `${SECRET}:`.repeat(29_000), PWD.repeat(37_000));
  const dir = makeTempDir();
  const file = path.join(dir, "file.txt");
  const terms = path.join(makeTempDir(), "terms.txt");
  fs.writeFileSync(file, lines.join("\n"));
  fs.writeFileSync(terms, "home\n");
  // A scan that is stopped at the time limit has no exit code.
  const { status, stdout, stderr } = run(process.execPath, [SCRIPT, "scan", "--terms", terms, file], { cwd: dir, timeout: 5000 });
  assert.deepEqual([status, stderr, stdout.trim().split("\n").at(-1)], [1, "", `${file}:${lines.length}: connection string`]);
});

test("many header names with tags on their own lines are checked in little time", () => {
  const text = `${AUTH}: <a>\n`.repeat(2_500) + `${AUTH}: ${"<a>\n".repeat(12_500)}`;
  const start = performance.now();
  assert.deepEqual(findSensitive(text), []);
  assert.ok(performance.now() - start < 5000);
});

test("a long text that repeats one short part is checked in a second", () => {
  const parts = ["a", "a.", "a_", "a-", ".b", "a.b", "a@", "@a.", "a@a.", "eyJ-", `eyJ-${"a".repeat(10)}.`, "http://", "http://a:", "http://a:a"];
  parts.push(["-----BEGIN ", "PRIVATE KEY-----"].join(""), "-----BEGIN ", "sk-", "sk-ant-", "ghp_", "AKIA", "AIza", "ya29.", "1//0", "GOCSPX-", "AQ.", "xoxb-", "?sig=", "Cookie:", "Cookie: a=");
  parts.push(PWD, `${PASS}=`, "_token", `${TOK}:`, AUTH, `${AUTH}: ${BEARER}`, `${AUTH}: ${BASIC}`, "+1 555 123 ", "/home/");
  parts.push(`${["a", "b.co"].join("@")}\n`); // finds
  parts.push(...["a&", "a*", "a$", "aaaaaaaaaaaa&a", `${VALUE}&${TOK}=`, "[", "(\"", `[${VALUE}`].map((part) => `${TOK}=${part}`));
  parts.push(...[" ", " *", " )", "</b> ", "</", ": a|", ": a.b<c>[] ", ": |\n ", ": |\n a:", ":=", "=>"].map((part) => TOK + part));
  parts.push(...[": Array<", ": a<a<string|", ": string|a", "?: text[", " >", ": [\"a", ": ([a ", ": |\n a "].map((part) => TOK + part));
  parts.push(...[": |\n\n", ": |\n \n"].map((part) => TOK + part), "c:/users//");
  parts.push(...[": |- #", ": |- # a\n ", ": a = \"", ": a|a = ", ": a = ((", ": str|a = a", ": [a][", " >>"].map((part) => TOK + part));
  parts.push(...[`: ${"id".repeat(20)}`, ": &'a a = \"", ": &'a ", ": *a? = (("].map((part) => TOK + part));
  parts.push(`<${TOK} >`, `</${TOK}>`, `<a-${TOK} > `, "/c/users/", "RS256&");
  parts.push("a&", "a*a", " *", "</b>", `${AUTH}: ${BASIC}a+R0`, "c:/users/", "/mnt/c/users/", "c:");
  // Each part is written before its check, so the last one is the slow one also when the time limit stops the run.
  const script =
    `import fs from "node:fs";\nimport { findSensitive } from ${JSON.stringify(pathToFileURL(SCRIPT).href)};\n` +
    `for (const part of ${JSON.stringify(parts)}) {\n` +
    '  fs.writeSync(1, JSON.stringify(part) + "\\n");\n' +
    "  const text = part.repeat(Math.ceil(65_536 / part.length)).slice(0, 65_536);\n" +
    "  const start = performance.now();\n  findSensitive(text);\n" +
    "  if (performance.now() - start > 1000) process.exit(1);\n}";
  const { status, stdout, stderr } = run(process.execPath, ["--input-type=module", "-e", script], { timeout: 30_000 });
  assert.equal(status, 0, `slow part: ${stdout.trim().split("\n").at(-1)} ${stderr}`);
});

test("the patterns with an optional part find the same as the patterns without it", () => {
  const plain = {
    JWT: /\beyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/g,
    "URL with a password": /\b[a-z][a-z0-9+.-]*:\/\/[^\s/:@]+:[^\s/@]+@/gi,
    "email address": /[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}/g
  };
  const kinds = Object.keys(plain);
  const sets = [
    ["eyJ", "eyJabcdefghij", "eyJabcdefghij", ".eyJabcdefghij", ".eyJabcdefghij", ".eyJ", ".", ".0123456789", "-", "_", " ", "a", "/"],
    ["a", "1", "+.-", "://", "a://", "a://", "://b", ":", ":b", ":b", "@", "@", "/", "x:y@", " ", "_", "B", "é", "\n"],
    ["a", "b1", "A", ".", "_", "-", "%", "+", "@", "@", ".co", " ", "@a.b", "é", "/", "\n"]
  ];
  sets.push(sets.flat());
  let seed = 1;
  const random = (below) => (seed = (seed * 48_271) % 2_147_483_647) % below;
  const texts = Array.from({ length: 30_000 }, (_, at) => {
    const set = sets[at % sets.length];
    return Array.from({ length: 1 + random(30) }, () => set[random(set.length)]).join("");
  });
  // The second URL starts inside the address of the first one, which has no password.
  const inner = ["x://", "user:", "hunter2pass", "@"].join("");
  texts.push(`https://${inner}host`);

  const changed = PATTERNS.filter(({ kind }) => kinds.includes(kind));
  const now = changed.map(({ re }) => re);
  let expected;
  try {
    changed.forEach((pattern) => (pattern.re = plain[pattern.kind]));
    expected = texts.map((text) => findSensitive(text));
  } finally {
    changed.forEach((pattern, at) => (pattern.re = now[at]));
  }
  texts.forEach((text, at) => assert.deepEqual(findSensitive(text), expected[at], JSON.stringify(text)));
  assert.deepEqual(expected.at(-1).map(({ kind, value }) => [kind, value]), [["URL with a password", inner]]);
  for (const kind of kinds) {
    const count = expected.filter((finds) => finds.some((find) => find.kind === kind)).length;
    assert.ok(count > 1000, `${kind}: ${count} texts with a find`);
  }
});

test("each find has the line on which it starts", () => {
  const key = ["-----BEGIN ", "PRIVATE KEY-----\nMIIEow\n", "-----END ", "PRIVATE KEY-----"].join("");
  const text = `one\n${EMAIL} and ${EMAIL_2}\n\n${key} ${EMAIL}\n${TOKEN}`;
  assert.deepEqual(findSensitive(text).map(({ kind, line }) => [kind, line]), [
    ["email address", 2],
    ["email address", 2],
    ["private key", 4],
    ["email address", 6],
    ["GitHub token", 7]
  ]);
});

// Bytes that are no UTF-8 and no UTF-16 with its mark.
const NOT_TEXT = {
  "UTF-16 with no mark": Buffer.from("some text\n", "utf16le"),
  "an odd byte count": Buffer.concat([utf16("some text\n"), Buffer.from([0x41])]),
  "half a surrogate pair": utf16("some text \ud83d"),
  "UTF-32": Buffer.from([0xff, 0xfe, 0, 0, 0x74, 0, 0, 0]),
  "broken UTF-8": Buffer.from("caf\xe9 text\n", "latin1"),
  "a NUL": Buffer.from("some\0text\n")
};
const NO_TEXT = "it is not UTF-8 or UTF-16 text; check it by hand";

test("scan and its word list read UTF-16 with its mark, and other bytes give exit 2", () => {
  const dir = makeTempDir();
  const file = path.join(dir, "file.txt");
  const terms = path.join(makeTempDir(), "terms.txt");
  const scan = (...args) => run(process.execPath, [SCRIPT, "scan", ...args], { cwd: dir, timeout: 30_000 });
  for (const encode of [utf16, utf16be]) {
    fs.writeFileSync(file, encode(`one\ntoken ${TOKEN}\n`));
    const found = scan(file);
    assert.deepEqual([found.status, found.stdout.trim()], [1, `${file}:2: GitHub token`]);
    fs.writeFileSync(file, "Only Acme.\n");
    fs.writeFileSync(terms, encode("acme\n"));
    assert.equal(scan("--terms", terms, file).stdout.trim(), `${file}:1: private term`);
  }
  for (const [name, bytes] of Object.entries(NOT_TEXT)) {
    fs.writeFileSync(file, bytes);
    const result = scan(file);
    assert.equal(result.status, 2, name);
    assert.ok(result.stderr.includes(NO_TEXT), name);
  }
  fs.writeFileSync(terms, NOT_TEXT["broken UTF-8"]);
  assert.equal(scan("--terms", terms, SCRIPT).status, 2);
});

test("scan goes on after a file that it cannot read, and gives exit 2", () => {
  const dir = makeTempDir();
  const [bad, good] = ["bad.txt", "good.txt"].map((name) => path.join(dir, name));
  fs.writeFileSync(bad, NOT_TEXT["broken UTF-8"]);
  fs.writeFileSync(good, `token ${TOKEN}\n`);
  const result = run(process.execPath, [SCRIPT, "scan", bad, good], { cwd: dir, timeout: 30_000 });
  assert.equal(result.status, 2);
  assert.equal(result.stderr.trim(), `cannot read ${bad}: ${NO_TEXT}`);
  assert.equal(result.stdout.trim(), `${good}:1: GitHub token`);
});

// Built from parts, so that a commit or a PR that quotes this file does not skip CI.
const SKIP_WORDS = [
  ...[["skip", "ci"], ["ci", "skip"], ["no", "ci"], ["skip", "actions"], ["actions", "skip"]].map((words) => `[${words.join(" ")}]`),
  ...[":", ": "].map((colon) => ["skip-checks", "true"].join(colon))
];

test("scan --merge-message reports the words that skip CI, and scan without it does not", () => {
  const dir = makeTempDir();
  const file = path.join(dir, "message.txt");
  const scan = (...args) => run(process.execPath, [SCRIPT, "scan", ...args], { cwd: dir, timeout: 30_000 });
  for (const words of SKIP_WORDS.flatMap((form) => [form, form.toUpperCase()])) {
    // A trailer is a line of its own; the other forms count anywhere in the message.
    const line = words.startsWith("[") ? `Fix it ${words} now` : words;
    for (const end of ["\n", "\r\n"]) {
      fs.writeFileSync(file, ["Subject", "", line, ""].join(end));
      const found = scan("--merge-message", file);
      assert.deepEqual([found.status, found.stdout.trim(), found.stderr], [1, `${file}:3: words that skip CI`, ""], words);
      const plain = scan(file);
      assert.deepEqual([plain.status, plain.stdout], [0, ""], words);
    }
  }
  const near = [
    ...SKIP_WORDS.filter((words) => words.startsWith("[")).map((words) => words.slice(1, -1)),
    `[${["skip", "tests"].join(" ")}]`,
    `[${["please", "skip", "ci"].join(" ")}]`,
    "skip-checks: false",
    `The trailer ${SKIP_WORDS.at(-1)} stops a run.`,
    "CI runs the tests on each push, and no check is left out."
  ];
  fs.writeFileSync(file, near.join("\n"));
  const result = scan("--merge-message", file);
  assert.deepEqual([result.status, result.stdout], [0, ""]);
});

test("scan --merge-message keeps the other finds and exits, and any other command gives the usage", () => {
  const dir = makeTempDir();
  const file = path.join(dir, "message.txt");
  const terms = path.join(makeTempDir(), "terms.txt");
  const command = (...args) => run(process.execPath, [SCRIPT, ...args], { cwd: dir, timeout: 30_000 });
  fs.writeFileSync(terms, "acme\n");
  fs.writeFileSync(file, `token ${TOKEN}\nOnly Acme.\n${SKIP_WORDS[0]}\n`);
  const finds = [`${file}:1: GitHub token`, `${file}:2: private term`, `${file}:3: words that skip CI`];
  const both = command("scan", "--merge-message", "--terms", terms, file);
  assert.deepEqual([both.status, both.stdout.trim().split("\n")], [1, finds]);

  const missing = command("scan", "--merge-message", path.join(dir, "missing.txt"), file);
  assert.equal(missing.status, 2);
  assert.match(missing.stderr, /^cannot read /);
  assert.deepEqual(missing.stdout.trim().split("\n"), [finds[0], finds[2]]);

  for (const args of [[], ["scan"], ["exports"], ...["check", "export", "build"].map((name) => [name, "--merge-message", file])]) {
    const refused = command(...args);
    assert.equal(refused.status, 2, args.join(" "));
    assert.match(refused.stderr, /^usage: /, args.join(" "));
  }
});

test("check reads UTF-16 with its mark, and names each file that is no text", () => {
  const root = makeRoot();
  assert.equal(runExport(root, ONE()).code, 0);
  fs.mkdirSync(path.join(root, "docs/decisions"), { recursive: true });
  const record = "docs/decisions/0001-a.md";
  const text = `# 0001. A\n\n- Status: accepted\n- Date: 2026-11-15\n\nMail ${EMAIL}.\n`;
  const raw = read(root, RAW_ISSUE);
  const line = raw.split("\n").length;
  for (const encode of [utf16, utf16be]) {
    fs.writeFileSync(path.join(root, record), encode(text));
    fs.writeFileSync(path.join(root, RAW_ISSUE), encode(`${raw}Mail ${EMAIL}.\n`));
    const problems = check(root);
    assert.ok(problems.includes(`${record}:6: email address`), problems.join("\n"));
    assert.ok(problems.includes(`${RAW_ISSUE}:${line}: email address`), problems.join("\n"));
  }
  fs.writeFileSync(path.join(root, RAW_ISSUE), raw);
  for (const [name, bytes] of Object.entries(NOT_TEXT)) {
    fs.writeFileSync(path.join(root, record), bytes);
    assert.ok(check(root).includes(`${record}: ${NO_TEXT}`), name);
  }

  // A broken raw copy and a broken generated page do not hide a find in a later file.
  const bad = Buffer.from([0xe9, 0x0a]);
  const page = "docs/history/open.md";
  fs.writeFileSync(path.join(root, record), text);
  fs.appendFileSync(path.join(root, RAW_ISSUE), bad);
  fs.appendFileSync(path.join(root, page), bad);
  const problems = check(root);
  for (const problem of [`${RAW_ISSUE}: ${NO_TEXT}`, `${page}: ${NO_TEXT}`, `${record}:6: email address`]) {
    assert.ok(problems.includes(problem), problems.join("\n"));
  }
});

test("an export reads an acknowledged list in UTF-16, and one that is no text gives exit 2", () => {
  const out = makeTempDir();
  const acknowledged = path.join(out, "acknowledged.json");
  const state = ONE();
  state.pulls[0].body = `${FULL_BODY}\n\nThe token was ${TOKEN}.`;
  const list = JSON.stringify([{ kind: "GitHub token", place: `${URL}/pull/2`, sha256: sha256(TOKEN) }]);
  for (const encode of [utf16, utf16be]) {
    fs.writeFileSync(acknowledged, encode(list));
    assert.equal(runExport(makeRoot(), state, { acknowledged }).code, 0);
  }
  fs.writeFileSync(acknowledged, Buffer.from(list, "utf16le"));
  const refused = runExport(makeRoot(), state, { acknowledged });
  assert.equal(refused.code, 2);
  assert.ok(refused.log.includes(NO_TEXT), refused.log);
});

test("a kept copy that is no text stops the export, and a secret in it or in a later copy still gives exit 4", () => {
  const root = makeRoot();
  const state = { issues: [issue(1), issue(5), issue(6)], pulls: [pull(2)] };
  assert.equal(runExport(root, state).code, 0);
  const later = "docs/history/github/2026/11/issue-006.md";
  const laterText = read(root, later);
  const finds = path.join(makeTempDir(), "finds.json");
  // Issue 1 is still on GitHub. Issues 5 and 6 are gone from it.
  const next = { ...state, issues: [issue(1)] };
  for (const file of [RAW_ISSUE, "docs/history/github/2026/11/issue-005.md"]) {
    const good = fs.readFileSync(path.join(root, file));
    const text = good.toString("utf8");
    const forms = [
      (more) => Buffer.from(`${text}caf\xe9${more}\n`, "latin1"),
      (more) => Buffer.concat([utf16(`${text}${more}\n`), Buffer.from([0x41])]),
      (more) => Buffer.from(`${text}${more}\n`, "utf16le")
    ];
    const attempt = (bytes) => {
      fs.writeFileSync(path.join(root, file), bytes);
      const before = snapshot(root);
      const result = runExport(root, next, { finds });
      assert.deepEqual(snapshot(root), before);
      assert.ok(!result.log.includes(TOKEN) && (!fs.existsSync(finds) || !fs.readFileSync(finds, "utf8").includes(TOKEN)));
      return result;
    };
    for (const form of forms) {
      const clean = attempt(form(""));
      assert.equal(clean.code, 2, clean.log);
      assert.ok(clean.log.includes(`${file}: ${NO_TEXT}`), clean.log);
      assert.equal(attempt(form(` token ${TOKEN}`)).code, 4);
      fs.writeFileSync(path.join(root, later), `${laterText}token ${TOKEN}\n`);
      assert.equal(attempt(form("")).code, 4);
      fs.writeFileSync(path.join(root, later), laterText);
    }
    fs.writeFileSync(path.join(root, file), good);
  }
  assert.equal(runExport(root, next).code, 0);
});

// ---------------------------------------------------------------------------------------------
// From copilot-plugin-cc

test("the tickets of the port share one spec folder; another ticket with no folder has none", () => {
  const state = {
    issues: [2, 7, 31].map((number) => issue(number)),
    pulls: [pull(3, { ticket: 2 }), pull(8, { ticket: 7 }), pull(32, { ticket: 31 })]
  };
  const notes = (root, number) => /^- Planning notes: (.*)$/m.exec(read(root, `docs/history/2026/11/ticket-${number}.md`))[1];
  const root = makeRoot();
  const folder = ".specify/specs/002-antigravity-plugin-port";
  fs.mkdirSync(path.join(root, folder), { recursive: true });
  assert.equal(runExport(root, state).code, 0);
  for (const number of ["002", "007"]) {
    assert.equal(notes(root, number), `[\`${folder}/\`](../../../../${folder})`);
  }
  assert.equal(notes(root, "031"), "none in the repo");
  // With no shared spec in the repo, #7 has none either.
  const bare = makeRoot();
  assert.equal(runExport(bare, state).code, 0);
  assert.equal(notes(bare, "007"), "none in the repo");
});

test("a commit with no package.json has no version, and a failed look for it stops the export", () => {
  const root = makeRoot();
  const state = { ...ONE(), noPackage: [SHA("a"), `${SHA("a")}^`] };
  const none = runExport(root, state);
  assert.equal(none.code, 0, none.log);
  assert.ok(!none.calls.some((call) => call.startsWith("git show")));
  assert.equal(parseTop(read(root, RAW_PULL)).version_set, null);
  const before = snapshot(root);
  assert.equal(runExport(root, { ...state, fail: (tool, args) => tool === "git" && args[0] === "ls-tree" }).code, 2);
  assert.deepEqual(snapshot(root), before);
});

test("the old text of a copy that is written again, or of an old path, is checked first", () => {
  const root = makeRoot();
  assert.equal(runExport(root, ONE()).code, 0);
  const clean = read(root, RAW_ISSUE);
  // The text on GitHub does not hold the token, but the copy on disk does.
  for (const file of [RAW_ISSUE, "docs/history/github/2026/10/issue-001.md"]) {
    fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
    fs.writeFileSync(path.join(root, file), `${clean}\n${TOKEN}\n`);
    const before = snapshot(root);
    const finds = path.join(makeTempDir(), "finds.json");
    const stopped = runExport(root, ONE(), { finds });
    assert.equal(stopped.code, 4, stopped.log);
    assert.ok(!stopped.log.includes(TOKEN));
    assert.deepEqual(snapshot(root), before);
    fs.rmSync(path.join(root, file));
    fs.writeFileSync(path.join(root, RAW_ISSUE), clean);
  }
});

test("a pointer to another PR or another section was written by a person, so it stays", () => {
  const root = makeRoot();
  assert.equal(runExport(root, ONE()).code, 0);
  const base = read(root, ENTRY);
  const against = (file) => check(root, { exportBase: "origin/main", changedPaths: () => [ENTRY], gitShow: () => file });
  for (const cite of ["See `## State` in [PR #3](x.md).", "See `## Change` in [PR #2](x.md).", "See the text of [PR #2](x.md)."]) {
    const cited = setField(base, "Left open", cite);
    fs.writeFileSync(path.join(root, ENTRY), cited);
    build(root);
    assert.equal(read(root, ENTRY), cited, cite);
    fs.writeFileSync(path.join(root, ENTRY), base);
    assert.deepEqual(against(cited), [`${ENTRY}: the field "Left open" changed by hand`], cite);
  }
  // A blank field is a gap: the build fills it.
  fs.writeFileSync(path.join(root, ENTRY), setField(base, "Left open", ""));
  build(root);
  assert.equal(read(root, ENTRY), base);
});

test("a link in the record folders is a problem of check", () => {
  const root = makeRoot();
  assert.equal(runExport(root, ONE()).code, 0);
  // A junction needs no extra rights on Windows.
  fs.symlinkSync(makeTempDir(), path.join(root, "docs/history/2026/other"), "junction");
  assert.deepEqual(check(root), ["docs/history/2026/other: a link, not a file"]);
});

// ---------------------------------------------------------------------------------------------
// Only in this repo

test("an entry points to the review rounds of both forms of the round record", () => {
  const forms = {
    old: "## Problem\n\nP.\n\n## Review rounds\n\nTwo rounds. Rejected, with the reason:\n- Codex: a finding: a rare case.",
    // The form of #46: one line for each round and for each rejected finding.
    fixed:
      "## Problem\n\nP.\n\n## Review rounds\n\nReview round (`code-review`, Codex): 1 rounds, last result Codex approve.\n" +
      "- Round 1: Codex needs-attention, 1 finding; 0 fixed, 1 rejected.\n- Rejected: Codex: a finding: rare case: a reason."
  };
  for (const [name, body] of Object.entries(forms)) {
    const root = makeRoot();
    assert.equal(runExport(root, { issues: [issue(1)], pulls: [pull(2, { body })] }).code, 0);
    assert.match(parseEntry(read(root, ENTRY)).fields["Review result"], /^See `## Review rounds` in \[PR #2\]/, name);
    assert.deepEqual(check(root), [], name);
  }
});

test("a repo with no records builds pages that check accepts", () => {
  const root = makeRoot();
  build(root);
  assert.match(read(root, "docs/decisions/README.md"), /\n\nNone\.\n$/);
  assert.deepEqual(check(root), []);
});

test("the history record of this repo is current", () => {
  assert.deepEqual(check(ROOT), []);
});
