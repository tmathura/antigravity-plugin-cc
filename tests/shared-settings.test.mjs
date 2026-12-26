import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import test from "node:test";

const settings = JSON.parse(readFileSync(new URL("../.claude/settings.json", import.meta.url), "utf8"));
const START = "cat <<'EOF'\n";
const END = "\nEOF";

function compactHook() {
  const entries = settings.hooks.SessionStart.filter((entry) => entry.matcher === "compact");
  assert.equal(entries.length, 1);
  assert.equal(entries[0].hooks.length, 1);
  return entries[0].hooks[0];
}

test("the shared settings set the 400k compaction window", () => {
  assert.equal(settings.env.CLAUDE_CODE_AUTO_COMPACT_WINDOW, "400000");
});

test("the after-compaction hook is one quoted heredoc that nothing cuts short", () => {
  const hook = compactHook();
  assert.equal(hook.type, "command");
  assert.ok(hook.timeout > 0);
  assert.ok(hook.command.startsWith(START));
  assert.ok(hook.command.endsWith(END));
  const lines = hook.command.slice(START.length, -END.length).split("\n");
  // A body line equal to the end word would end the heredoc early, and the shell would run the rest.
  assert.ok(!lines.includes("EOF"));
  assert.ok(!hook.command.includes("\r"));
});

test("the after-compaction hook names the files to read again and the rule for checks", () => {
  const text = compactHook().command;
  for (const part of [
    ".claude/skills/workflow-common/REFERENCE.md",
    ".claude/skills/workflow-auto/SKILL.md",
    ".claude/skills/workflow-manual/SKILL.md",
    "<scratchpad>/workflow-auto-report.md",
    "If this session does not run workflow-auto, workflow-manual or a step skill that one of them calls, do nothing more.",
    "only when you ran it after this compaction, or when the summary quotes its output",
    "Do this before you go on with the current step",
    "1. Read again .claude/skills/workflow-common/REFERENCE.md, the files next to it that the step you are on names (REVIEW-LOOP.md, PR-REVIEW-LOOP.md, RELEASE.md, RELEASE-RECORD.md, BUG-TRIAGE.md), the SKILL.md of the skill whose step you are on,",
    "Under workflow-auto, it always includes .claude/skills/workflow-auto/SKILL.md, .claude/skills/workflow-manual/SKILL.md and .claude/skills/workflow-common/RELEASE-RECORD.md. In a checkout with no RELEASE-RECORD.md, its parts are in RELEASE.md.",
    "Before you run a check again, read the file that holds its rules: BUG-TRIAGE.md for a Spec Kit bug check, REVIEW-LOOP.md or PR-REVIEW-LOOP.md for a reviewer.",
    "When the step checks, calls, waits for or reads a reviewer, read again also the file of each such reviewer in .claude/skills/workflow-common/reviewers/ (\"Reviewers\" in REFERENCE.md has the list). In a checkout with no reviewers folder, its parts are in REVIEW-LOOP.md and PR-REVIEW-LOOP.md.",
    "A local reviewer's call that was running can still run: recover it as \"Wait and recover\" in its file says (with no such file: with the status and result commands of its companion), before you start it again. The whole answer of a completed job that you recover in this way is its output.",
    "the SKILL.md of each workflow skill that called it",
    "For a step skill that workflow-manual called, that includes .claude/skills/workflow-manual/SKILL.md.",
    "Read again also the moved part of workflow-manual that the step you are on needs, or that a step which sent you there needs",
    ".claude/skills/workflow-manual/resume.md for Resume",
    ".claude/skills/workflow-manual/plan.md for planning with Spec Kit or bug triage",
    ".claude/skills/workflow-manual/pr-and-merge.md for Steps 8, 8b and 9.",
    "2. Read again the scratchpad files",
    "is not its output: run the check again.",
    "A check that a subagent ran counts only when you checked its report, and only by the exit code and last output lines that the report quotes (for /speckit-analyze: by its whole report).",
    "A subagent that was running can still run: find it as \"After a summary\" in \"Subagents\" in REFERENCE.md says, before you change the checkout or start its task again. A report that you get and check after this compaction counts as run after it.",
    "Before a new run of /speckit-bug-test, delete an old test.md first.",
    "For a release run step, the release run record is the proof, not the summary: do not run a step again because of the summary, and go on from the record as \"Record\" in RELEASE-RECORD.md says."
  ]) {
    assert.ok(text.includes(part), `missing: ${part}`);
  }
});

