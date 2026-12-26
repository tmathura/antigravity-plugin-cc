import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";

import { git, initGitRepo, makeTempDir, run } from "./helpers.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const BUILD = path.join(ROOT, ".claude", "skills", "spec-review-page", "build.py");
const TITLE = "Revue de la spec — été";

// Not uv: it can download a Python, and tests use no network. The Windows Store python3 stub fails
// this probe, and so does a Python older than 3.9, which build.py needs.
const PYTHON = ["python3", "python"]
  .map((name) => run(name, ["-c", "import sys; sys.exit(print(sys.executable) if sys.version_info >= (3, 9) else 1)"]))
  .find((probe) => probe.status === 0)?.stdout.trim();
const skip = PYTHON ? false : "no Python 3.9 or later as python3 or python on the PATH";

function makeSpec(files) {
  const dir = makeTempDir("spec-review-page-test-");
  const spec = path.join(dir, "spec");
  fs.mkdirSync(spec);
  for (const [name, text] of Object.entries(files)) {
    fs.writeFileSync(path.join(spec, name), text, "utf8");
  }
  return { dir, spec, page: path.join(spec, "review.md") };
}

// spawnSync blocks the event loop, so a node:test timeout could not stop a build that hangs (on a
// FIFO, say); the child gets its own limit instead.
const BUILD_TIMEOUT = 30_000;

// The build finds this file on the PATH as `gh`. It cannot run (gh.exe is no script), so the wrapper
// below answers in its place. The search on the PATH and the call itself are the build's own code.
const GH_NAME = process.platform === "win32" ? "gh.exe" : "gh";
function makeGhFolder(folder) {
  fs.mkdirSync(folder, { recursive: true });
  fs.writeFileSync(path.join(folder, GH_NAME), "", { mode: 0o755 });
  return folder;
}
const TOOLS = makeTempDir("spec-review-page-tools-");
const GH_FOLDER = makeGhFolder(path.join(TOOLS, "bin"));
const WRAPPER = path.join(TOOLS, "wrapper.py");
fs.writeFileSync(WRAPPER, String.raw`
import html, json, os, re, runpy, subprocess, sys
real = subprocess.run

def run(argv, **kw):
    if os.path.basename(argv[0]) != "${GH_NAME}":
        return real(argv, **kw)
    mode = os.environ["FAKE_GH"]
    assert mode != "must not run", "the page was sent"
    assert os.path.isabs(argv[0]), argv
    assert argv[1:] == ["api", "markdown", "--hostname", "github.com", "--input", "-"], argv
    assert not kw.get("shell") and kw["timeout"] == 120 and "GH_DEBUG" not in kw["env"], kw
    body = json.loads(kw["input"])
    assert set(body) == {"mode", "text"} and body["mode"] == "markdown", body
    if mode == "hangs":
        # A real process that the build's own call has to stop, with a shorter limit.
        return real([sys.executable, "-c", "import time; time.sleep(60)"], **{**kw, "timeout": 1})
    if mode == "cannot start":
        raise PermissionError(13, "Permission denied")
    if mode == "no login":
        return subprocess.CompletedProcess(argv, 4, b"", b"To get started, run gh auth login\nsecond line\n")
    if mode == "page changes":
        with open(os.path.join(sys.argv[1], "review.md"), "w") as f:
            f.write("written by hand\n")
    # As the real renderer: Markdown in a fence, a code span, a <summary> or directly after one stays
    # as escaped text.
    fence = r"^(\x60{3,}|~{3,})[^\n]*\n.*?(?:^\1$|\Z)"
    span = r"(?<!\x60)(\x60+)(?!\x60)(?:(?!\n\n).)+?(?<!\x60)\2(?!\x60)"
    summary = r"(?<=<summary>).*?(?=</summary>)|(?<=</summary>\n)[^\n]+"
    link = r"\[(?:\\.|[^\]\\])*\]\((?P<url>[^)\s]+)(?: \"(?P<title>[^\"]*)\")?\)"
    heading = r"^\#\# (?P<heading>[^\n]+)$"

    def answer(m):
        if m["heading"]:
            return f'<h2>{m["heading"]}</h2><a href="#x"></a>'
        if m["url"] and mode != "no links":
            return f'<a href="{html.escape(m["url"])}" title="{m["title"] or ""}">x</a>'
        return html.escape(m[0])

    text = body["text"]
    if mode == "no sources":
        text = text[: text.rindex("## Sources")]
    # The real renderer drops the cells after the last column; the tables here have three columns.
    text = re.sub(r"(?m)^(\|(?:[^|\n]*\|){3}).+$", r"\1", text)
    text = re.sub(f"(?ms){fence}|{span}|{summary}|{link}|{heading}", answer, text)
    return subprocess.CompletedProcess(argv, 0, text.encode(), b"")

subprocess.run = run
sys.argv = sys.argv[1:]
runpy.run_path(sys.argv[0], run_name="__main__")
`);

function childEnv(searchPath, gh, extra) {
  // On Windows the variable can be named Path.
  const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => name.toUpperCase() !== "PATH"));
  return { ...env, PATH: searchPath, FAKE_GH: gh, GH_DEBUG: "api", ...extra };
}
const SEARCH_PATH = [GH_FOLDER, path.dirname(process.execPath), process.env.PATH].join(path.delimiter);

