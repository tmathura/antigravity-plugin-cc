// Copied from claude-runway (`main` at e4c91fc): its tests of the sensitive-text scan. `redact` is a helper
// here, because only that repo's export needs it in the script.
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import assert from "node:assert/strict";
import { fileURLToPath, pathToFileURL } from "node:url";

import { initGitRepo, makeTempDir, run, skipFileLinks } from "./helpers.mjs";
import { PATTERNS, findSensitive } from "../scripts/history.mjs";

const SCRIPT = fileURLToPath(new URL("../scripts/history.mjs", import.meta.url));

// Replaces each find, so a test sees where the find starts and ends.
function redact(text, finds) {
  let out = "";
  let at = 0;
  for (const find of finds) {
    out += `${text.slice(at, find.index)}[removed: ${find.kind}]`;
    at = find.index + find.value.length;
  }
  return out + text.slice(at);
}

// Made-up values, built from parts so that no file in the repo holds a real-looking secret.
const TOKEN = ["gh", "p_", "a1B2".repeat(9)].join("");
const EMAIL = ["jane.doe", "corp.example.io"].join("@");
const EMAIL_2 = ["john.roe", "corp.example.io"].join("@");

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
  assert.equal(scan("--other", clean).status, 2);
  assert.equal(scan(clean, "--terms").status, 2);
  fs.writeFileSync(path.join(dir, "terms.txt"), "acme\n");
  assert.equal(scan("--terms", path.join(dir, "terms.txt"), clean).status, 2); // a list inside the repo
  assert.equal(run(process.execPath, [SCRIPT, "nothing"], { cwd: dir, timeout: 30_000 }).status, 2);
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
});

test("a bracket placeholder is no secret, and a cookie header is one find", () => {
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

  for (const args of [[], ["scan"], ["export"], ["check", "--merge-message", file]]) {
    const refused = command(...args);
    assert.equal(refused.status, 2, args.join(" "));
    assert.match(refused.stderr, /^usage: /, args.join(" "));
  }
});