test("on a ticket branch, each session reads the planning folder, also after a summary", () => {
  const hook = compactHook().command;
  const rule = hook.indexOf('read the ticket\'s planning folder again, as "Session start" in CLAUDE.md says');
  assert.ok(rule >= 0, "the hook does not name the planning folder");
  assert.ok(rule < hook.indexOf("If this session does not run workflow-auto"), "the rule is only for a workflow session");
  const section = flat(sectionText(read("CLAUDE.md"), "Session start") ?? "");
  for (const part of [
    "read the ticket's planning folder",
    "at the start of the session, when you enter the branch, and after each summary",
    "Only when the issue has no such line or cannot be read, or that folder is not there, it is",
    "With no such folder, read nothing more.",
    "In a bug folder, read `assessment.md` and `fix.md`. In a spec folder, read `spec.md`, and in `tasks.md`",
    "Of a file over 25 KB, read the headings (`grep -n '^#'`) and only the sections that the present step needs.",
    "A spec describes the change. The code shows how things work now."
  ]) {
    assert.ok(section.includes(part), `missing: ${part}`);
  }
});

const { allow, deny } = settings.permissions;
const denyPatterns = (tool) =>
  deny.filter((rule) => rule.startsWith(`${tool}(`)).map((rule) => rule.slice(tool.length + 1, -1));

// `*` is any text. A ` *` at the end also matches nothing, but only when it is the only `*`.
function matches(pattern, command) {
  const source = pattern
    .replace(/[.+?^${}()|[\]\\]/g, "\\$&")
    .replace(/^([^*]*) \*$/, "$1( *)?")
    .replaceAll("*", ".*");
  return new RegExp(`^${source}$`, "s").test(command);
}
const isDenied = (command) => denyPatterns("Bash").some((pattern) => matches(pattern, command));

test("the deny rules refuse a push to main and a force push", () => {
  for (const start of ["git push", "git -C . push", "git -c x.y=z push"]) {
    // One command for each rule, so that a removed rule fails here.
    for (const end of [
      "origin main",
      "origin main --tags",
      "origin HEAD:main",
      "origin HEAD:main --tags",
      "origin HEAD:refs/heads/main",
      "origin HEAD:refs/heads/main --tags",
      "origin +HEAD",
      "--force-with-lease origin HEAD",
      "-f origin HEAD",
      "origin HEAD -f",
      "-uf origin HEAD",
      "--mirror origin",
      "--all origin"
    ]) {
      assert.ok(isDenied(`${start} ${end}`), `not denied: ${start} ${end}`);
    }
  }
});

test("the deny rules refuse no command of the workflow", () => {
  for (const command of [
    "git push -u origin HEAD",
    "git push -u origin feature/43-deny-pushes-and-spec-edits",
    "git push origin HEAD:main-two",
    'git -C "$MAIN" push --no-follow-tags origin "<merge commit>:refs/tags/vX.Y.Z"',
    "git reset --hard <first commit>",
    "git clean -fd",
    "git restore --source=<HEAD> --staged --worktree -- <folder>/review.html",
    'git -C "$MAIN" pull --ff-only origin main',
    'git -C "$MAIN" fetch origin',
    "git add --chmod=+x .specify/scripts/bash/*.sh",
    'git -C "$MAIN" worktree add --no-track -b "<branch>" "<path>" origin/main',
    "specify integration upgrade claude",
    "gh api repos/tmathura/antigravity-plugin-cc --jq .permissions.push",
    "gh run list --workflow pull-request-ci.yml --branch main --event push --commit <merge commit> --json databaseId,status,conclusion,url"
  ]) {
    assert.ok(!isDenied(command), `denied: ${command}`);
  }
});