function build({ dir, spec }, content, options = {}) {
  const { snapshot = "abc1234", title = TITLE, ticket = "#105", gh = "ok", searchPath = SEARCH_PATH, cwd, env } = options;
  const file = options.file ?? path.join(dir, "content.md");
  fs.writeFileSync(file, content);
  return run(PYTHON, [
    "-B", WRAPPER, BUILD, spec, file,
    "--ticket", ticket, "--title", title, "--snapshot", snapshot, "--date", "2026-10-20"
  ], { cwd, env: childEnv(searchPath, gh, env), timeout: BUILD_TIMEOUT });
}

function assertFails(result, message) {
  assert.equal(result.error?.code, undefined, "the build timed out");
  assert.equal(result.status, 1, result.stderr);
  assert.match(result.stderr, message);
  assert.ok(!result.stderr.includes("Traceback"), result.stderr);
}

function buildOk(ctx, content, options) {
  const result = build(ctx, content, options);
  assert.equal(result.error?.code, undefined, "the build timed out");
  assert.equal(result.status, 0, result.stderr);
  return result;
}

const SPEC_MD = "# Spec\n\nCafé — the first claim.\n";
const GOOD = "## The change\n\nCafé — claim [[cite spec.md:3]]\n";
const WITH_DELTA = `${GOOD}\n## What moved since you last read it\n\nMoved [[cite spec.md:1]]\n`;
const LINK = '[spec.md:3](spec.md?plain=1#L3 "Open the cited line")';
const marker = (snapshot) =>
  `<!-- spec-review-page: generated by .claude/skills/spec-review-page; snapshot: ${snapshot} -->`;
const NO_COMMIT = 'The commit of the last page does not exist any more, so this page has no "What moved" section.';

function makeSpecWithCommit() {
  const ctx = makeSpec({ "spec.md": SPEC_MD });
  initGitRepo(ctx.dir);
  git(ctx.dir, "add", "spec/spec.md");
  git(ctx.dir, "commit", "-m", "Add a spec");
  return { ...ctx, commit: git(ctx.dir, "rev-parse", "--short", "HEAD").trim() };
}

test("a Python is on the PATH in CI", { skip: !process.env.CI }, () => {
  assert.ok(PYTHON, "CI must run the spec-review-page build tests");
});

test("the build writes a page with the marker, the title, a link for each citation and the sources", { skip }, () => {
  const ctx = makeSpec({ "spec.md": SPEC_MD, "a b.md": "one\n" });
  const result = buildOk(ctx, GOOD);
  assert.match(result.stdout, /^files: 2   citations: 1   missing anchors: 0\r?$/m);
  assert.ok(result.stdout.includes("spec.md:   3  Café — the first claim."), result.stdout);
  const page = fs.readFileSync(ctx.page, "utf8");
  assert.equal(page, [
    marker("abc1234"),
    "# Revue de la spec — été",
    "",
    "Ticket \\#105, snapshot `abc1234`, 2026-10-20.",
    "",
    "## The change",
    "",
    `Café — claim ${LINK}`,
    "",
    "## Sources",
    "",
    "- [a b.md](a%20b.md)",
    "- [spec.md](spec.md)",
    ""
  ].join("\n"));
  const last = result.stdout.trimEnd().split(/\r?\n/).at(-1);
  assert.equal(last, `wrote ${ctx.page.replaceAll(path.sep, "/")}  (${Buffer.byteLength(page).toLocaleString("en-US")} bytes)`);
  assert.deepEqual(fs.readdirSync(ctx.spec).sort(), ["a b.md", "review.md", "spec.md"], "no temp file is left");
});

test("markup in the ticket and the title is escaped, and a line break does not end the title", { skip }, () => {
  const ctx = makeSpec({ "spec.md": SPEC_MD });
  buildOk(ctx, GOOD, { ticket: "#1<b>", title: "a_b *c* [d](e) `f` &amp; \\\n## g" });
  const lines = fs.readFileSync(ctx.page, "utf8").split("\n");
  assert.equal(lines[1], "# a\\_b \\*c\\* \\[d\\](e) \\`f\\` \\&amp; \\\\ \\#\\# g");
  assert.ok(lines[3].startsWith("Ticket \\#1\\<b\\>, "), lines[3]);
});

test("a citation of a file in a subfolder has its path escaped, and its label too", { skip }, () => {
  const ctx = makeSpec({ "spec.md": SPEC_MD });
  fs.mkdirSync(path.join(ctx.spec, "été 1"));
  fs.writeFileSync(path.join(ctx.spec, "été 1", "a_(b)#[c].md"), "one\ntwo\n");
  const result = buildOk(ctx, "[[cite été 1/a_(b)#[c].md:2]] and again [[cite été 1/a_(b)#[c].md:2]]\n");
  const link = '[été 1/a\\_(b)\\#\\[c\\].md:2](%C3%A9t%C3%A9%201/a_%28b%29%23%5Bc%5D.md?plain=1#L2 "Open the cited line")';
  assert.ok(fs.readFileSync(ctx.page, "utf8").includes(`${link} and again ${link}`));
  assert.match(result.stdout, /citations: 1 /);
});