test("the other deny rules are the same push rules for PowerShell and the four managed folders", () => {
  const push = denyPatterns("Bash");
  assert.ok(push.every((pattern) => /^git (-\* )?push /.test(pattern)));
  // This is the whole list, so a rule of another kind fails here.
  assert.deepEqual(deny, [
    ...push.map((pattern) => `Bash(${pattern})`),
    ...push.map((pattern) => `PowerShell(${pattern})`),
    "Edit(**/.specify/templates/**)",
    "Edit(**/.specify/scripts/**)",
    "Edit(**/.specify/extensions/**)",
    "Edit(**/.claude/skills/speckit-*/**)"
  ]);
});

test("the allow list holds only the planned read-only calls", () => {
  assert.deepEqual(allow, [
    "Bash(gh pr view *)",
    "Bash(gh pr list *)",
    "Bash(gh pr checks *)",
    "Bash(gh pr diff *)",
    "Bash(gh issue view *)",
    "Bash(gh issue list *)",
    "Bash(gh run view *)",
    "Bash(gh run list *)",
    "Bash(gh release view *)",
    "Bash(gh release list *)",
    "Bash(git status *)",
    "Bash(git log origin/main..HEAD)",
    "Bash(git diff --staged)",
    "Bash(git diff origin/main...HEAD --stat)"
  ]);
});

const ROOT = new URL("../", import.meta.url);
const SKILLS = ".claude/skills/";
const COMMON = `${SKILLS}workflow-common/`;
const read = (file) => readFileSync(new URL(file, ROOT), "utf8").replace(/\r\n/g, "\n");
const flat = (text) => text.replace(/\s+/g, " ");
const skillFiles = readdirSync(new URL(SKILLS, ROOT))
  .filter((dir) => dir.startsWith("workflow-") || dir === "spec-review-page")
  .flatMap((dir) =>
    readdirSync(new URL(`${SKILLS}${dir}/`, ROOT), { recursive: true }).map(
      (name) => `${SKILLS}${dir}/${name.replaceAll("\\", "/")}`
    )
  )
  .filter((file) => file.endsWith(".md"));

// The text under a heading, up to the next heading of the same or a higher level, or from a bold label
// to the next heading. Undefined when there is no such heading or label.
function sectionText(text, name) {
  let fenced = false;
  const lines = text.split("\n").map((line) => {
    fenced = line.trimStart().startsWith("```") ? !fenced : fenced;
    return { line, level: fenced ? 0 : (line.match(/^(#{1,6}) /)?.[1].length ?? 0) };
  });
  const start = lines.findIndex(({ line, level }) => level > 0 && line.slice(level + 1).trim() === name);
  if (start >= 0) {
    const end = lines.findIndex(({ level }, index) => index > start && level > 0 && level <= lines[start].level);
    return lines.slice(start, end < 0 ? undefined : end).map(({ line }) => line).join("\n");
  }
  for (const label of text.matchAll(/\*\*([^*]+)\*\*/g)) {
    if (flat(label[1]).replace(/[.,:]$/, "") === name) {
      return text.slice(label.index).split(/\n#{1,6} /)[0];
    }
  }
  return undefined;
}

// Each `"A" in FILE.md`, `"A", "B" and "C" in FILE.md`, `"A" in "B" in FILE.md` and `FILE.md "A"`, as one
// { file, names } per section, with the outer section first.
function pointers(text) {
  const file = "`?([\\w$./-]+\\.md)`?";
  const group = '("[^"]+"(?:(?:,|,? and|,? or) "[^"]+")*)';
  return [
    ...[
      ...flat(text).matchAll(new RegExp(`${group}(?: in "([^"]+)")?(?: below)?(?: is| are)? in ${file}`, "g"))
    ].flatMap(([, inner, outer, path]) =>
      [...inner.matchAll(/"([^"]+)"/g)].map(([, name]) => ({ file: path, names: outer ? [outer, name] : [name] }))
    ),
    ...[...flat(text).matchAll(new RegExp(`${file} "([^"]+)"`, "g"))].map(([, path, name]) => ({
      file: path,
      names: [name]
    }))
  ];
}

function targetOf(source, path) {
  if (path === "CLAUDE.md") {
    return path;
  }
  if (path === "quickstart.md") {
    return ".specify/specs/002-antigravity-plugin-port/quickstart.md";
  }
  const sameFolder = source.slice(0, source.lastIndexOf("/") + 1) + path;
  const nearby = path.includes("/")
    ? [path, sameFolder].find((file) => existsSync(new URL(file, ROOT)))
    : skillFiles.find((file) => file === sameFolder);
  return nearby ?? skillFiles.find((file) => file.endsWith(`/${path}`));
}

test("each workflow skill says once to stop and ask in a case it does not cover", () => {
  const skills = skillFiles.filter((file) => file.endsWith("/SKILL.md"));
  assert.equal(skills.length, 7);
  for (const file of skills) {
    assert.equal(flat(read(file)).split("A case not covered here: stop and ask.").length - 1, 1, file);
  }
  assert.ok(
    flat(read(`${SKILLS}workflow-auto/SKILL.md`)).includes(
      "A case not covered here: stop and ask. In this skill that is Not done"
    )
  );
});

test("each file next to REFERENCE.md has a row in its table of files", () => {
  const table = sectionText(read(`${COMMON}REFERENCE.md`), "Reading these files");
  const files = readdirSync(new URL(COMMON, ROOT)).filter((name) => name.endsWith(".md") && name !== "REFERENCE.md");
  assert.ok(files.includes("RECOVERY.md"));
  for (const file of files) {
    assert.ok(table.includes(`\n| \`${file}\` |`), `no row: ${file}`);
  }
});

test("the pointer helpers read grouped and nested pointers and refuse a wrong folder or section", () => {
  const names = (text) => pointers(text).map((pointer) => pointer.names);
  assert.deepEqual(names('"A", "B" and "C" in `FILE.md`'), [["A"], ["B"], ["C"]]);
  assert.deepEqual(names('"A" and "B" below are in FILE.md'), [["A"], ["B"]]);
  assert.deepEqual(names('"Inner" in "Outer" in FILE.md'), [["Outer", "Inner"]]);
  const source = `${SKILLS}workflow-pr/SKILL.md`;
  assert.equal(targetOf(source, "RECOVERY.md"), `${COMMON}RECOVERY.md`);
  assert.equal(targetOf(source, "workflow-manual/plan.md"), `${SKILLS}workflow-manual/plan.md`);
  assert.equal(targetOf(source, "missing/RECOVERY.md"), undefined);
  assert.equal(sectionText("# Title\n\n## A\n\ntext", "Missing"), undefined);
});

test("each pointer to a section of a file names a heading or a bold label there", () => {
  const sources = [...skillFiles.map((file) => [file, read(file)]), ["the compact hook", compactHook().command]];
  let count = 0;
  for (const [source, text] of sources) {
    for (const { file, names } of pointers(text)) {
      // The files of a planning folder: each ticket has its own.
      if (/^(assessment|fix|test)\.md$/.test(file)) {
        continue;
      }
      const target = targetOf(source, file);
      assert.ok(target, `${source}: no file ${file}`);
      let part = read(target);
      for (const name of names) {
        part = sectionText(part, name);
        assert.ok(part, `${source}: no section "${name}" in ${file}`);
      }
      count += 1;
    }
  }
  assert.ok(count >= 80, `only ${count} pointers found`);
  assert.ok(
    pointers(compactHook().command).some(({ names }) => names.join() === "Subagents,After a summary"),
    "the nested pointer of the hook is not read"
  );
});

test("each local reviewer file sends a lost call to a section of RECOVERY.md", () => {
  const local = sectionText(read(`${COMMON}REFERENCE.md`), "Local reviewers").split("**Online reviewers**")[0];
  const files = [...local.matchAll(/`(reviewers\/[\w-]+\.md)`/g)].map(([, file]) => file);
  assert.ok(files.length > 0);
  for (const file of files) {
    const found = pointers(sectionText(read(COMMON + file), "Wait and recover") ?? "").filter(
      (pointer) => pointer.file === "RECOVERY.md"
    );
    assert.equal(found.length, 1, file);
    assert.match(read(`${COMMON}RECOVERY.md`), new RegExp(`^## ${found[0].names[0]}$`, "m"), file);
  }
});