test("a second build reads the snapshot of the page and does not count the page as a source", { skip }, () => {
  const ctx = makeSpecWithCommit();
  buildOk(ctx, GOOD, { snapshot: `${ctx.commit}-wip` });
  const result = buildOk(ctx, WITH_DELTA, { snapshot: "def5678" });
  assert.ok(result.stdout.includes(`previous page snapshot: ${ctx.commit}-wip `), result.stdout);
  assert.match(result.stdout, /files: 1 /);
  const page = fs.readFileSync(ctx.page, "utf8");
  assert.ok(page.startsWith(`${marker("def5678")}\n`));
  assert.ok(page.includes("## What moved since you last read it"));
  assert.ok(!page.includes(NO_COMMIT));
  assert.ok(!page.includes("review.md"), "the page is not in its own Sources list");
});

test("a page with CRLF line ends is still a page of the build", { skip }, () => {
  const ctx = makeSpec({ "spec.md": SPEC_MD });
  fs.writeFileSync(ctx.page, `${marker("def5678")}\r\n# T\r\n`);
  assert.match(buildOk(ctx, GOOD).stdout, /previous page snapshot: def5678 /);
});

test("a review.md in a subfolder is a source", { skip }, () => {
  const ctx = makeSpec({ "spec.md": SPEC_MD });
  fs.mkdirSync(path.join(ctx.spec, "notes"));
  fs.writeFileSync(path.join(ctx.spec, "notes", "review.md"), "one\n");
  assert.match(buildOk(ctx, "[[cite notes/review.md:1]]\n").stdout, /files: 2 /);
});

test("a folder that holds only the page has no source", { skip }, () => {
  assertFails(build(makeSpec({ "Review.MD": `${marker("abc1234")}\n` }), GOOD), /no Markdown files/);
});

test("What moved with no previous page fails", { skip }, () => {
  const ctx = makeSpec({ "spec.md": SPEC_MD });
  assertFails(build(ctx, WITH_DELTA), /there is no previous page/);
  assert.ok(!fs.existsSync(ctx.page));
  buildOk(ctx, "```markdown\n## What moved since you last read it\n```\n");
});

test("a page whose old commit is gone builds and gives the reason, but What moved fails", { skip }, () => {
  const ctx = makeSpecWithCommit();
  buildOk(ctx, GOOD, { snapshot: "0000000" });
  const before = fs.readFileSync(ctx.page, "utf8");
  assertFails(build(ctx, WITH_DELTA), /the commit of the previous page does not exist/);
  assert.equal(fs.readFileSync(ctx.page, "utf8"), before);
  assert.ok(buildOk(ctx, GOOD).stdout.includes(NO_COMMIT));
  assert.ok(fs.readFileSync(ctx.page, "utf8").includes(`\n\n${NO_COMMIT}\n\n`));
});

test("a second build with the same snapshot keeps the reason, and one with another snapshot drops it", { skip }, () => {
  const ctx = makeSpecWithCommit();
  const same = { snapshot: ctx.commit };
  buildOk(ctx, GOOD, { snapshot: "0000000" });
  buildOk(ctx, GOOD, same);
  const first = fs.readFileSync(ctx.page, "utf8");
  assert.ok(first.includes(`\n\n${NO_COMMIT}\n\n`));
  buildOk(ctx, GOOD, same);
  assert.equal(fs.readFileSync(ctx.page, "utf8"), first);
  assertFails(build(ctx, WITH_DELTA, same), /the commit of the previous page does not exist/);
  buildOk(ctx, WITH_DELTA, { snapshot: "def5678" });
  assert.ok(!fs.readFileSync(ctx.page, "utf8").includes(NO_COMMIT));
});

test("line numbers count LF as git and grep do, CRLF counts once, and a BOM is dropped", { skip }, () => {
  const ctx = makeSpec({ "spec.md": "\ufeff# Spec\r\n\r\nx\fy\u2028y\r\nz\rw\r\r\nlast\n" });
  const { stdout } = buildOk(ctx, "\ufeff[[cite spec.md:1]]\r\n[[cite spec.md:3]]\r\n[[cite spec.md:4]] [[cite spec.md:5]]\r\n");
  // Characters that could break a line on screen are shown as symbols, so line numbers still match.
  for (const line of ["1  # Spec", "3  x␌y␤y", "4  z␍w␍", "5  last"]) {
    assert.ok(stdout.includes(`spec.md:   ${line}`), stdout);
  }
  const page = fs.readFileSync(ctx.page, "utf8");
  assert.ok(!page.includes("\ufeff") && !page.includes("\r"));
});

test("every control and separator character in a cited line is shown as a symbol", { skip }, () => {
  const ch = (...codes) => String.fromCharCode(...codes);
  // NUL, ESC, backspace, VT, FS, US, DEL, C1 edges and middle, NEL, LS, PS, an RLO; a tab stays.
  const raw = `a${ch(0x00, 0x1b, 0x08, 0x0b, 0x1c, 0x1f, 0x7f, 0x80, 0x90, 0x9f, 0x85, 0x2028, 0x2029, 0x202e)}\tb`;
  const shown = `a${ch(0x2400, 0x241b, 0x2408, 0x240b, 0x241c, 0x241f, 0x2421, 0x2426, 0x2426, 0x2426, 0x2424, 0x2424, 0x2424, 0xfffd)}\tb`;
  const ctx = makeSpec({ "spec.md": `# Spec\n${raw}\n` });
  const result = buildOk(ctx, "[[cite spec.md:2]]\n");
  assert.ok(result.stdout.includes(`spec.md:   2  ${shown}`), result.stdout);
});

test("the counts skip details bodies, diagram text and citations, and a tag in code is no tag", { skip }, () => {
  const ctx = makeSpec({ "spec.md": SPEC_MD });
  const content = [
    "one `<details>` three [[cite spec.md:3]]", "",
    "```mermaid", "graph LR", "  a-->b", "```", "",
    "```html", "<details>", "```", "",
    "<DETAILS><summary>no</summary>", "",
    "~~~mermaid", "graph TD", "~~~", "",
    "not counted", "", "</DETAILS>", "",
    "five", "", "````Mermaid", "graph TD", "```", "x", "````", ""
  ].join("\n");
  const { stdout } = buildOk(ctx, content);
  assert.match(stdout, /open-section words: 5 /);
  assert.match(stdout, /open diagrams: 2 /);
});

test("a refresh over a read-only page leaves no temp file", { skip }, () => {
  const ctx = makeSpec({ "spec.md": SPEC_MD });
  buildOk(ctx, GOOD);
  fs.chmodSync(ctx.page, 0o444);
  const result = build(ctx, GOOD);
  fs.chmodSync(ctx.page, 0o644);
  // Windows refuses to replace a read-only file; POSIX replaces it. Either way nothing is left behind.
  if (process.platform === "win32") {
    assertFails(result, /not written: /);
  } else {
    assert.equal(result.status, 0, result.stderr);
  }
  assert.deepEqual(fs.readdirSync(ctx.spec).sort(), ["review.md", "spec.md"]);
});

for (const [gh, message] of [
  ["no login", /^not written: gh api markdown ended with exit 4: To get started, run gh auth login\r?\n$/],
  ["hangs", /took more than 120 seconds/],
  ["cannot start", /cannot run .*: Permission denied/],
  ["no links", /does not show each citation as a link: spec\.md\?plain=1#L3\./],
  ["no sources", /does not show the Sources list/]
]) {
  test(`a gh with the result "${gh}" fails and keeps the previous page`, { skip }, () => {
    const ctx = makeSpec({ "spec.md": SPEC_MD });
    buildOk(ctx, GOOD);
    const before = fs.readFileSync(ctx.page, "utf8");
    assertFails(build(ctx, `${GOOD}\nMore.\n`, { gh }), message);
    assert.equal(fs.readFileSync(ctx.page, "utf8"), before);
    assert.deepEqual(fs.readdirSync(ctx.spec).sort(), ["review.md", "spec.md"]);
  });
}

for (const [name, first] of [["a new page", false], ["a refresh", true]]) {
  test(`${name} does not replace a page that someone writes while the renderer runs`, { skip }, () => {
    const ctx = makeSpec({ "spec.md": SPEC_MD });
    if (first) buildOk(ctx, GOOD);
    assertFails(build(ctx, GOOD, { gh: "page changes" }), /the file changed while the build ran/);
    assert.equal(fs.readFileSync(ctx.page, "utf8").trim(), "written by hand");
    assert.deepEqual(fs.readdirSync(ctx.spec).sort(), ["review.md", "spec.md"]);
  });
}

// Made here from parts, so that no text in this file looks like a secret.
const SECRET = ["gh", "p_", "a1".repeat(18)].join("");
for (const [name, content, title] of [
  ["the content", `${GOOD}\n${SECRET}\n`, TITLE],
  ["the title", GOOD, SECRET]
]) {
  test(`a secret in ${name} stops the build before the page is sent, and is not repeated`, { skip }, () => {
    const ctx = makeSpec({ "spec.md": SPEC_MD });
    const temp = path.join(ctx.dir, "temp");
    fs.mkdirSync(temp);
    const env = { TMPDIR: temp, TEMP: temp, TMP: temp };
    const result = build(ctx, content, { title, gh: "must not run", env });
    assertFails(result, /not sent to GitHub: the page holds sensitive text:\r?\npage\.md:\d+: GitHub token/);
    assert.ok(!`${result.stdout}${result.stderr}`.includes(SECRET));
    assert.ok(!fs.existsSync(ctx.page));
    assert.deepEqual(fs.readdirSync(temp), [], "the scanned copy is deleted");
  });
}

test("with no node on the PATH the page is not sent, because nothing can scan it", { skip }, () => {
  const ctx = makeSpec({ "spec.md": SPEC_MD });
  assertFails(build(ctx, GOOD, { searchPath: GH_FOLDER, gh: "must not run" }), /node was not found/);
  assert.ok(!fs.existsSync(ctx.page));
});

for (const [name, code] of [
  ["a fenced code block", "```\n[[cite spec.md:3]]\n```\n"],
  ["a ~~~ fence", "~~~\n[[cite spec.md:3]]\n~~~\n"],
  ["a code span", "`[[cite spec.md:3]]`\n"],
  ["a code span with two backticks", "`` ` [[cite spec.md:3]] ``\n"],
  ["a <summary>", "<details><summary>[[cite spec.md:3]]</summary>\n\nx\n\n</details>\n"],
  ["a line directly after a <summary>", "<details>\n<summary>x</summary>\n[[cite spec.md:3]]\n\n</details>\n"],
  ["a table cell too many", "| a | b | c |\n| --- | --- | --- |\n| 1 | 2 | 3 | [[cite spec.md:3]] |\n"]
]) {
  test(`a citation in ${name} fails, also when the same citation is a link elsewhere`, { skip }, () => {
    const ctx = makeSpec({ "spec.md": SPEC_MD });
    assertFails(build(ctx, `${GOOD}\n${code}`), /as a link: spec\.md\?plain=1#L3\./);
    assert.ok(!fs.existsSync(ctx.page));
  });
}

for (const [name, content, message] of [
  ["with the fixed title", `\`[[cite spec.md:3]]\` ${LINK}\n`, /only the build may write the text/],
  ["with the fixed title in entities", '`[[cite spec.md:3]]` [x](spec.md?plain=1#L3 "Open&#32;the cited line")\n', /only the build may write the text/],
  ["without the title", "`[[cite spec.md:3]]` [spec.md:3](spec.md?plain=1#L3)\n", /as a link: spec\.md\?plain=1#L3\./]
]) {
  test(`a link by hand ${name} does not stand in for a citation in a code span`, { skip }, () => {
    const ctx = makeSpec({ "spec.md": SPEC_MD });
    assertFails(build(ctx, content), message);
    assert.ok(!fs.existsSync(ctx.page));
  });
}

test("text that shows as an open citation fails", { skip }, () => {
  const ctx = makeSpec({ "spec.md": SPEC_MD });
  assertFails(build(ctx, `${GOOD}\n&#91;[cite spec.md:3]]\n`), /does not show each citation as a link/);
  assert.ok(!fs.existsSync(ctx.page));
});

for (const [name, content] of [
  ["a <details> that is not closed", `${GOOD}\n<details>\n<summary>x</summary>\n\nmore\n`],
  ["an outer <details> that is not closed", `${GOOD}\n<details>\n<summary>x</summary>\n\n<details>\n<summary>y</summary>\n\nmore\n\n</details>\n`],
  ["a <details> that is not closed, after a Sources heading by hand", `${GOOD}\n## Sources\n\n<details>\n<summary>x</summary>\n\nmore\n`],
  ["a code block that is not closed", `${GOOD}\n\`\`\`\nmore\n`]
]) {
  test(`${name} hides the Sources list, so the build fails`, { skip }, () => {
    const ctx = makeSpec({ "spec.md": SPEC_MD });
    assertFails(build(ctx, content), /does not show the Sources list/);
    assert.ok(!fs.existsSync(ctx.page));
  });
}

for (const [name, searchPath] of [
  ["no gh on the PATH", () => TOOLS],
  ["an empty PATH", () => ""],
  ["a gh only in a relative folder of the PATH", () => ["bin", ".", ""].join(path.delimiter)],
  ["a gh only in the current folder", (cwd) => cwd]
]) {
  test(`${name} fails, and nothing is written`, { skip }, () => {
    const ctx = makeSpec({ "spec.md": SPEC_MD });
    makeGhFolder(ctx.dir);
    makeGhFolder(path.join(ctx.dir, "bin"));
    assertFails(build(ctx, GOOD, { cwd: ctx.dir, searchPath: searchPath(ctx.dir) }), /gh was not found/);
    assert.ok(!fs.existsSync(ctx.page));
  });
}

test("on Windows only gh.exe counts, not gh or gh.cmd", { skip: skip || (process.platform !== "win32" && "Windows program names") }, () => {
  const ctx = makeSpec({ "spec.md": SPEC_MD });
  for (const name of ["gh", "gh.cmd", "gh.bat"]) fs.writeFileSync(path.join(ctx.dir, name), "");
  assertFails(build(ctx, GOOD, { searchPath: ctx.dir }), /gh was not found/);
});

test("a content file in the spec folder is refused, also through a link", { skip }, (t) => {
  const ctx = makeSpec({ "spec.md": SPEC_MD });
  fs.mkdirSync(path.join(ctx.spec, "sub"));
  assertFails(build(ctx, GOOD, { file: path.join(ctx.spec, "content.md") }), /keep the content file outside/);
  assertFails(build(ctx, GOOD, { file: path.join(ctx.spec, "sub", "content.txt") }), /keep the content file outside/);
  assert.ok(!fs.existsSync(ctx.page));
  const linked = path.join(ctx.dir, "linked");
  try {
    fs.symlinkSync(ctx.spec, linked, "junction");
  } catch {
    t.skip("this system cannot make a folder link");
    return;
  }
  assertFails(build(ctx, GOOD, { file: path.join(linked, "content.md") }), /keep the content file outside/);
});

for (const snapshot of ["", "abc 123", "abc-->", "abc\n"]) {
  test(`the snapshot ${JSON.stringify(snapshot)} is refused`, { skip }, () => {
    const ctx = makeSpec({ "spec.md": SPEC_MD });
    assertFails(build(ctx, GOOD, { snapshot }), /--snapshot can hold only/);
    assert.ok(!fs.existsSync(ctx.page));
  });
}

const posix = skip || (process.platform === "win32" && "POSIX file modes");

test("a new page gets the mode a plain write gives, and a refresh keeps the old page's mode", { skip: posix }, () => {
  const ctx = makeSpec({ "spec.md": SPEC_MD });
  buildOk(ctx, GOOD);
  const plain = path.join(ctx.dir, "plain.txt");
  fs.writeFileSync(plain, "x");
  assert.equal(fs.statSync(ctx.page).mode & 0o777, fs.statSync(plain).mode & 0o777);
  fs.chmodSync(ctx.page, 0o640);
  buildOk(ctx, GOOD);
  assert.equal(fs.statSync(ctx.page).mode & 0o777, 0o640);
});

test("a previous page that cannot be read fails with a message", { skip: posix || (process.getuid?.() === 0 && "root reads any file") }, () => {
  const ctx = makeSpec({ "spec.md": SPEC_MD });
  buildOk(ctx, GOOD);
  fs.chmodSync(ctx.page, 0o000);
  const result = build(ctx, GOOD);
  fs.chmodSync(ctx.page, 0o644);
  assert.equal(result.status, 1, result.stderr);
  assert.match(result.stderr, /cannot read the previous page/);
  assert.ok(!result.stderr.includes("Traceback"), result.stderr);
});

const unreadable = posix || (process.getuid?.() === 0 && "root reads any file");

// A file symlink on Windows needs developer mode, so such a case skips there; a folder link is made
// as a junction on Windows, which needs no rights, so those cases run on every system.
for (const [name, makeLink, message] of [
  ["a Markdown file link to a file outside the spec folder", (ctx, secret) => {
    fs.symlinkSync(secret, path.join(ctx.spec, "leak.md"), "file");
  }, /leak\.md is a link/],
  ["a folder link (a junction on Windows) to a folder outside", (ctx, secret) => {
    fs.symlinkSync(path.dirname(secret), path.join(ctx.spec, "linked"), "junction");
  }, /linked is a link/],
  ["a folder link inside a subfolder", (ctx, secret) => {
    fs.mkdirSync(path.join(ctx.spec, "contracts"));
    fs.symlinkSync(path.dirname(secret), path.join(ctx.spec, "contracts", "linked"), "junction");
  }, /contracts\/linked is a link/],
  ["a folder link back into the spec folder (a loop)", (ctx) => {
    fs.symlinkSync(ctx.spec, path.join(ctx.spec, "loop"), "junction");
  }, /loop is a link/],
  ["a review.md that is a link", (ctx, secret) => {
    fs.symlinkSync(secret, ctx.page, "file");
  }, /review\.md is a link/]
]) {
  test(`${name} is refused`, { skip }, (t) => {
    const ctx = makeSpec({ "spec.md": SPEC_MD });
    const outside = path.join(ctx.dir, "outside");
    fs.mkdirSync(outside);
    const secret = path.join(outside, "secret.md");
    fs.writeFileSync(secret, "TOKEN=do-not-embed\n");
    try {
      makeLink(ctx, secret);
    } catch {
      t.skip("this system cannot make this kind of link");
      return;
    }
    const result = build(ctx, GOOD);
    assert.equal(result.status, 1, result.stderr);
    assert.match(result.stderr, message);
    assert.equal(fs.readFileSync(secret, "utf8"), "TOKEN=do-not-embed\n");
    const page = fs.lstatSync(ctx.page, { throwIfNoEntry: false });
    assert.ok(!page || page.isSymbolicLink(), "no page was written");
  });
}

test("a spec folder that is itself a link is refused", { skip }, (t) => {
  const ctx = makeSpec({ "spec.md": SPEC_MD });
  const linked = path.join(ctx.dir, "linked-spec");
  try {
    fs.symlinkSync(ctx.spec, linked, "junction");
  } catch {
    t.skip("this system cannot make a folder link");
    return;
  }
  const result = build({ dir: ctx.dir, spec: linked }, GOOD);
  assert.equal(result.status, 1, result.stderr);
  assert.match(result.stderr, /linked-spec is a link/);
  assert.ok(!fs.existsSync(ctx.page));
});

function buildFrom(cwd, spec, content) {
  return build({ dir: cwd, spec }, content, { cwd });
}

test("a relative spec path through a linked parent folder (a committed specs link) is refused", { skip }, (t) => {
  const repo = makeTempDir("spec-review-page-test-");
  const outside = makeTempDir("spec-review-page-test-");
  fs.mkdirSync(path.join(outside, "105-x"));
  fs.writeFileSync(path.join(outside, "105-x", "spec.md"), "TOKEN=do-not-embed\n");
  try {
    fs.symlinkSync(outside, path.join(repo, "specs"), "junction");
  } catch {
    t.skip("this system cannot make a folder link");
    return;
  }
  const result = buildFrom(repo, path.join("specs", "105-x"), GOOD);
  assert.equal(result.status, 1, result.stderr);
  assert.match(result.stderr, /specs is a link/);
  assert.ok(!fs.existsSync(path.join(outside, "105-x", "review.md")));
});

function repoWithSpecifySpec() {
  const repo = makeTempDir("spec-review-page-test-");
  const spec = path.join(".specify", "specs", "105-x");
  fs.mkdirSync(path.join(repo, spec), { recursive: true });
  fs.writeFileSync(path.join(repo, spec, "spec.md"), SPEC_MD);
  return { repo, spec };
}

test("a spec folder under .specify/specs builds, and the page is written there", { skip }, () => {
  const { repo, spec } = repoWithSpecifySpec();
  const result = buildFrom(repo, spec, GOOD);
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /missing anchors: 0/);
  const page = fs.readFileSync(path.join(repo, spec, "review.md"), "utf8");
  assert.ok(page.includes(LINK));
});

test("a spec path through a linked .specify/specs folder is refused", { skip }, (t) => {
  const { repo, spec } = repoWithSpecifySpec();
  const outside = makeTempDir("spec-review-page-test-");
  const parent = path.join(repo, ".specify", "specs");
  fs.renameSync(parent, path.join(outside, "specs"));
  try {
    fs.symlinkSync(path.join(outside, "specs"), parent, "junction");
  } catch {
    t.skip("this system cannot make a folder link");
    return;
  }
  const result = buildFrom(repo, spec, GOOD);
  assert.equal(result.status, 1, result.stderr);
  assert.match(result.stderr, /\.specify[\\/]specs is a link/);
  assert.ok(!fs.existsSync(path.join(outside, "specs", "105-x", "review.md")));
});

test("a relative spec path with '..' and no link builds", { skip }, () => {
  const ctx = makeSpec({ "spec.md": SPEC_MD });
  const sub = path.join(ctx.dir, "sub");
  fs.mkdirSync(sub);
  const result = buildFrom(sub, path.join("..", "spec"), GOOD);
  assert.equal(result.status, 0, result.stderr);
  assert.ok(fs.existsSync(ctx.page));
});

test("a spec path with '..' is refused, because the system resolves '..' through a link", { skip }, () => {
  const ctx = makeSpec({ "spec.md": SPEC_MD });
  fs.mkdirSync(path.join(ctx.spec, "sub"));
  // A plain string: path.join would remove the '..' before the build sees it.
  const result = build({ dir: ctx.dir, spec: `${ctx.spec}${path.sep}sub${path.sep}..` }, GOOD);
  assert.equal(result.status, 1, result.stderr);
  assert.match(result.stderr, /pass the spec folder without '\.\.'/);
});

test("a review.md that is a FIFO fails with a message, without hanging", { skip: posix }, () => {
  const ctx = makeSpec({ "spec.md": SPEC_MD });
  assert.equal(run("mkfifo", [ctx.page]).status, 0);
  assertFails(build(ctx, GOOD), /is not a regular file/);
});

test("an absolute spec path below the current folder is checked for a linked parent", { skip }, (t) => {
  const repo = makeTempDir("spec-review-page-test-");
  const outside = makeTempDir("spec-review-page-test-");
  fs.mkdirSync(path.join(outside, "105-x"));
  fs.writeFileSync(path.join(outside, "105-x", "spec.md"), "TOKEN=do-not-embed\n");
  try {
    fs.symlinkSync(outside, path.join(repo, "specs"), "junction");
  } catch {
    t.skip("this system cannot make a folder link");
    return;
  }
  const result = buildFrom(repo, path.join(repo, "specs", "105-x"), GOOD);
  assert.equal(result.status, 1, result.stderr);
  assert.match(result.stderr, /specs is a link/);
});

test("an absolute spec path that is a link to the current folder is refused", { skip }, (t) => {
  const repo = makeTempDir("spec-review-page-test-");
  fs.writeFileSync(path.join(repo, "spec.md"), SPEC_MD);
  const shortcut = `${repo}-shortcut`;
  try {
    fs.symlinkSync(repo, shortcut, "junction");
  } catch {
    t.skip("this system cannot make a folder link");
    return;
  }
  const result = buildFrom(repo, shortcut, GOOD);
  assert.equal(result.status, 1, result.stderr);
  assert.match(result.stderr, /shortcut is a link/);
});

test("an absolute spec path through an alias above the repo (macOS /var) still checks the repo's parts", { skip }, (t) => {
  const real = makeTempDir("spec-review-page-test-");
  const repo = path.join(real, "repo");
  fs.mkdirSync(repo);
  const outside = makeTempDir("spec-review-page-test-");
  fs.mkdirSync(path.join(outside, "105-x"));
  fs.writeFileSync(path.join(outside, "105-x", "spec.md"), "TOKEN=do-not-embed\n");
  const alias = `${real}-alias`;
  try {
    fs.symlinkSync(real, alias, "junction");
    fs.symlinkSync(outside, path.join(repo, "specs"), "junction");
  } catch {
    t.skip("this system cannot make a folder link");
    return;
  }
  const result = buildFrom(repo, path.join(alias, "repo", "specs", "105-x"), GOOD);
  assert.equal(result.status, 1, result.stderr);
  assert.match(result.stderr, /specs is a link/);
});

test("a FIFO named like a Markdown file is not read, so the build does not hang", { skip: posix }, () => {
  const ctx = makeSpec({ "spec.md": SPEC_MD });
  assert.equal(run("mkfifo", [path.join(ctx.spec, "pipe.md")]).status, 0);
  const result = buildOk(ctx, GOOD);
  assert.match(result.stdout, /files: 1 /);
});

test("a folder named like a Markdown file is not read as one; an upper-case .MD file is", { skip }, () => {
  const ctx = makeSpec({ "spec.md": SPEC_MD, "UPPER.MD": "# Upper\n" });
  fs.mkdirSync(path.join(ctx.spec, "notes.md"));
  fs.writeFileSync(path.join(ctx.spec, "notes.md", "inner.md"), "# Inner\n");
  const result = buildOk(ctx, "[[cite notes.md/inner.md:1]] [[cite UPPER.MD:1]]\n");
  assert.match(result.stdout, /files: 3 /);
});

for (const [name, block, message] of [
  ["a Markdown file", (ctx) => path.join(ctx.spec, "spec.md"), /cannot read .*spec\.md/],
  ["a folder", (ctx) => { fs.mkdirSync(path.join(ctx.spec, "contracts")); return path.join(ctx.spec, "contracts"); }, /cannot read .*contracts/]
]) {
  test(`${name} that cannot be read fails with a message, not a traceback`, { skip: unreadable }, () => {
    const ctx = makeSpec({ "spec.md": SPEC_MD });
    const target = block(ctx);
    fs.chmodSync(target, 0o000);
    const result = build(ctx, GOOD);
    fs.chmodSync(target, 0o755);
    assert.equal(result.status, 1, result.stderr);
    assert.match(result.stderr, message);
    assert.ok(!result.stderr.includes("Traceback"), result.stderr);
  });
}

for (const [name, files, content, message] of [
  ["a Markdown file", { "spec.md": SPEC_MD, "plan.md": Buffer.from([0x23, 0x20, 0xff, 0x0a]) }, GOOD, /plan\.md is not UTF-8/],
  ["the content file", { "spec.md": SPEC_MD }, Buffer.from([0x3c, 0x70, 0x3e, 0xff]), /content\.md is not UTF-8/]
]) {
  test(`${name} that is not UTF-8 fails with its name, not a traceback`, { skip }, () => {
    const result = build(makeSpec(files), content);
    assert.equal(result.status, 1, result.stderr);
    assert.match(result.stderr, message);
    assert.ok(!result.stderr.includes("Traceback"), result.stderr);
  });
}

for (const [name, citation, named] of [
  ["a line past the end", "[[cite spec.md:99]]", "spec.md:99"],
  ["line zero", "[[cite spec.md:0]]", "spec.md:0"],
  ["a zero-padded line number", "[[cite spec.md:03]]", "spec.md:03"],
  ["a file that does not exist", "[[cite plan.md:1]]", "plan.md:1"],
  ["a file in another letter case", "[[cite Spec.md:3]]", "Spec.md:3"],
  ["a file that is not Markdown", "[[cite notes.txt:1]]", "notes.txt:1"],
  ["a file outside the folder", "[[cite ../content.md:1]]", "../content.md:1"],
  ["the page itself", "[[cite review.md:1]]", "review.md:1"],
  ["no line", "[[cite spec.md]]", "[[cite spec.md]]"],
  ["a line range", "[[cite spec.md:1-3]]", "[[cite spec.md:1-3]]"],
  ["no end", "[[cite spec.md:3", "[[cite spec.md:3"]
]) {
  test(`a citation with ${name} fails, is named with the others, and keeps the previous page`, { skip }, () => {
    const ctx = makeSpec({ "spec.md": SPEC_MD, "notes.txt": "one\n" });
    buildOk(ctx, GOOD);
    const before = fs.readFileSync(ctx.page, "utf8");
    const result = build(ctx, `${GOOD}\n[[cite gone.md:7]]\n\n${citation}\n`, { gh: "must not run" });
    assertFails(result, /not written: fix the missing anchors first/);
    assert.match(result.stdout, /missing anchors: 2\r?$/m);
    assert.ok(result.stdout.includes(`MISSING ${named}  (`), result.stdout);
    assert.ok(result.stdout.includes("MISSING gone.md:7  ("), result.stdout);
    assert.equal(fs.readFileSync(ctx.page, "utf8"), before);
  });
}

let cachedPage;
function generatedPage() {
  if (cachedPage === undefined) {
    const ctx = makeSpec({ "spec.md": SPEC_MD });
    buildOk(ctx, GOOD);
    cachedPage = fs.readFileSync(ctx.page, "utf8");
  }
  return cachedPage;
}

// Only the whole first line counts: a page written by hand can quote the marker.
const HAND_WRITTEN = `# Written by hand\n\n${marker("abc1234")}\n`;

for (const [name, files, existing, message] of [
  ["a hand-written review.md", { "spec.md": SPEC_MD }, () => HAND_WRITTEN, /refusing to overwrite/],
  ["a marker with more text on its line", { "spec.md": SPEC_MD }, () => `${marker("abc1234")} my notes\n`, /refusing to overwrite/],
  ["an empty review.md", { "spec.md": SPEC_MD }, () => "", /refusing to overwrite/],
  ["a folder with no Markdown", {}, generatedPage, /no Markdown files/]
]) {
  test(`${name} fails and leaves review.md unchanged`, { skip }, () => {
    const ctx = makeSpec(files);
    const before = existing();
    fs.writeFileSync(ctx.page, before, "utf8");
    const result = build(ctx, GOOD);
    assert.equal(result.status, 1, result.stderr);
    assert.match(result.stderr, message);
    assert.equal(fs.readFileSync(ctx.page, "utf8"), before);
  });
}
