// Keep the history of each change in the repo ("History" in docs/development.md).
// Usage: node scripts/history.mjs <command>
//   export [--finds <path>] [--acknowledged <path>] [--terms <path>] [--export-base <ref>]
//          read GitHub, write the raw copies under docs/history/github/, then build
//   build  write the entries and the generated pages from the raw copies (no network)
//   check [--terms <path>]
//          fail when a page is stale, an entry is malformed, a link is dead or text is sensitive
//   scan [--merge-message] [--terms <path>] <file>...
//          the sensitive-text check for any file (exit 2 when it cannot read one; it still checks
//          the others); with --merge-message also the words that make GitHub skip a workflow run
// Exit 0: done. Exit 1: `check` or `scan` found something. Exit 2: bad arguments, a file that is
// not UTF-8 or UTF-16 text, or a read or write failed (run the command again to finish a write
// that stopped). Exit 4: `export` found a
// secret that is public on GitHub and wrote no history file. Exit 5: `export --export-base`
// found a change that the command did not generate.
//
// Copied from claude-runway (`main` at baded10), with its comments. The checks marked "From
// copilot-plugin-cc" are from `main` of that repo at 3b1cb6d.
import { isUtf8 } from "node:buffer";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const REPO = "tmathura/antigravity-plugin-cc";
const OWNER = REPO.split("/")[0];
const HISTORY = "docs/history";
const RAW = `${HISTORY}/github`;
const DECISIONS = "docs/decisions";
const TYPE_LABELS = ["bug", "enhancement", "documentation"];

export const HEADER_MARK = "<!-- header: `npm run history` rewrites the lines down to the next marker -->";
export const FIELDS_MARK = "<!-- fields: `npm run history` fills a field only while it holds generated text -->";
export const NOT_RECORDED = "not recorded";
// Each entry field, and the sections of the PR body that hold it.
export const FIELDS = [
  ["What changed", ["Change"]],
  ["Why", ["Problem", "Change"]],
  ["Options dropped", ["Plan comparison"]],
  ["What was checked", ["Testing"]],
  ["Review result", ["Review rounds"]],
  ["Left open", ["State"]]
];

// ---------------------------------------------------------------------------------------------
// Sensitive text

// One `name=value` of a cookie header. Text in quotes or in brackets (a `[removed: ...]`
// marker, a placeholder such as `[my id]`) is part of the value also when it holds a space.
// A name, a quoted part and a bracket part have at most 200 characters each, so a long run of
// text with no `=`, or many `"` or `[` with no end, costs little time.
const COOKIE_PAIR = /([^\s=;,]{1,200})=((?:"[^"\n]{0,200}"|\[[^\]\n]{0,200}\]|[^\s;])*)/g;
// The attributes of a cookie in a `Set-Cookie` header. They are no secret.
const COOKIE_ATTRIBUTE = /^(?:Expires|Max-Age|Domain|Path|SameSite|Priority)$/i;

// What ends a value that is longer than the limit in its pattern.
const LONG_END = /[;\s"'`<>]|\[removed:/g;

// It needs a letter and a digit, because a UUID of digits only is a sample or an empty id.
const UUID = /(?=[\d-]{0,35}[a-f])(?=[a-f-]{0,35}\d)[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}/gi;
// In a made-up sample each letter and each digit is the same as the one before, the next one, or a
// start again (`abc123def456`, `a1b2c3a1b2c3`).
const inOrder = (chars, starts) =>
  [...chars].every((char, at) => at === 0 || starts.includes(char) || [0, 1].includes(char.charCodeAt() - chars.charCodeAt(at - 1)));
const isSample = (part) => inOrder(part.toLowerCase().replace(/[^a-z]/g, ""), "a") && inOrder(part.replace(/\D/g, ""), "01");
const isOneCaseRandom = (part) =>
  part.length >= 12 && /^(?:[a-z\d]+|[A-Z\d]+)$/.test(part) && /[a-z]/i.test(part) && part.match(/\d+/g)?.length > 2 && !isSample(part);
const isMixedCase = (part) => /[a-z]/.test(part) && /[A-Z]/.test(part) && /\d/.test(part) && !isSample(part);
// How often a new piece of the text starts, from 0 (never) to 1 (at each character).
const changeRate = (part, pieces) => (part.match(pieces).length - 1) / (part.length - 1);
// A name in code has a small letter, a capital and a digit too (`base64ToUtf8String`), but it is mostly made
// of short words with a vowel. A random value is not.
const isMostlyWords = (part) => {
  const words = part.match(/[A-Z]?[a-z]{2,}|[A-Z]{3,}/g) ?? [];
  return words.filter((word) => word.length > 2 && /[aeiou]/i.test(word)).join("").length / part.length >= 0.4;
};
const hasFewWords = (part) =>
  part.length >= 14 && !isMostlyWords(part) && changeRate(part, /[A-Z]?[a-z]+|[A-Z]+(?![a-z])|\d+/g) >= 0.3;
// In a path or a link, a UUID or a hash is the name of a file or a commit. A written `\n`, `\r` or `\t` makes no path,
// but `keys\new.pem` is one, because it ends as a file name.
const PATH = /\/|\\[^\\nrt]|(?<![A-Za-z])[A-Za-z]:\\|%2[Ff]/;
const FILE_END = /\.[A-Za-z][A-Za-z\d]{0,9}$/;
// A written line break or tab with a next field after it (`KEY=<hash>\nURL=https://x.io`). After a folder it is the
// start of a folder name (`C:\data\run=1`). The limit keeps a long value fast.
const NEXT_FIELD = /(?<!(?:\\[^\\nrt]|(?<![A-Za-z])[A-Za-z]:\\)[^]{0,200})\\[nrt](?=[\w.-]+=)/;
// A long one is also read with a letter or a digit next to it (`v<hash>`).
const FILE_ID = /(?:[\da-f]-?){32,}|(?<![A-Za-z\d])[\da-f]+(?![A-Za-z\d])/gi;
// More names are read than in the first key patterns, and code uses them a lot, so the value has to look
// random. A marker of this script does not cut a path, and it adds no letter to a value. A value in the query of
// a link or in a connection string is no part of a path.
const looksRandom = (text) =>
  text
    .replace(OWN_MARKER, "_")
    .split(/\\*[\s"'`<>()[\]{}?&;,|]+/)
    .flatMap((piece) => (PATH.test(piece) ? piece.split(NEXT_FIELD) : piece))
    .some((piece) => {
      // When only its end makes it a path, the text before the last backslash can be a value (`<hash>\nexample.com`).
      const from = PATH.test(piece) ? 0 : FILE_END.test(piece) ? piece.lastIndexOf("\\") : -1;
      const rest = from < 0 ? piece : piece.slice(0, from) + piece.slice(from).replace(FILE_ID, "");
      return (
        (rest.match(UUID) ?? []).some((id) => !isSample(id)) ||
        rest.split(/[^\w!^/+#@%~-]+/).some((run) => {
          // A random value can have marks in it, so its parts are also read as one. A list of short codes
          // (`RS256/ES256`) has no part that looks random itself. But it has no `!` or `^`.
          const joined = run.replace(/[^A-Za-z\d]/g, "");
          const isOne =
            (/[!^]/.test(run) && !run.includes("/")) ||
            run.split(/[^A-Za-z\d]+/).some((part) => part.length >= 7 && isMixedCase(part) && !isMostlyWords(part));
          return (
            (isOne && isMixedCase(joined) && hasFewWords(joined)) ||
            run.split(/[^A-Za-z\d!^]+/).some(
              (part) =>
                isOneCaseRandom(part) ||
                (isMixedCase(part) &&
                  // A mark at the end can be the end of a sentence.
                  ((part.length >= 12 && /[!^]+[A-Za-z\d]/.test(part)) ||
                    hasFewWords(part) ||
                    (part.length >= 24 && changeRate(part, /[a-z]+|[A-Z]+|\d+/g) >= 0.45)))
            )
          );
        })
      );
    });

// What can stand around the scheme of an authorization header, also in a table, in HTML and in code. The
// limits keep a long line fast. A line can end only before or after a tag: the look around is one group,
// so a line break matches in one way only.
const MARK = /[ \t\u00a0"'`*_\\[\]]|&(?:nbsp|#(?:32|160|x20|xa0));|(?=(?<=>\s{0,100})|\s{1,100}<)[\r\n]/.source;
const SEPARATOR = /[|:=,>]|<[^<>]{0,100}>/.source;
const HEADER = `(?<![A-Za-z0-9])authorization(?:${MARK}){0,100}(?:${SEPARATOR})(?:${MARK}|${SEPARATOR}){0,100}`;
// What stands between the scheme and its value. After the end of a row or a block, the text is no value of it.
const GAP = `(?:${MARK}|(?!</(?:tr|p|li|div|table|h[1-6])\\b)(?:${SEPARATOR})){1,100}`;

// The parts of the pattern for a key name with a value that looks random. The limits for marks and spaces (up to 6 marks
// after a name, up to 20 spaces before each) keep a long line with many key names fast. More marks or spaces are missed.
const KEY_NAME = /(?:password|passwd|secret|(?<!PublicKey)token|(?:api|private|access|secret)[_-]?key)(?<!\[removed: [^\]\n]{0,40})/.source;
// The marks that close the name. An end tag (`</b>`) is one too, but not the `>` of `token >= x` or `token >> x`.
const NAME_END = /(?:[ \t]{0,20}(?:(?!(?<=[ \t])>[>=])["'`*_>)\]}\\]|<\/[a-z]\w{0,9}>)){0,6}[ \t]*/.source;
// A type before the sign (`token?: string | null =`). Before a value in quotes each name counts, but not a label for a
// hash or an id (`token: trace_id = "<hash>"`), so a type that ends in such a word (`Guid`) is missed. A mark or a short
// word can stand around it (`&'static str`, `*string`, `String?`). The value itself can stand there
// (`token: <value> = "x"`), so it is a group.
// Another name than `string` and `str` needs a space before the `=`: a log field (`token: session="<hash>"`) has none.
// Before any other value only `string` and `str` count, because `token: text=<hash>` looks the same.
const UNION = /(?:[ \t]?\|[ \t]?[\w.<>[\]]{1,40}){0,3}/.source;
const LABEL = /[\w.<>[\]]{0,40}(?:commit|sha\d*|hash|id|rev|ref|md5|digest|checksum|etag|version|fingerprint)(?![\w.<>[\]])/.source;
const QUOTED_TYPE = `(?:\\*|&(?:'[a-z]\\w{0,20}[ \\t]{1,4})?)?(?!${LABEL})([a-z][\\w.<>[\\]]{0,40}${UNION})\\??(?=[ \\t]{1,20}=[ \\t*_\\\\([{]{0,100}["'\`])`;
const TYPE = `\\??:[ \\t]{0,20}(?:${QUOTED_TYPE}|(?:string|str)${UNION})[ \\t]{0,20}=(?![=>])`;
// The start of a text block in YAML, down to its first line. A comment can stand after the sign, and up to 10 empty
// lines before that line. After an empty block that line is the next key.
const TEXT_BLOCK = /:[ \t]{0,20}[|>](?:[+-]\d?|\d[+-]?)?[ \t]{0,20}(?:(?<=[ \t])#[^\r\n]{0,200})?\r?\n(?:[ \t]{0,100}\r?\n){0,10}[ \t]{1,100}(?![ \t]|\S*[ \t]{0,20}:(?:\s|$))/.source;
// The `>` of a tag (`<token>`) is a sign too, but not a `>` after a space with no `<` before the name (`if (token > x)`),
// and not the end of an end tag after the name (`<b>token</b> x`).
const TAG_END = `(?<=[^ \\t]>|<[\\w.:-]{1,60}[ \\t]{1,20}>)(?<!</(?!\\w{0,9}${KEY_NAME}>)[a-z]\\w{0,9}>)`;
const SIGN = `(?:${TYPE}|${TEXT_BLOCK}|:=|=>|[=:]|${TAG_END})[ \\t]{0,100}(?:[*_\\\\][ \\t]{0,100}){0,6}`;
const QUOTED = /(?:[([{][ \t]{0,20}){0,2}(?:(?<!\\)"((?:[^"\\\n]|\\[^\n]){0,3000})"|(?<!\\)'((?:[^'\\\n]|\\[^\n]){0,3000})')/.source;
// The text of a Markdown link (`[<hash>](address)`, `[<hash>][name]`) is no value, also in quotes.
const NO_LINK = /(?!(?:[$({][ \t]{0,20}){0,2}\[[^\]\n]{0,1000}\][([])/.source;
const OPENING = /["'`]?[$({[]{0,3}(?:(?<=["'`$({[])[ \t]{1,20})?/.source;
// A value goes on after a `&`, `*` or `$`, but not into the next field of a query (`&name=`), an entity of HTML (`&amp;`)
// or a hex number in code (`flags&0x9e37`).
const VALUE_CHAR = /(?:[\w+/!@#%^~-]|(?:&(?![\w.-]{1,40}=|[a-z]{2,31}\d{0,2};)|[*$])(?=[\w+/!@#%^~-])(?!0x[\da-f]))/.source;
// It is no call.
const UNQUOTED = `(${VALUE_CHAR}{12,}={0,2})(?![\\w+/!@#%^~-]|=*\\()`;
const AFTER_DOTS = /((?:\.[\w+/!@#%^~-]+(?![\w+/!@#%^~(-]))*(?:\\[^\s"'`<>,;|(){}[\]]|:\d{1,5}\/)?)[^\s"'`<>,;|(){}[\]]{0,4500}/.source;

// The parts of the pattern for a home folder. WSL has the drives of Windows under /mnt, and Windows has the files of
// WSL under \\wsl$ or \\wsl.localhost.
const SLASH = /[\\/]{1,4}/.source;
const HOME_ROOT = /(?!(?<=\\)\\)(?:[\\/]{2,8}[Ww][Ss][Ll](?:\$|\.[Ll][Oo][Cc][Aa][Ll][Hh][Oo][Ss][Tt])[\\/]{1,4}[\w.-]+)?/.source;
const DRIVE = `(?:[A-Za-z]:|${HOME_ROOT}(?:(?:${SLASH}mnt)?${SLASH}[a-z])?)`;
// Before a small `users`, a letter alone is most often a part of a web address (`/v/users/list`), so only `/c` counts.
// Directly before a second home folder (`c:/users//home/<name>`) it is no find, because the name is in that one.
const SMALL_USERS = `(?:[A-Za-z]:|${HOME_ROOT}${SLASH}(?:mnt${SLASH}[a-z]|c))${SLASH}users(?![\\\\/]{1,3}${DRIVE}${SLASH}(?:Users|home)${SLASH})`;

// A secret stops an export, because it is already public. A private detail is only replaced.
// `trim` cuts a match to the part that is the find. `last` is what such a long value can have
// as its last character, and `stop` what ends it. `ok` tells that the value of a match is a find,
// in place of `allowed`. A match with an empty `rest` is no find: `rest` is optional so that the
// search goes on after a long run of characters, and does not read it again from each character in it.
export const PATTERNS = [
  // The whole block, so the key itself is replaced and its hash names this one key. A block with
  // no end line is taken to the end of the text: a key line can have any form (indented, quoted,
  // cut), so nothing after the first line is safe to keep.
  {
    kind: "private key",
    group: "secret",
    re: /-----BEGIN [A-Z ]*PRIVATE KEY-----(?:(?:(?!-----BEGIN )[\s\S])*?-----END [A-Z ]*PRIVATE KEY-----|[\s\S]*)/g
  },
  { kind: "Anthropic key", group: "secret", re: /\bsk-ant-[A-Za-z0-9_-]{20,}/g },
  { kind: "OpenAI key", group: "secret", re: /\bsk-(?:proj-)?[A-Za-z0-9_-]{20,}/g },
  { kind: "GitHub token", group: "secret", re: /\b(?:gh[pousr]_[A-Za-z0-9]{36,}|github_pat_[A-Za-z0-9_]{22,})/g },
  { kind: "AWS key id", group: "secret", re: /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/g },
  { kind: "Google key", group: "secret", re: /\bAIza[0-9A-Za-z_-]{35}\b/g },
  // Not in claude-runway: `agy` is a Google CLI, so its logs can hold these sign-in tokens.
  {
    kind: "Google token",
    group: "secret",
    re: /\b(?:ya29\.[A-Za-z0-9_.-]{20,}|(?:1\/\/0|GOCSPX-|AQ\.)[A-Za-z0-9_-]{20,})/g
  },
  { kind: "Slack token", group: "secret", re: /\bxox[baprs]-[A-Za-z0-9-]{10,}/g },
  { kind: "JWT", group: "secret", re: /\beyJ[A-Za-z0-9_-]{10,}(?<rest>\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,})?/g },
  { kind: "URL with a password", group: "secret", re: /\b[a-z][a-z0-9+.-]*(?<rest>:\/\/[^\s/:@]+:[^\s/@]+@)?/gi },
  {
    kind: "signed URL",
    group: "secret",
    re: /[?&](?:X-Amz-Signature|X-Amz-Credential|X-Goog-Signature|Signature|sig|token|jwt|access_token)=[A-Za-z0-9%._+/-]{16,}/g
  },
  // The header to the end of the line of its first pair (the pair can start on a later line,
  // as in a pasted block), cut after its last `name=value`. `allowed` then looks at each value in it, so a short value, a
  // placeholder or an attribute does not hide a long value after it, and the find replaces
  // all of them.
  {
    kind: "cookie",
    group: "secret",
    re: /\b(?:Set-)?Cookie:\s*[^\n]*/gi,
    trim: (value) => {
      let end = value.indexOf(":") + 1;
      for (const pair of value.matchAll(COOKIE_PAIR)) {
        end = pair.index + pair[0].length;
      }
      return value.slice(0, end);
    }
  },
  // A value stops at a `[removed:` marker, so `Pwd=[removed: phone number]` in text that was
  // cleaned before is not read as a value. Any other `[` is part of the value, as `$` and `{`
  // are: `allowed` tells a template from a value that only holds one of them.
  {
    kind: "connection string",
    group: "secret",
    re: /\b(?:Password|Pwd|AccountKey|SharedAccessKey)=(?:(?!\[removed:)[^;\s"'`<>]){6,3000}/gi,
    last: /./
  },
  // `_` is a word character, so `\b` would miss a name with a part before it (`DB_PASSWORD`).
  // A quoted value with no closing quote on its line is cut text: it is read as an unquoted one.
  // An unquoted value ends with no punctuation, so the comma after it in prose is not part of it.
  // Its length has a small limit, as in "connection string", because the search looks again from each
  // key name inside a value, and each time it reads up to the limit. `findSensitive` extends a find
  // to the real end of its value, but `allowed` sees only the text up to the limit.
  {
    kind: "password or key value",
    group: "secret",
    re: /(?<![A-Za-z0-9])(?:password|passwd|secret[_-]?(?:access[_-]?)?key|secret|api[_-]?key|access[_-]?token|auth[_-]?token|bearer[_-]?token|client[_-]?secret|[A-Za-z0-9]+_token)["']?\s*[=:]\s*(?:"(?:[^"\\\n]|\\[^\n])*"|'(?:[^'\\\n]|\\[^\n])*'|["']?[^\s"'`<>${}[\]()|,;](?:[^\s"'`<>[;]|\[(?!removed:)){6,3000}[^\s"'`<>${}[\]()|,;])/gi,
    last: /[^${}[\]()|,]/
  },
  // Only with the header name: in prose and in code, `bearer` is a plain word.
  {
    kind: "bearer token",
    group: "secret",
    re: /(?<![A-Za-z0-9])authorization[ \t"'`*\\[\]]{0,200}[:=,][ \t"'`*\\[\]]{0,200}bearer[ \t]+[A-Za-z0-9._~+/-]{16,}=*/gi
  },
  // The name can be the end of another one (`dbPassword`, `my-token`). A text in quotes is read whole, so a
  // space or a dot in it hides nothing. Any other value is no call, and it ends before a next field.
  // The parts after its dots are read too (`name.<value>`), but not the name of a call. The backslash or the port
  // after them is read with them, so that `looksRandom` sees a path (`name.<hash>\keys`, `host.<hash>:8443/app`).
  // A name inside a marker of this script is no key, and a PublicKeyToken is the public id of a .NET library.
  // An escaped quote opens no such text: in JSON inside JSON that text would hold the next fields too.
  // The limit at the end keeps a long line with many key names fast. Values can be lined up in a column, so many
  // spaces can stand before one.
  // A value in the query of a link with no quotes (`token: https://x.io/a?code=<value>`) is left out: an id there
  // (`trace_id=<hash>`) looks the same. A query field that has a key name itself is found.
  {
    kind: "password or key value",
    group: "secret",
    re: new RegExp(`${KEY_NAME}${NAME_END}${SIGN}${NO_LINK}(?:${QUOTED}|${OPENING}${UNQUOTED}${AFTER_DOTS})`, "gi"),
    last: /./,
    stop: /[\s"'`<>,;|(){}[\]]/g,
    ok: ([, type = "", double, single, plain, after]) => {
      if (looksRandom(type)) {
        return true;
      }
      if (plain) {
        // The parts between `&`, `*` and `$` are judged alone, so a value with only short parts is missed: as one, code such
        // as `a*b*c*d` or `$ONE$TWO` would be a find. A path after a mark makes no path of the text before it.
        // In quotes `$` is not joined, because there it starts the name of a variable in code.
        return [plain, plain.split(/[*$]/, 1)[0], plain + after].some((text) => looksRandom(text));
      }
      const text = double ?? single;
      // After a string that ends at the name, only the run directly after the quote counts, as in `allowed`.
      // The marker of a home folder path stands for text that began like that.
      const code = AFTER_STRING.test(text) || text.startsWith("[removed: home folder path]");
      return (
        looksRandom(code ? text.trimStart().match(/^[^\s"'`<>${}[\]()|,;]*/)[0] : text) ||
        // Text with only the characters of a password is no code, so its short parts are also read as one,
        // but not when it is mostly words, or when each part is a word or a short code (`RS256&ES256`).
        (/^[\w+!@#%^~.&*-]+$/.test(text) &&
          text.split(/[^A-Za-z\d]+/).some((part) => part && !/^(?:(?:[A-Z]?[a-z]+|[A-Z]+)\d*[A-Za-z]?|\d+)$/.test(part)) &&
          !isMostlyWords(text.replace(/[^A-Za-z\d]/g, "")) &&
          looksRandom(text.replace(/[&*]/g, "!")))
      );
    }
  },
  {
    kind: "bearer token",
    group: "secret",
    re: new RegExp(`${HEADER}(?:bearer|token)${GAP}([A-Za-z0-9._~+/-]{16,}=*)`, "gi"),
    ok: (match) => looksRandom(match[1])
  },
  {
    kind: "password or key value",
    group: "secret",
    re: new RegExp(`${HEADER}basic${GAP}([A-Za-z0-9+/]{4,}={0,2})(?![A-Za-z0-9+/=])`, "gi"),
    // Prose and words in code can read as base64, but not as base64 of a name, a colon and a password.
    // A token of Azure DevOps has no name before the colon, and a key can be the name with no password. A number
    // and a short code can read as a name, a colon and a sign or two. The text of `echo` ends with a line break.
    ok: (match) => {
      const bytes = Buffer.from(match[1], "base64");
      // Old programs write the text in Latin-1. Of its signs only the letters count: with the others, words such as
      // `textOverflow` read as a login.
      const text = bytes.toString(isUtf8(bytes) ? "utf8" : "latin1");
      if (!isUtf8(bytes) && !/^[ -~\u00c0-\u00d6\u00d8-\u00f6\u00f8-\u00ff]*(?:\r?\n)?$/.test(text)) {
        return false;
      }
      const isLogin = /^(?:[^\p{C}:]+:(?:[^\p{L}\p{N}\p{C}]*[\p{L}\p{N}]\P{C}*|\P{C}{4,})|[^\p{C}:]{16,}:|:\P{C}{8,})(?:\r?\n)?$/u.test(text);
      return isLogin && /\D/.test(match[1]) && bytes.toString("base64") === match[1];
    }
  },
  { kind: "email address", group: "private", re: /[A-Za-z0-9._%+-]+(?<rest>@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,})?/g },
  { kind: "phone number", group: "private", re: /(?<![\w+])\+\d[\d ().-]{7,}\d/g },
  {
    kind: "home folder path",
    group: "private",
    // A separator is doubled in JSON text, and doubled again in JSON inside JSON. So a path does
    // not start at the second of two backslashes: that is the middle of a path, as in
    // "src\\home\\Button.tsx".
    // A small `users` counts only after a drive: `/users/<name>` is most often a web address, as in the API of GitHub.
    re: new RegExp(`(?<![\\w.])(?:${DRIVE}${SLASH}(?:Users|home)|${SMALL_USERS})${SLASH}[^\\\\/\\s"'\`<>:|*?()[\\]{},;]+`, "g")
  }
];

// The markers that this script writes in place of text (`redact` and `leaveOutEncoded`).
const OWN_MARKER = new RegExp(
  `\\[removed: (?:${[...PATTERNS.map(({ kind }) => kind), "private term"].join("|")})\\]|\\[left out: \\d+ characters of encoded text\\]`,
  "g"
);

// At github.com only GitHub's own addresses: any other one there can be a person's.
const ALLOWED_EMAIL = /@(?:users\.noreply\.github\.com|example\.(?:com|org|net))$|^(?:noreply|git|actions?)@github\.com$|^noreply@anthropic\.com$/i;
const GENERIC_HOME = /[\\/](?:runner|runneradmin|you|user|username|name|me|public|default|shared)$/i;

// A bracket placeholder, as in docs: `Password=[your-password]`, or a Markdown link
// `[key](url)`. It holds plain words only.
const PLACEHOLDER = /^\[[A-Za-z][A-Za-z _-]*\](?:\([^)]*\))?/;
// Text that stands for a value: the placeholder above, `<...>`, or a template. `${NAME:-text}`
// is no template here, because its default can be a real value.
const TEMPLATE = new RegExp(
  `${PLACEHOLDER.source}|^<[^<>]*>|` +
    /^(?:\$\{[\w.:]+\}|\$\([^()]*\)|\$?\{\{[^{}]*\}\}|\{[\w.]+\}|\$(?:env:)?[a-z_]\w*)[.,:!?)\]}*]*/.source,
  "i"
);
// `{...}` and `$name` can also hold a key: a long word with a small letter, a capital and a digit.
const KEY_AS_TEMPLATE = /^[{$](?=\w{12})(?=\w*[a-z])(?=\w*[A-Z])\w*\d/;
// True when nothing but `end` follows the template. A value with more text is still a find.
// `parts` is the text around the markers of this script. The `x` that stands for a marker must
// not count as the small letter of a key.
const isTemplate = (parts, end = /^$/) => {
  const text = parts.join("x");
  const rest = text.replace(TEMPLATE, "");
  return rest !== text && end.test(rest) && !KEY_AS_TEMPLATE.test(parts.join(""));
};

// In code, a string can end after the `=` or `:` of a key name (`"name=" + other`). Then its closing
// quote reads as the opening quote of a value that starts with one of these.
const AFTER_STRING = /^[\s.,;:)\]}+|&?=<>/*%"'\\-]/;

// `from` is the text from the start of the value on.
function allowed(kind, value, from) {
  if (kind === "connection string") {
    // The value stops at a space and at a marker, and a template can hold both: then the rest of
    // the line tells. Else a private word that was replaced in a template would make a find.
    const start = value.indexOf("=") + 1;
    // The limit keeps a long line with many templates fast. The `~` keeps a cut from reading as the end
    // of the line: else a template with a real value directly after the cut would pass.
    const [line] = from.slice(start, start + 3000).split("\n", 1);
    return /^[${[]/.test(line) && isTemplate((line.length < 3000 ? line : `${line}~`).split(OWN_MARKER), /^(?:$|[;\s"'`<>])/);
  }
  if (kind === "cookie") {
    // Each value is looked at. In a `Set-Cookie` header the first pair is the cookie; a pair
    // after it with the name of an attribute (`Max-Age`, `Domain`) is no secret. From copilot-plugin-cc: an
    // attribute value with a `=` can hold a second cookie (`Path=/,session=...`), so it counts.
    const set = /^Set-/i.test(value);
    let first = true;
    for (const pair of value.matchAll(COOKIE_PAIR)) {
      const attribute = set && !first && COOKIE_ATTRIBUTE.test(pair[1]) && !pair[2].includes("=");
      first = false;
      // A value counts without its `[removed: ...]` markers, and needs 8 characters to be a
      // find. A placeholder can be in quotes.
      const text = pair[2].replace(/\[removed: [^\]\n]*\]/g, "");
      if (!attribute && text.length >= 8 && text.replace(/^"(.*)"$/, "$1").replace(PLACEHOLDER, "") !== "") {
        return false;
      }
    }
    return true;
  }
  if (kind === "email address") {
    return ALLOWED_EMAIL.test(value);
  }
  if (kind === "phone number") {
    const digits = value.replace(/\D/g, "").length;
    return digits < 9 || digits > 15;
  }
  if (kind === "home folder path") {
    return GENERIC_HOME.test(value);
  }
  if (kind === "bearer token") {
    return /[ \t](?=[A-Z_]*_)[A-Z_]*(?:TOKEN|KEY|SECRET|HERE)$/.test(value);
  }
  if (kind === "password or key value") {
    // Prose ("the secret: something") and code (`secret = path.join(...)`) are common. After a
    // colon, and after an equals sign with spaces and no quote, only a value that looks like a
    // key counts.
    const match = /(\s*)([=:])\s*(["']?)/.exec(value);
    // The parts around the markers of this script: a check of text that it cleaned must pass.
    const parts = value.slice(match.index + match[0].length).replace(/["']$/, "").split(OWN_MARKER);
    if (parts.join("").length < 8 || isTemplate(parts)) {
      return true;
    }
    // A sentence can hold a date or a file name, so its words have a stricter rule. The first word
    // does not: a password can have a space after it. But it ends at a quote, a bracket or a comma,
    // because a sentence can start with a template, a list or a quoted file name. The `~` keeps the
    // rest of a word that was replaced in part from passing as a whole word. With no quote, the text
    // after the first word is most often code, such as the arguments of a call. So it counts only in
    // the form `name=value`, and not when the first word is a call. There a comma can start the next
    // assignment (`next_token=page.next_token,timeout=30000`), which is no part of the value.
    const first = parts[0].match(/^[^\s"'`<>${}[\]()|,;]+/) ?? [];
    const words = /\s/.test(parts.join(""))
      ? parts.join("~").split(/[\s()[\]"'`\\]+/).filter((word) => /^[\w+/=]{12,}[.,:;!?]*$/.test(word))
      : parts.map((part) => (match[3] === "" ? part.replace(/,[A-Za-z_$][\w$]*=[^=].*/, "") : part));
    // Such a text is most often code, so only the run of characters directly after the quote counts.
    // A marker at the start can stand for text that began with one of these characters, so it counts
    // as one: else the cleaned text would have a find that the text before it did not have.
    const code = match[3] !== "" && (parts[0] === "" || AFTER_STRING.test(parts[0]));
    if (code && !(first[0]?.length >= 8)) {
      return true;
    }
    const all = match[3] !== "" || (match[0] === "=" && !parts[0].startsWith("(", first[0]?.length));
    const keyLike = [...first, ...(all && !code ? words : [])].some((word) => word.length >= 12 && /\d/.test(word) && /[A-Za-z]/.test(word));
    // Other `_token` names are common in code: `next_token=page.next_token`.
    const generic = /^(?!(?:access|auth|bearer)_)[a-z0-9]+_token/i.test(value);
    const config = !generic && match[2] === "=" && (match[3] !== "" || match[1] === "");
    return !config && !keyLike;
  }
  return false;
}

export function sha256(value) {
  return createHash("sha256").update(value).digest("hex");
}

// The finds in a text, in the order of the text. Finds that overlap become one find.
export function findSensitive(text, terms = []) {
  const finds = [];
  for (const { kind, group, re, trim, last, stop = LONG_END, ok } of PATTERNS) {
    const search = new RegExp(re.source, re.flags);
    // A value that starts inside a long value ends where that one ends, so the end is looked for once.
    let longEnd = 0;
    let match;
    while ((match = search.exec(text)) !== null) {
      if (match.groups && match.groups.rest === undefined) {
        continue;
      }
      const value = trim ? trim(match[0]) : match[0];
      const end = match.index + value.length;
      // A value that ends with its closing quote is complete.
      if (last && end > longEnd && !/["']/.test(text[end - 1])) {
        stop.lastIndex = end;
        longEnd = stop.exec(text)?.index ?? text.length;
        while (!last.test(text[longEnd - 1])) {
          longEnd -= 1;
        }
      }
      const passed = ok ? !ok(match) : allowed(kind, value, text.slice(match.index));
      if (!passed) {
        finds.push({ kind, group, index: match.index, value: text.slice(match.index, Math.max(end, longEnd)) });
      }
      // A value can hold another key, also one whose own value goes on after the end of this one.
      // In a "connection string" both values end at the same place, so a find covers the inner key.
      if (ok || kind === "password or key value" || (kind === "connection string" && passed)) {
        search.lastIndex = match.index + 1;
      }
    }
  }
  // An empty word would match at every position, with no end. The search runs on the text
  // itself: a lower-case copy can have another length, so its indexes would be wrong.
  // A word inside a marker of this script is no find: else a listed `home` would make each check
  // fail on `[removed: home folder path]`.
  const markers = [...text.matchAll(OWN_MARKER)].map((match) => [match.index, match.index + match[0].length]);
  for (const term of terms.filter((word) => word.trim() !== "")) {
    const re = new RegExp(term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "giu");
    for (const match of text.matchAll(re)) {
      if (!markers.some(([from, to]) => match.index >= from && match.index + match[0].length <= to)) {
        finds.push({ kind: "private term", group: "private", index: match.index, value: match[0] });
      }
    }
  }
  // Finds that overlap become one find over the whole span. It is a secret when one of them is,
  // so a private word can never hide a secret, and no part of either stays in the text.
  finds.sort((a, b) => a.index - b.index || b.value.length - a.value.length);
  const kept = [];
  for (const find of finds) {
    const last = kept[kept.length - 1];
    if (last && find.index < last.index + last.value.length) {
      const end = Math.max(last.index + last.value.length, find.index + find.value.length);
      if (find.group === "secret" && last.group !== "secret") {
        last.kind = find.kind;
        last.group = "secret";
      }
      last.value = text.slice(last.index, end);
    } else {
      kept.push({ ...find, line: (last?.line ?? 1) + text.slice(last?.index ?? 0, find.index).split("\n").length - 1 });
    }
  }
  return kept;
}

export function redact(text, finds) {
  let out = "";
  let at = 0;
  for (const find of finds) {
    out += `${text.slice(at, find.index)}[removed: ${find.kind}]`;
    at = find.index + find.value.length;
  }
  return out + text.slice(at);
}

const encodingOf = (bytes) => ({ fffe: "utf-16le", feff: "utf-16be" })[bytes.toString("hex", 0, 2)] ?? "utf-8";

// Text in another encoding would match no pattern and count as clean, so it is an error. A NUL
// character is the sign of UTF-16 with no mark, of UTF-32 and of a binary file.
export function decodeText(bytes) {
  let text = "\0";
  try {
    text = new TextDecoder(encodingOf(bytes), { fatal: true }).decode(bytes);
  } catch {
    // The error below says it.
  }
  if (text.includes("\0")) {
    throw new Error("it is not UTF-8 or UTF-16 text; check it by hand");
  }
  return text;
}

export function readTerms(file) {
  return decodeText(fs.readFileSync(file))
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line !== "");
}

// ---------------------------------------------------------------------------------------------
// Small helpers

const pad = (n) => String(n).padStart(3, "0");
const count = (n, one, many) => `${n} ${n === 1 ? one : many}`;
const month = (iso) => `${iso.slice(0, 4)}/${iso.slice(5, 7)}`;
const day = (iso) => iso.slice(0, 10);
const lf = (text) => (text ?? "").replace(/\r\n?/g, "\n");
// A long run of encoded characters (a bot's hidden state) is left out: nobody can read it, so
// nobody can check it for sensitive text before it is public. This runs after the sensitive
// check, so a long token is still found as a secret first.
const leaveOutEncoded = (text) =>
  text.replace(/[A-Za-z0-9+/=_-]{1000,}/g, (run) => `[left out: ${run.length} characters of encoded text]`);
const posix = (p) => p.split(path.sep).join("/");
// A file name from a tag or a version. Lower case, so that a tag that changes only in the case
// of its letters keeps its file, on a disk that ignores case, on one that keeps it, and in git.
const safeTag = (tag) => tag.replace(/[^\w.+-]/g, "-").toLowerCase();

// Text from GitHub (a title) as plain text of a page: `](` in it must not start a link, which
// `check` would then follow.
const literal = (text) => text.replace(/\]\(/g, "]\\(");

// A message for a log, cleaned: it can repeat text of a file, a key name or the error text of a
// tool. The path of a file or folder that exists in the history folders stays as it is, also
// when it holds a listed word: that path is public in the repo, and the reader needs it to
// find the file. Text that only looks like such a path (a dead link target) is cleaned.
// The full stop that ends a sentence is not part of the path.
const REPO_PATH = /docs\/(?:history|decisions)\/(?:[\w./+-]*[\w/+-])?/g;
// A path with a `..` part can name a file outside the history folders: it is not kept.
const keptPath = (root, part) => !part.split("/").includes("..") && fs.existsSync(path.join(root, part));
// The finds come from the whole line, so no find is cut in two. Only a listed word that lies
// fully inside a kept path stays; a secret is always replaced.
const tidy = (line, terms, root) => {
  const kept = [...line.matchAll(REPO_PATH)].filter((match) => keptPath(root, match[0])).map((match) => [match.index, match.index + match[0].length]);
  const inPath = (find) => find.group === "private" && kept.some(([from, to]) => find.index >= from && find.index + find.value.length <= to);
  return redact(line, findSensitive(line, terms).filter((find) => !inPath(find)));
};

function link(fromFile, toPath, text) {
  const rel = posix(path.posix.relative(path.posix.dirname(fromFile), toPath));
  return `[${literal(text)}](${rel})`;
}

// The `##` headings of a Markdown text, outside code fences.
export function headings(text) {
  const found = [];
  let fence = false;
  for (const line of lf(text).split("\n")) {
    if (/^\s*(```|~~~)/.test(line)) {
      fence = !fence;
    } else if (!fence) {
      const match = /^## +(.+?)\s*$/.exec(line);
      if (match) {
        found.push(match[1]);
      }
    }
  }
  return found;
}

// The top block: `key: <JSON value>` lines between two `---` lines.
export function renderTop(values) {
  const lines = Object.entries(values).map(([key, value]) => `${key}: ${JSON.stringify(value)}`);
  return `---\n${lines.join("\n")}\n---\n`;
}

export function parseTop(text) {
  const lines = text.split("\n");
  if (lines[0] !== "---") {
    throw new Error("the file does not start with a top block");
  }
  const end = lines.indexOf("---", 1);
  if (end === -1) {
    throw new Error("the top block has no end line");
  }
  const values = {};
  for (const [index, line] of lines.slice(1, end).entries()) {
    const match = /^([a-z_]+): (.*)$/.exec(line);
    if (!match) {
      // The line number, not the text of the line: the text can hold a sensitive value.
      throw new Error(`line ${index + 2} of the top block is not \`key: value\``);
    }
    try {
      values[match[1]] = JSON.parse(match[2]);
    } catch {
      throw new Error(`the value of \`${match[1]}\` in the top block is not JSON`);
    }
  }
  if (typeof values.kind !== "string") {
    throw new Error("the top block has no `kind`");
  }
  return values;
}

// The sensitive finds of a file on disk, each with its kind and its line.
//
// A file whose top block this script wrote (its first line is one of this script's `kind:`
// lines) is read as the export wrote it: each text value of the block on its own, decoded from
// its JSON form, then the text below the block. So `check` and the export agree on what a find
// is, and on how many there are. The key names, numbers and flags of such a block are fixed
// words of this script, not text from GitHub, so a private word that equals one is no find.
//
// Every other file, also one with a block between `---` lines that a person wrote, is scanned
// as one text: there a key name, a number and a value over two lines can all hold a find.
const OWN_BLOCK = /^kind: "(?:issue|pull|release|release-run)"$/;
// The key names that this script writes. A line with another key was added by a person.
export const OWN_KEYS = new Set(
  (
    "kind number id title state state_reason labels author created_at closed_at merged_at merge_commit head base url " +
    "headings version_set release_runs tag name draft prerelease published_at target tag_commit version pr ticket date gone"
  ).split(" ")
);

function scanFile(input, terms) {
  const text = input.replace(/\r\n/g, "\n");
  const lines = text.split("\n");
  const end = lines[0] === "---" && OWN_BLOCK.test(lines[1] ?? "") ? lines.indexOf("---", 1) : -1;
  if (end === -1) {
    return findSensitive(text, terms).map(({ kind, line }) => ({ kind, line }));
  }
  const strings = (value) => {
    if (typeof value === "string") {
      return [value];
    }
    return value !== null && typeof value === "object" ? Object.values(value).flatMap(strings) : [];
  };
  // The values this script writes: text, a number, a flag, nothing, or a list of those.
  const plain = (value) => (Array.isArray(value) ? value.every(plain) : value === null || typeof value !== "object");
  const finds = [];
  for (let index = 1; index < end; index += 1) {
    const match = /^([a-z_]+): (.*)$/.exec(lines[index]);
    let parsed;
    try {
      parsed = match ? JSON.parse(match[2]) : undefined;
    } catch {
      parsed = undefined;
    }
    if (match && OWN_KEYS.has(match[1]) && parsed !== undefined && plain(parsed)) {
      strings(parsed).forEach((value) => findSensitive(value, terms).forEach((find) => finds.push({ kind: find.kind, line: index + 1 })));
      continue;
    }
    // Any other line was added or changed by hand: all of it is scanned, with its key name,
    // which a pattern can need, and its decoded text too, because the JSON form doubles each
    // backslash of a path. Each kind counts once for the line.
    const kinds = new Set([lines[index], ...strings(parsed)].flatMap((value) => findSensitive(value, terms).map((find) => find.kind)));
    kinds.forEach((kind) => finds.push({ kind, line: index + 1 }));
  }
  findSensitive(lines.slice(end + 1).join("\n"), terms).forEach((find) => finds.push({ kind: find.kind, line: find.line + end + 1 }));
  return finds;
}

// What names one item, whatever path its file has.
// A release is named by GitHub's number of it, which stays when its tag is renamed. A copy from
// before that number was kept has only its tag.
// A release run is named by its version with no letter case, as its file name is.
const itemId = (top) => {
  if (top.kind === "release" && top.id != null) {
    return `release|#${top.id}`;
  }
  return top.kind === "release-run" ? `release-run|${String(top.version).toLowerCase()}` : `${top.kind}|${top.number ?? top.tag ?? top.version}`;
};

// A file is told by its folder, not only by its name: a release with the tag `run-1` has the
// raw copy `github/YYYY/MM/release-run-1.md`, which is no release run entry.
const isRawCopy = (file) => file.startsWith(`${RAW}/`) && /\/(?:issue|pull|release)-[^/]+$/.test(file);
const isRawRelease = (file) => file.startsWith(`${RAW}/`) && /\/release-[^/]+$/.test(file);
const isRunEntry = (file) => !file.startsWith(`${RAW}/`) && /\/release-run-[^/]+$/.test(file);

function setGone(text, gone) {
  const lines = text.split("\n");
  const end = lines.indexOf("---", 1);
  const kept = lines.slice(1, end).filter((line) => line !== "gone: true");
  if (gone) {
    kept.push("gone: true");
  }
  return ["---", ...kept, ...lines.slice(end)].join("\n");
}

function listFiles(dir, { links = false } = {}) {
  if (!fs.existsSync(dir)) {
    return [];
  }
  return fs
    .readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((entry) => (links ? entry.isSymbolicLink() : entry.isFile()))
    .map((entry) => posix(path.join(entry.parentPath, entry.name)))
    .sort();
}

// The error text of a tool can repeat what it was asked for (a tag, a path, a branch name), so
// it is cleaned before it is shown.
function errorText(error, find = (text) => findSensitive(text)) {
  const text = String(error.stderr || error.message).trim();
  return redact(text, find(text));
}

class Failure extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

// ---------------------------------------------------------------------------------------------
// Read GitHub

// `gh` pages by the first `pageInfo` of an answer, so the one of the threads stands before the nodes.
// The comments of a thread have their own query for the same reason.
const COMMENT_FIELDS = "author{ login } createdAt url body state";
const THREADS_QUERY = `query($owner:String!,$repo:String!,$n:Int!,$endCursor:String){ repository(owner:$owner,name:$repo){ pullRequest(number:$n){
  reviewThreads(first:100,after:$endCursor){ pageInfo{ hasNextPage endCursor } nodes{ id isResolved isOutdated path line
    comments(first:100){ pageInfo{ hasNextPage } nodes{ ${COMMENT_FIELDS} } } } } } } }`;
const COMMENTS_QUERY = `query($id:ID!,$endCursor:String){ node(id:$id){ ... on PullRequestReviewThread {
  comments(first:100,after:$endCursor){ pageInfo{ hasNextPage endCursor } nodes{ ${COMMENT_FIELDS} } } } } }`;

// `pull` is the PR as GitHub gives it. The repo of the head is null when a fork was deleted.
function isExportPull(pull, files) {
  const match = /^export\/(\d+)-history$/.exec(pull.head.ref);
  return (
    match !== null &&
    pull.head.repo?.full_name === REPO &&
    pull.base.ref === "main" &&
    pull.title === `[#${match[1]}] Export the history of #${match[1]}` &&
    files.every((file) => file.startsWith(`${HISTORY}/`) || file === `${DECISIONS}/README.md`)
  );
}

// Everything that only GitHub holds, as plain objects. `gh` and `git` take an argument list and
// return the output text, or throw.
// `find(text)` gives the sensitive finds of a text, with the private word list of the caller. A
// tag with a find is not looked up, and each error text is cleaned with the same rule.
export function readGitHub({ gh, git, find = (text) => findSensitive(text) }) {
  const safe = (error) => errorText(error, find);
  const json = (args, what) => {
    let out;
    try {
      out = gh(args);
    } catch (error) {
      throw Object.assign(new Failure(2, `gh failed (${what}): ${safe(error)}`), {
        notFound: /HTTP 404/.test(String(error.stderr || error.message))
      });
    }
    try {
      return JSON.parse(out);
    } catch {
      throw new Failure(2, `gh gave text that is not JSON (${what})`);
    }
  };
  const pages = (apiPath) => json(["api", "--paginate", "--slurp", `repos/${REPO}/${apiPath}`], apiPath).flat();
  const gitText = (args, what) => {
    try {
      return git(args);
    } catch (error) {
      throw new Failure(2, `git failed (${what}): ${safe(error)}`);
    }
  };

  // Every node of a paged GraphQL list. `list` takes the list out of the data of one page.
  const nodes = (query, fields, what, number, list) => {
    const lists = json(["api", "graphql", "--paginate", "--slurp", ...fields, "-f", `query=${query}`], `${what} of #${number}`).map((page) => list(page.data));
    if (lists.length === 0 || lists.some((item) => !item)) {
      throw new Failure(2, `gh gave no ${what} for #${number}`);
    }
    if (lists.at(-1).pageInfo.hasNextPage) {
      throw new Failure(2, `#${number} has more review threads or thread comments than gh gave`);
    }
    return lists.flatMap((item) => item.nodes);
  };

  const comments = new Map();
  for (const comment of pages("issues/comments?per_page=100")) {
    const number = Number(comment.issue_url.split("/").pop());
    const list = comments.get(number) ?? [];
    list.push({
      author: comment.user?.login ?? "ghost",
      created_at: comment.created_at,
      url: comment.html_url,
      body: lf(comment.body)
    });
    comments.set(number, list);
  }
  const common = (item) => ({
    number: item.number,
    title: item.title,
    labels: item.labels.map((label) => label.name).sort(),
    author: item.user?.login ?? "ghost",
    created_at: item.created_at,
    closed_at: item.closed_at,
    url: item.html_url,
    body: lf(item.body),
    comments: comments.get(item.number) ?? []
  });

  const issues = pages("issues?state=all&per_page=100")
    .filter((item) => !item.pull_request)
    .map((item) => ({ ...common(item), state: item.state, state_reason: item.state_reason ?? null }));

  // From copilot-plugin-cc: the first commits of this repo have no package.json. That is no version, not a failure.
  const version = (ref) => {
    if (gitText(["ls-tree", ref, "--", "package.json"], `ls-tree ${ref} package.json`).trim() === "") {
      return null;
    }
    const text = gitText(["show", `${ref}:package.json`], `show ${ref}:package.json`);
    try {
      return JSON.parse(text).version ?? null;
    } catch {
      throw new Failure(2, `package.json at ${ref} is not JSON`);
    }
  };
  const pulls = [];
  const pullItems = pages("pulls?state=all&per_page=100");
  // After the list was read, so that the commit of each merged PR in it is here.
  gitText(["fetch", "origin", "main"], "fetch origin main");
  for (const item of pullItems) {
    const pull = {
      ...common(item),
      state: item.merged_at ? "merged" : item.state,
      draft: item.draft,
      merged_at: item.merged_at,
      merge_commit: item.merged_at ? item.merge_commit_sha : null,
      head: item.head.ref,
      base: item.base.ref,
      exported: false,
      files: []
    };
    if (pull.head.startsWith("export/")) {
      // GitHub gives a renamed file as one entry: its old path counts too.
      pull.files = pages(`pulls/${pull.number}/files?per_page=100`).flatMap((file) =>
        file.previous_filename ? [file.filename, file.previous_filename] : [file.filename]
      );
      pull.exported = isExportPull(item, pull.files);
    }
    // A pending review is a draft that only its author can see. It is not public, so it is left out.
    const sent = pages(`pulls/${pull.number}/reviews?per_page=100`).filter((review) => review.state !== "PENDING");
    pull.reviews = sent.map((review) => ({
      author: review.user?.login ?? "ghost",
      state: review.state,
      submitted_at: review.submitted_at,
      commit: review.commit_id,
      url: review.html_url,
      body: lf(review.body)
    }));
    const threads = nodes(
      THREADS_QUERY,
      ["-F", `owner=${OWNER}`, "-F", `repo=${REPO.split("/")[1]}`, "-F", `n=${pull.number}`],
      "review threads",
      pull.number,
      (data) => data?.repository?.pullRequest?.reviewThreads
    );
    // A pending comment belongs to a review that was not sent. It is left out, and so is a
    // thread that holds nothing else.
    pull.threads = threads
      .map((thread) => ({
        path: thread.path,
        line: thread.line,
        resolved: thread.isResolved,
        outdated: thread.isOutdated,
        comments: (thread.comments.pageInfo.hasNextPage
          ? nodes(COMMENTS_QUERY, ["-f", `id=${thread.id}`], "thread comments", pull.number, (data) => data?.node?.comments)
          : thread.comments.nodes
        )
          .filter((comment) => comment.state !== "PENDING")
          .map((comment) => ({
            author: comment.author?.login ?? "ghost",
            created_at: comment.createdAt,
            url: comment.url,
            body: lf(comment.body)
          }))
      }))
      .filter((thread) => thread.comments.length > 0);
    pull.version_set = null;
    // Only `main` is fetched. A PR that merged into another branch has no commit here to read.
    if (!pull.exported && pull.merge_commit && pull.base === "main") {
      const after = version(pull.merge_commit);
      pull.version_set = after !== version(`${pull.merge_commit}^`) ? after : null;
    }
    pulls.push(pull);
  }

  const releases = pages("releases?per_page=100").map((item) => {
    let tagCommit = null;
    // A tag with sensitive text stops the export later, when all text is checked. It is not
    // looked up, so that no tool call and no error message holds it.
    const tagName = item.tag_name ?? "";
    if (!item.draft && tagName !== "" && find(tagName).length === 0) {
      try {
        // Each part of the tag is encoded: a `#` or `%` in it must not change the path.
        const tagPath = tagName.split("/").map(encodeURIComponent).join("/");
        const ref = json(["api", `repos/${REPO}/git/ref/tags/${tagPath}`], `the tag of release ${item.id}`);
        tagCommit =
          ref.object.type === "tag"
            ? json(["api", `repos/${REPO}/git/tags/${ref.object.sha}`], `the tag object of release ${item.id}`).object.sha
            : ref.object.sha;
      } catch (error) {
        if (!error.notFound) {
          throw error;
        }
      }
    }
    return {
      id: item.id ?? null,
      tag: tagName,
      name: item.name ?? "",
      draft: item.draft,
      prerelease: item.prerelease,
      author: item.author?.login ?? "ghost",
      created_at: item.created_at,
      published_at: item.published_at,
      target: item.target_commitish,
      tag_commit: tagCommit,
      url: item.html_url,
      body: lf(item.body)
    };
  });
  return { issues, pulls, releases };
}

// ---------------------------------------------------------------------------------------------
// Render the raw copies

const RAW_NOTE = "Raw copy from GitHub. Do not edit: `npm run history -- export` rewrites this file.";

function part(label, who, when, url, cleanText) {
  const text = cleanText.trim();
  return `***\n\n**${label}** by \`${who}\`, ${when}${url ? `, ${url}` : ""}\n\n${text === "" ? "_(empty)_" : text}\n`;
}

// The files of one export: path -> text. `clean(text, place, isPublic)` replaces sensitive text.
export function renderRaw(data, clean, refused = []) {
  const files = new Map();
  // Two items must never share a file, also not on a disk that ignores the case of letters.
  // A clash is reported at the end, so that all text is checked for sensitive content first.
  const taken = new Map();
  let clash = null;
  const put = (file, text) => {
    const key = file.toLowerCase();
    if (taken.has(key)) {
      clash ??= `two items give the same file (${taken.get(key)} and ${file}); no history file was written`;
      return;
    }
    taken.set(key, file);
    files.set(file, text);
  };
  const runDates = new Map();
  for (const issue of data.issues) {
    const file = `${RAW}/${month(issue.created_at)}/issue-${pad(issue.number)}.md`;
    const title = clean(issue.title, issue.url);
    const body = clean(issue.body, issue.url);
    const top = renderTop({
      kind: "issue",
      number: issue.number,
      title,
      state: issue.state,
      state_reason: issue.state_reason,
      labels: issue.labels.map((name) => clean(name, issue.url)),
      author: clean(issue.author, issue.url),
      created_at: issue.created_at,
      closed_at: issue.closed_at,
      url: issue.url,
      headings: headings(body)
    });
    const parts = [
      part("Body", clean(issue.author, issue.url), issue.created_at, issue.url, body),
      ...issue.comments.map((c) => part("Comment", clean(c.author, c.url), c.created_at, c.url, clean(c.body, c.url)))
    ];
    put(file, `${top}\n# Issue #${issue.number}: ${title}\n\n${RAW_NOTE}\n\n${parts.join("\n")}`);
  }

  for (const pull of data.pulls) {
    const file = `${RAW}/${month(pull.created_at)}/pull-${pad(pull.number)}.md`;
    const title = clean(pull.title, pull.url);
    const body = clean(pull.body, pull.url);
    pull.files.forEach((name) => clean(name, pull.url));
    const runs = releaseRuns(pull);
    const top = renderTop({
      kind: "pull",
      number: pull.number,
      title,
      state: pull.state,
      draft: pull.draft,
      labels: pull.labels.map((name) => clean(name, pull.url)),
      author: clean(pull.author, pull.url),
      created_at: pull.created_at,
      closed_at: pull.closed_at,
      merged_at: pull.merged_at,
      merge_commit: pull.merge_commit,
      head: clean(pull.head, pull.url),
      base: clean(pull.base, pull.url),
      url: pull.url,
      headings: headings(body),
      version_set: pull.version_set,
      release_runs: runs.map((run) => run.version)
    });
    const parts = [
      part("Body", clean(pull.author, pull.url), pull.created_at, pull.url, body),
      ...pull.comments.map((c) => part("Comment", clean(c.author, c.url), c.created_at, c.url, clean(c.body, c.url))),
      ...pull.reviews.map((r) =>
        part(`Review (${r.state}, on commit \`${r.commit}\`)`, clean(r.author, r.url), r.submitted_at ?? "no date", r.url, clean(r.body, r.url))
      ),
      ...pull.threads.flatMap((thread) => {
        const where = `\`${clean(thread.path, thread.comments[0].url)}\`${thread.line ? ` line ${thread.line}` : ""}`;
        const state = `${thread.resolved ? "resolved" : "not resolved"}${thread.outdated ? ", outdated" : ""}`;
        return thread.comments.map((c, index) =>
          part(index === 0 ? `Review thread on ${where} (${state})` : "Reply in the thread", clean(c.author, c.url), c.created_at, c.url, clean(c.body, c.url))
        );
      })
    ];
    // Its text is checked above. A copy of it would make each export need one more export.
    if (pull.exported) {
      continue;
    }
    put(file, `${top}\n# PR #${pull.number}: ${title}\n\n${RAW_NOTE}\n\n${parts.join("\n")}`);

    for (const run of runs) {
      const runFile = `${HISTORY}/${month(pull.merged_at)}/release-run-${safeTag(run.version)}.md`;
      const ticket = /^\[#(\d+)\]/.exec(pull.title);
      const runTop = renderTop({
        kind: "release-run",
        version: run.version,
        pr: pull.number,
        ticket: ticket ? Number(ticket[1]) : null,
        merge_commit: pull.merge_commit,
        date: run.created_at,
        url: run.url
      });
      const table = clean(run.body.split("\n").slice(1).join("\n"), run.url).trim();
      // One version has one release run entry. If two PRs set the same version (a revert, then
      // the change again), the newest table is the result of that version.
      const earlier = [...runDates].find(([, other]) => other.version.toLowerCase() === run.version.toLowerCase());
      if (earlier) {
        if (earlier[1].date >= run.created_at) {
          continue;
        }
        files.delete(earlier[0]);
        taken.delete(earlier[0].toLowerCase());
        runDates.delete(earlier[0]);
      }
      runDates.set(runFile, { version: run.version, date: run.created_at });
      put(
        runFile,
        `${runTop}\n# Release run ${run.version}\n\nThe result of the release run for ${link(runFile, file, `PR #${pull.number}`)}, ` +
          `copied from its table comment on GitHub (${run.url}). Do not edit: \`npm run history -- export\` rewrites this file.\n\n${table}\n`
      );
    }
  }

  for (const release of data.releases) {
    // The place of a find in a release does not use the release URL, because that URL holds the tag.
    // A draft has a place of its own, so a find that was acknowledged there is new when it gets public.
    const place = `https://github.com/${REPO}/releases (the ${release.draft ? "draft release" : "release"} that was created at ${release.created_at})`;
    // The tag names the release, its file and its URL, so it cannot be replaced in the copy. A
    // tag with sensitive text stops the export: the owner renames the tag, or changes the list.
    const tag = release.tag;
    // Every text of the release is checked, also when its tag stops the export.
    const name = clean(release.name, place, !release.draft);
    const author = clean(release.author, place, !release.draft);
    const target = clean(release.target, place, !release.draft);
    const notes = clean(release.body, place, !release.draft);
    const cleanTag = clean(tag, place, !release.draft);
    // Only people with push access see a draft, so it is no part of the public history.
    if (release.draft) {
      continue;
    }
    if (cleanTag !== tag) {
      refused.push(place);
      continue;
    }
    // GitHub gives each release a tag. Without one there is no file name for its copy. The
    // stop comes at the end, as for a clash, so that all text is checked first.
    if (tag === "") {
      clash ??= `release ${release.id} has no tag; no history file was written`;
      continue;
    }
    const file = `${RAW}/${month(release.created_at)}/release-${safeTag(tag)}.md`;
    const top = renderTop({
      kind: "release",
      id: release.id,
      tag,
      name,
      draft: release.draft,
      prerelease: release.prerelease,
      author,
      created_at: release.created_at,
      published_at: release.published_at,
      target,
      tag_commit: release.tag_commit,
      url: release.url
    });
    // Two tags can give one file: by letter case, or by a character that a file name cannot hold.
    put(
      file,
      `${top}\n# Release ${tag}${name && name !== tag ? `: ${name}` : ""}\n\n${RAW_NOTE}\n\n` +
        part("Notes", author, release.published_at ?? release.created_at, release.url, notes)
    );
  }
  if (clash !== null) {
    throw new Failure(2, clash);
  }
  return files;
}

// The newest release run table on a merged PR, for the version that this PR set. Only the
// owner's comments count. A table for another version, or on a PR that set no version, is no
// release run of this PR.
function releaseRuns(pull) {
  if (pull.state !== "merged" || !pull.version_set) {
    return [];
  }
  const byVersion = new Map();
  for (const comment of pull.comments) {
    const match = /^Release run (v\S+)$/.exec(comment.body.split("\n")[0].trimEnd());
    if (match && comment.author === OWNER && match[1] === `v${pull.version_set}`) {
      const earlier = byVersion.get(match[1]);
      if (!earlier || earlier.created_at < comment.created_at) {
        byVersion.set(match[1], { ...comment, version: match[1] });
      }
    }
  }
  return [...byVersion.values()];
}

// ---------------------------------------------------------------------------------------------
// Build the entries and the generated pages

const KNOWN_NAMES = [
  /^(?:README|current-state|open|gaps)\.md$/,
  /^\d{4}\/\d{2}\/(?:README|ticket-\d{3,}|pr-\d{3,}|release-run-[\w.+-]+)\.md$/,
  /^github\/\d{4}\/\d{2}\/(?:README|issue-\d{3,}|pull-\d{3,}|release-[\w.+-]+)\.md$/
];
// The build error for a release run entry outside a month folder; `check` looks for it.
const STRAY_RUN = "a release run entry that is not in a YYYY/MM folder";
const ENTRY_NAME = /^\d{4}\/\d{2}\/(?:ticket|pr)-\d{3,}\.md$/;
const GENERATED_FIELD = /^See (?:`## ([^`]+)`(?: and `## ([^`]+)`)? in|the text of) \[PR #(\d+)\]\([^)\s]*\)\.$/;

// From copilot-plugin-cc: only a pointer that the build can write for this field of the entry of this PR
// counts. A pointer to another PR or section was written by a person, so the build keeps it.
export const isGenerated = (text, pr, field) => {
  const match = GENERATED_FIELD.exec(text);
  if (match === null) {
    return text === NOT_RECORDED;
  }
  const index = FIELDS.findIndex(([name]) => name === field);
  const named = [match[1], match[2]].filter(Boolean);
  return Number(match[3]) === pr && (named.length === 0 ? index < 2 : named.every((name) => FIELDS[index][1].includes(name)));
};

// The parts of an entry file. Throws when a marker or a field is missing or out of order.
export function parseEntry(text) {
  const lines = text.split("\n");
  const header = lines.indexOf(HEADER_MARK);
  const fields = lines.indexOf(FIELDS_MARK);
  if (header === -1 || fields === -1 || fields < header) {
    throw new Error("a marker line is missing");
  }
  const rest = lines.slice(fields + 1);
  const starts = rest.map((line, index) => (/^## /.test(line) ? index : -1)).filter((index) => index !== -1);
  const names = starts.map((index) => rest[index].slice(3).trim());
  const wanted = FIELDS.map(([name]) => name);
  if (names.join("|") !== wanted.join("|")) {
    throw new Error(`the fields are not ${wanted.map((name) => `"${name}"`).join(", ")} in this order`);
  }
  const values = {};
  starts.forEach((start, index) => {
    // From copilot-plugin-cc: a blank field holds no fact, so it is a gap.
    values[names[index]] = rest.slice(start + 1, starts[index + 1] ?? rest.length).join("\n").trim() || NOT_RECORDED;
  });
  return { notes: rest.slice(0, starts[0]).join("\n").trim(), fields: values };
}

// The number of the PR that an entry is for, from its header.
function entryPull(text) {
  const match = /^- PR: \[#(\d+)\]/m.exec(text);
  return match ? Number(match[1]) : null;
}

function generatedField(sections, pull, pullFile, entryFile, wholeText) {
  const present = sections.filter((name) => pull.headings.includes(name));
  const target = link(entryFile, pullFile, `PR #${pull.number}`);
  if (present.length > 0) {
    return `See ${present.map((name) => `\`## ${name}\``).join(" and ")} in ${target}.`;
  }
  return wholeText ? `See the text of ${target}.` : NOT_RECORDED;
}

// From copilot-plugin-cc: the tickets of the port share the spec folder of ticket #2, which does not carry
// their numbers.
const SHARED_SPEC = ".specify/specs/002-antigravity-plugin-port";
const IN_SHARED_SPEC = new Set([2, 3, 4, 5, 6, 7, 8, 9]);

function planningFolder(root, number) {
  for (const folder of [".specify/specs", ".specify/bugs"]) {
    const dir = path.join(root, folder);
    if (fs.existsSync(dir)) {
      const name = fs.readdirSync(dir).sort().find((entry) => entry.startsWith(`${pad(number)}-`));
      if (name) {
        return `${folder}/${name}/`;
      }
    }
  }
  return IN_SHARED_SPEC.has(number) && fs.existsSync(path.join(root, SHARED_SPEC)) ? `${SHARED_SPEC}/` : null;
}

// What `build` writes: `files` (path -> text), `remove` (generated pages that have no content
// any more) and `errors` (files that `build` cannot read).
export function computeBuild(root) {
  const errors = [];
  const read = (file) => fs.readFileSync(path.join(root, file), "utf8").replace(/\r\n/g, "\n");
  const tops = (dir, names) => {
    const found = [];
    for (const file of listFiles(path.join(root, dir)).map((full) => posix(path.relative(root, full)))) {
      if (names.test(path.posix.basename(file))) {
        try {
          found.push({ file, ...parseTop(read(file)) });
        } catch (error) {
          errors.push(`${file}: ${error.message}`);
        }
      }
    }
    return found;
  };
  const raw = tops(RAW, /^(?:issue|pull|release)-.*\.md$/);
  const issues = raw.filter((item) => item.kind === "issue");
  const pulls = raw.filter((item) => item.kind === "pull");
  const releases = raw.filter((item) => item.kind === "release");
  const runs = tops(HISTORY, /^release-run-.*\.md$/).filter((item) => item.kind === "release-run");

  const files = new Map();
  const entries = [];
  const movedEntries = [];
  const entryByPull = new Map();
  for (const full of listFiles(path.join(root, HISTORY))) {
    const file = posix(path.relative(root, full));
    if (ENTRY_NAME.test(file.slice(HISTORY.length + 1))) {
      const pr = entryPull(read(file));
      if (pr !== null) {
        entryByPull.set(pr, [...(entryByPull.get(pr) ?? []), file]);
      } else {
        // The PR line says whose entry the file is. Without it the command cannot move the
        // entry with its PR, and could take its text for another PR.
        errors.push(`${file}: an entry with no \`- PR: [#n]\` line; put the line back, or delete the file`);
      }
    }
  }
  // An entry says that a change is on `main`. A PR that merged into another branch has its raw
  // copy and no entry: its change reaches `main` only with the PR of that branch.
  const merged = pulls
    .filter((pull) => pull.state === "merged" && pull.base === "main")
    .sort((a, b) => (a.merged_at < b.merged_at ? -1 : 1));
  const taken = new Set();
  for (const pull of merged) {
    const match = /^\[#(\d+)\]/.exec(pull.title);
    const ticket = match && !taken.has(Number(match[1])) ? Number(match[1]) : null;
    if (ticket !== null) {
      taken.add(ticket);
    }
    const issue = match ? issues.find((item) => item.number === Number(match[1])) : null;
    const file = `${HISTORY}/${month(pull.merged_at)}/${ticket !== null ? `ticket-${pad(ticket)}` : `pr-${pad(pull.number)}`}.md`;

    let state = "merged, not a release";
    if (pull.version_set) {
      const tag = `v${pull.version_set}`;
      const release = releases.find((item) => item.tag === tag && !item.draft && !item.gone && item.tag_commit === pull.merge_commit);
      const run = runs.find((item) => item.version === tag && item.pr === pull.number && !item.gone);
      const runText = run ? link(file, run.file, "release run") : null;
      state = release
        ? `released as ${tag} (${link(file, release.file, "release")}, ${runText ?? "no release run table on the PR"})`
        : `merged with version ${pull.version_set}, not released${runText ? ` (${runText})` : ""}`;
    }
    let planning = "none";
    let issueLine = "none (a PR with no ticket)";
    if (match) {
      const number = Number(match[1]);
      const folder = planningFolder(root, number);
      planning = folder
        ? link(file, folder, `\`${folder}\``)
        : issue?.headings.includes("Plan comparison")
          ? `the \`## Plan comparison\` of ${link(file, issue.file, `issue #${number}`)}`
          : "none in the repo";
      const label = issue?.labels.find((name) => TYPE_LABELS.includes(name));
      issueLine = issue
        ? `${link(file, issue.file, `#${number}`)}, ${label ? `label \`${label}\`` : "no type label"}`
        : `#${number} (no raw copy)`;
    }
    // A later PR of the same ticket has its own entry, under its own number and title.
    const title =
      ticket !== null ? `#${ticket} ${issue?.title ?? pull.title.replace(/^\[#\d+\]\s*/, "")}` : `PR #${pull.number} ${pull.title}`;
    const header = [
      `- Issue: ${issueLine}`,
      `- PR: ${link(file, pull.file, `#${pull.number}`)}, merged ${day(pull.merged_at)}`,
      `- Commit on \`main\`: \`${pull.merge_commit}\``,
      `- State: ${state}`,
      `- Planning notes: ${planning}`
    ];

    // The entry of this PR can be at another path: its path comes from the PR title, and a title
    // can be edited after the merge. Its notes and fields move with it, and the old file goes.
    // The PR that the file at the target path names: a number, null (no PR line), or undefined (no file).
    const at = fs.existsSync(path.join(root, file)) ? entryPull(read(file)) : undefined;
    const paths = entryByPull.get(pull.number) ?? [];
    // Two files for this PR, and neither is at the target path: the command cannot know which
    // one holds the text to keep, so a person must remove one.
    if (at !== pull.number && paths.length > 1) {
      errors.push(`${paths.join(" and ")}: both are an entry of PR #${pull.number}; keep one and delete the other`);
      continue;
    }
    const prior = at === pull.number ? file : (paths[0] ?? null);
    // A file at the target path that names another PR is not this entry: its text belongs to
    // that PR. A file with no PR line is an error of its own (above), and is never replaced.
    if (at === null) {
      continue;
    }
    // A file that names a PR with no entry of its own in this build (not merged into `main`, or
    // no raw copy) will not move away, so its text would be lost.
    if (typeof at === "number" && at !== pull.number && !merged.some((other) => other.number === at)) {
      errors.push(`${file}: the entry of PR #${at} is in the way of the entry of PR #${pull.number}`);
      continue;
    }
    const source = prior;
    let old = { notes: "", fields: {} };
    if (source !== null) {
      try {
        old = parseEntry(read(source));
      } catch (error) {
        errors.push(`${source}: ${error.message}`);
        continue;
      }
    }
    // Each other file that names this PR goes: the old path of a move, also when an earlier run
    // stopped after it wrote the new path and before it removed the old one. Such a file holds
    // the same hand-written text. A file with other hand-written text is not removed on a
    // guess: a person keeps one.
    const byHand = (entry) => JSON.stringify([entry.notes, FIELDS.map(([name]) => (isGenerated(entry.fields[name] ?? "", pull.number, name) ? null : entry.fields[name]))]);
    const others = paths.filter((other) => other !== file);
    const differs = others.filter((other) => {
      try {
        return byHand(parseEntry(read(other))) !== byHand(old);
      } catch {
        return true;
      }
    });
    if (differs.length > 0) {
      errors.push(`${[file, ...differs].join(" and ")}: both are an entry of PR #${pull.number} with other text; keep one and delete the other`);
      continue;
    }
    movedEntries.push(...others);
    const fields = FIELDS.map(([name, sections], index) => {
      const fresh = generatedField(sections, pull, pull.file, file, !match && index < 2);
      const kept = old.fields[name];
      return [name, kept !== undefined && !isGenerated(kept, pull.number, name) ? kept : fresh];
    });
    files.set(
      file,
      [
        `# ${literal(title)}`,
        "",
        HEADER_MARK,
        ...header,
        FIELDS_MARK,
        ...(old.notes ? [old.notes] : []),
        ...fields.flatMap(([name, text]) => ["", `## ${name}`, "", text]),
        ""
      ].join("\n")
    );
    entries.push({ file, title, pull, state, fields, date: pull.merged_at });
  }

  // The index of each month.
  const months = new Map();
  const inMonth = (key) => months.get(key) ?? months.set(key, { entries: [], runs: [], raw: [] }).get(key);
  entries.forEach((entry) => inMonth(month(entry.date)).entries.push(entry));
  for (const run of runs) {
    // The month of a release run entry is its folder, where the export put it.
    const key = /^(\d{4}\/\d{2})\/release-run-[^/]+$/.exec(run.file.slice(HISTORY.length + 1))?.[1];
    if (key === undefined) {
      errors.push(`${run.file}: ${STRAY_RUN} of ${HISTORY}`);
    } else {
      inMonth(key).runs.push(run);
    }
  }
  raw.forEach((item) => inMonth(item.file.slice(RAW.length + 1, RAW.length + 8)).raw.push(item));
  const plain = (text) => text.replace(/\[([^\]]*)\]\([^)]*\)/g, "$1");
  for (const [key, group] of months) {
    const file = `${HISTORY}/${key}/README.md`;
    // By time; the full time stamp keeps #5 before #10 on one day.
    const lines = [
      ...group.entries.map((entry) => [
        entry.date,
        `- ${day(entry.date)}: ${link(file, entry.file, entry.title)}. Commit \`${entry.pull.merge_commit.slice(0, 7)}\`, ` +
          `PR #${entry.pull.number}, ${plain(entry.state)}.`
      ]),
      ...group.runs.map((run) => [run.date, `- ${day(run.date)}: ${link(file, run.file, `Release run ${run.version}`)}, PR #${run.pr}${run.gone ? ", no longer on GitHub" : ""}.`])
    ]
      .sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : a[1] < b[1] ? -1 : 1))
      .map(([, line]) => line);
    if (lines.length > 0) {
      files.set(
        file,
        `# History of ${key.replace("/", "-")}\n\nBuilt by \`npm run history\`. Do not edit.\n\n${lines.join("\n")}\n` +
          // A month can hold a merge or a release run and no item that was created in it.
          (group.raw.length > 0 ? `\nThe raw copies of this month: ${link(file, `${RAW}/${key}/README.md`, "list")}.\n` : "")
      );
    }
    if (group.raw.length > 0) {
      const rawFile = `${RAW}/${key}/README.md`;
      const rawLines = group.raw.map((item) => `- ${link(rawFile, item.file, rawTitle(item))}, ${rawState(item)}`);
      files.set(rawFile, `# Raw copies of ${key.replace("/", "-")}\n\nBuilt by \`npm run history\`. Do not edit.\n\n${rawLines.join("\n")}\n`);
    }
  }

  // Decision records.
  const decisions = [];
  const numbers = new Map();
  for (const full of listFiles(path.join(root, DECISIONS))) {
    const name = path.posix.basename(full);
    const match = /^(\d{4})-.+\.md$/.exec(name);
    if (match) {
      const text = read(`${DECISIONS}/${name}`);
      const status = /^- Status: (.+)$/m.exec(text)?.[1] ?? "no status line";
      decisions.push({
        name,
        title: /^# (.+)$/m.exec(text)?.[1] ?? name,
        status: plain(status),
        date: /^- Date: (.+)$/m.exec(text)?.[1] ?? "no date line"
      });
      numbers.set(match[1], [...(numbers.get(match[1]) ?? []), name]);
    }
  }
  for (const [number, names] of numbers) {
    if (names.length > 1) {
      errors.push(`${DECISIONS}: ${names.join(" and ")} have the same number ${number}`);
    }
  }
  files.set(
    `${DECISIONS}/README.md`,
    "# Decision records\n\nBuilt by `npm run history`. Do not edit. The rules for a record are in " +
      `${link(`${DECISIONS}/README.md`, "docs/development.md", "docs/development.md")} ("History").\n\n` +
      `${decisions.map((d) => `- [${d.title}](${d.name}): ${d.status}, ${d.date}`).join("\n") || "None."}\n`
  );

  // The gap list.
  const gapsFile = `${HISTORY}/gaps.md`;
  const gaps = entries.flatMap((entry) =>
    entry.fields
      .filter(([, text]) => text.includes(NOT_RECORDED))
      .map(([name]) => `- ${link(gapsFile, entry.file, entry.title)}: ${name}`)
  );
  files.set(
    gapsFile,
    "# Gaps\n\nBuilt by `npm run history`. Do not edit. Each line is a field of an entry that says `not recorded`: " +
      `no source gives the fact yet.\n\n${gaps.length > 0 ? gaps.join("\n") : "No gaps."}\n`
  );

  // The open list and the current state.
  const live = (item) => !item.gone;
  const openIssues = issues.filter((item) => live(item) && item.state === "open").sort((a, b) => a.number - b.number);
  const openPulls = pulls.filter((item) => live(item) && item.state === "open").sort((a, b) => a.number - b.number);
  const openLine = (from, item) =>
    `- ${link(from, item.file, `#${item.number} ${item.title}`)}` +
    `${item.labels.length > 0 ? ` (${item.labels.map((name) => `\`${name}\``).join(", ")})` : ""}` +
    `${item.labels.includes("question") ? ": waits for the owner" : ""}`;
  const openFile = `${HISTORY}/open.md`;
  const openList = (from, items) => (items.length > 0 ? items.map((item) => openLine(from, item)).join("\n") : "None.");
  files.set(
    openFile,
    "# Open issues and PRs\n\nBuilt by `npm run history`. Do not edit. The state is that of the last export.\n\n" +
      `## Issues\n\n${openList(openFile, openIssues)}\n\n## PRs\n\n${openList(openFile, openPulls)}\n`
  );

  const stateFile = `${HISTORY}/current-state.md`;
  // The newest date of an item or a release run, not of another comment or a review. GitHub's own "updated"
  // time is not used: it also changes when an export PR refers to the issue, so each export would change
  // the page again.
  const stamp =
    [...raw, ...runs]
      .flatMap((item) => [item.created_at, item.closed_at, item.merged_at, item.published_at, item.date])
      .filter(Boolean)
      .sort()
      .pop() ?? "";
  const lastRelease = releases
    .filter((item) => live(item) && !item.draft)
    .sort((a, b) => (a.published_at < b.published_at ? -1 : 1))
    .pop();
  const first = (items) =>
    `${openList(stateFile, items.slice(0, 15))}${items.length > 15 ? `\n- and ${items.length - 15} more: ${link(stateFile, openFile, "the full list")}` : ""}`;
  const recent = [...entries].reverse().slice(0, 5);
  files.set(
    stateFile,
    [
      "# Current state",
      "",
      "Built by `npm run history`. Do not edit. Read this page first, then check the files it links to: notes get old.",
      "",
      `- Newest date of an issue, a PR, a release or a release run in the raw copies: ${stamp === "" ? "no export yet" : stamp}`,
      `- Last release: ${lastRelease ? `${link(stateFile, lastRelease.file, lastRelease.tag)}, published ${day(lastRelease.published_at)}` : "none"}`,
      `- Decision records: ${decisions.length} (${link(stateFile, `${DECISIONS}/README.md`, "list")})`,
      `- Gaps in the record: ${gaps.length} (${link(stateFile, gapsFile, "list")})`,
      `- All entries by month: ${link(stateFile, `${HISTORY}/README.md`, "index")}`,
      "",
      "## Last merged changes",
      "",
      recent.length > 0
        ? recent.map((entry) => `- ${day(entry.date)}: ${link(stateFile, entry.file, entry.title)}, ${plain(entry.state)}`).join("\n")
        : "None.",
      "",
      `## Open issues (${openIssues.length})`,
      "",
      first(openIssues),
      "",
      `## Open PRs (${openPulls.length})`,
      "",
      first(openPulls),
      ""
    ].join("\n")
  );

  const indexFile = `${HISTORY}/README.md`;
  const monthLines = [...months.keys()].sort().map((key) => {
    const group = months.get(key);
    const entryPart =
      group.entries.length + group.runs.length > 0
        ? `${link(indexFile, `${HISTORY}/${key}/README.md`, key.replace("/", "-"))}: ${count(group.entries.length, "merged change", "merged changes")}, ${count(group.runs.filter((run) => !run.gone).length, "release run", "release runs")}`
        : `${key.replace("/", "-")}: no merged change`;
    return `- ${entryPart}${group.raw.length > 0 ? `; ${link(indexFile, `${RAW}/${key}/README.md`, count(group.raw.length, "raw copy", "raw copies"))}` : ""}`;
  });
  files.set(
    indexFile,
    [
      "# History",
      "",
      "Built by `npm run history`. Do not edit. What this folder holds and who writes it: " +
        `${link(indexFile, "docs/development.md", "docs/development.md")} ("History").`,
      "",
      `- ${link(indexFile, stateFile, "Current state")}: where the work stands now.`,
      `- ${link(indexFile, openFile, "Open issues and PRs")}.`,
      `- ${link(indexFile, gapsFile, "Gaps")}: facts that no source gives yet.`,
      `- ${link(indexFile, `${DECISIONS}/README.md`, "Decision records")}.`,
      "",
      "## Months",
      "",
      monthLines.length > 0 ? monthLines.join("\n") : "None.",
      ""
    ].join("\n")
  );

  const remove = listFiles(path.join(root, HISTORY))
    .map((full) => posix(path.relative(root, full)))
    .filter((file) => !files.has(file) && (path.posix.basename(file) === "README.md" || movedEntries.includes(file)));
  return { files, remove, errors, entries };
}

function rawTitle(item) {
  if (item.kind === "issue") {
    return `Issue #${item.number}: ${item.title}`;
  }
  return item.kind === "pull" ? `PR #${item.number}: ${item.title}` : `Release ${item.tag}`;
}

function rawState(item) {
  if (item.gone) {
    return "no longer on GitHub";
  }
  return item.kind === "release" ? (item.draft ? "draft" : "published") : item.state;
}

// Two steps: first each changed file is written in full beside its target, then all of them
// take their names. So a write that fails leaves every old file as it was. That matters when
// entries change places: one entry's new text must not replace another entry's old text
// before that one is safe too.
//
// Between the two steps a marker file says that every pending file is complete. From then on
// the pending files are the only copy of some new text, so they are never deleted: when a
// rename fails, or the process stops, the next run finds the marker and finishes the renames.
const MARKER = `${HISTORY}/.all-pending-files-are-complete`;

function writeAll(root, files, write, rename = fs.renameSync, remove = []) {
  const pending = [];
  try {
    for (const [file, text] of files) {
      const full = path.join(root, file);
      let same;
      try {
        same = fs.existsSync(full) && fs.readFileSync(full, "utf8") === text;
      } catch (error) {
        throw new Failure(2, `cannot read ${file}: ${error.message}`);
      }
      if (!same) {
        try {
          write(`${full}.pending`, text);
        } catch (error) {
          throw new Failure(2, `cannot write ${file}: ${error.message}`);
        }
        pending.push(full);
      }
    }
  } catch (error) {
    for (const full of pending) {
      fs.rmSync(`${full}.pending`, { force: true });
    }
    throw error;
  }
  if (pending.length === 0 && remove.length === 0) {
    return;
  }
  // The marker also holds the old paths to delete, so a later run of any command can finish.
  const marker = path.join(root, MARKER);
  try {
    fs.mkdirSync(path.dirname(marker), { recursive: true });
    write(marker, JSON.stringify(remove)); // written whole, or not at all
  } catch (error) {
    for (const full of pending) {
      fs.rmSync(`${full}.pending`, { force: true });
    }
    throw new Failure(2, `cannot write ${MARKER}: ${error.message}`);
  }
  finishPending(root, pending, rename);
}

// Give each complete pending file its name, delete the old paths that the marker lists, then
// remove the marker.
function finishPending(root, targets, rename = fs.renameSync) {
  for (const full of targets) {
    try {
      rename(`${full}.pending`, full);
    } catch (error) {
      throw new Failure(2, `cannot write ${posix(path.relative(root, full))}: ${error.message}. Run the command again to finish.`);
    }
  }
  const marker = path.join(root, MARKER);
  let remove;
  try {
    remove = JSON.parse(fs.readFileSync(marker, "utf8"));
    if (!Array.isArray(remove)) {
      throw new Error("it holds no list");
    }
  } catch (error) {
    // The list of old paths is lost. Nothing is deleted on a guess: `check` names what is left.
    throw new Failure(2, `cannot read ${MARKER}: ${error.message}. Delete that file, then run \`npm run history -- check\`.`);
  }
  for (const file of remove) {
    // Only a file of the history folder, whatever the marker says.
    if (typeof file === "string" && file.startsWith(`${HISTORY}/`) && !file.includes("\\") && path.posix.normalize(file) === file) {
      try {
        fs.rmSync(path.join(root, file), { force: true });
      } catch (error) {
        throw new Failure(2, `cannot delete ${file}: ${error.message}. Run the command again to finish.`);
      }
    }
  }
  fs.rmSync(marker, { force: true });
}

// The text goes to a file next to the target, which then takes the target's name. A write that
// stops half-way leaves the old file whole: an entry can hold text that no export can make again.
export function defaultWrite(full, text, writeFile = fs.writeFileSync) {
  fs.mkdirSync(path.dirname(full), { recursive: true });
  const partial = `${full}.partial`;
  try {
    writeFile(partial, text);
    fs.renameSync(partial, full);
  } catch (error) {
    fs.rmSync(partial, { force: true });
    throw error;
  }
}

// What an earlier run left when it stopped. A `.partial` file is half-written: it goes. With the
// marker, every `.pending` file is complete and the renames are finished here. Without the
// marker the set of `.pending` files is not complete, so they go and the old files stay.
// Only the command writes in `docs/history/`. In `docs/decisions/` it writes `README.md` alone,
// so a person's own draft with such a name is left there.
function dropLeftovers(root, rename = fs.renameSync) {
  const left = [
    ...listFiles(path.join(root, HISTORY)),
    ...listFiles(path.join(root, DECISIONS)).filter((name) => /\/README\.md\.(?:partial|pending|pending\.partial)$/.test(name))
  ];
  for (const full of left.filter((name) => name.endsWith(".partial"))) {
    fs.rmSync(full, { force: true });
  }
  const pending = left.filter((name) => name.endsWith(".pending"));
  if (fs.existsSync(path.join(root, MARKER))) {
    finishPending(root, pending.map((name) => name.slice(0, -".pending".length)), rename);
  } else {
    for (const full of pending) {
      fs.rmSync(full, { force: true });
    }
  }
}

export function build(root, { write = defaultWrite, rename = fs.renameSync } = {}) {
  dropLeftovers(root, rename);
  const result = computeBuild(root);
  if (result.errors.length > 0) {
    // Cleaned by the patterns: the build command has no word list.
    throw new Failure(2, result.errors.map((error) => tidy(error, [], root)).join("\n"));
  }
  writeAll(root, result.files, write, rename, result.remove);
  return result;
}

// ---------------------------------------------------------------------------------------------
// Check

function deadLinks(root, file, input) {
  const dead = [];
  // Text in a code span is no link in Markdown (a label name that holds `](`): it is blanked.
  const text = input.replace(/`[^`\n]*`/g, (span) => " ".repeat(span.length));
  for (const match of text.matchAll(/\]\(([^)\s]+)\)/g)) {
    const target = match[1].split("#")[0];
    if (target !== "" && !/^[a-z][a-z0-9+.-]*:/i.test(target)) {
      const full = path.join(root, path.posix.dirname(file), target);
      if (!fs.existsSync(full)) {
        dead.push(`${file}: the link to ${match[1]} points to no file`);
      }
    }
  }
  return dead;
}

// The problems that `check` reports. `gitShow(ref, file)` gives a file's text at a ref, or null;
// `changedPaths(ref)` gives the paths that differ from the ref.
export function check(root, { terms = [], exportBase = null, gitShow = null, changedPaths = null } = {}) {
  const { files, remove, errors } = computeBuild(root);
  const problems = [...errors];
  const onDisk = (file) => {
    const full = path.join(root, file);
    return fs.existsSync(full) ? fs.readFileSync(full, "utf8").replace(/\r\n/g, "\n") : null;
  };
  for (const [file, text] of files) {
    const now = onDisk(file);
    if (now === null) {
      problems.push(`${file}: missing; run \`npm run history -- build\``);
    } else if (now !== text) {
      problems.push(`${file}: stale; run \`npm run history -- build\``);
    }
  }
  for (const file of remove) {
    problems.push(`${file}: a file that \`build\` would remove; run \`npm run history -- build\``);
  }
  // From copilot-plugin-cc: `check` does not follow a link, so what it points to would not be checked.
  for (const dir of [HISTORY, DECISIONS]) {
    listFiles(path.join(root, dir), { links: true }).forEach((full) => problems.push(`${posix(path.relative(root, full))}: a link, not a file`));
  }
  const historyFiles = listFiles(path.join(root, HISTORY)).map((full) => posix(path.relative(root, full)));
  const decisionFiles = listFiles(path.join(root, DECISIONS)).map((full) => posix(path.relative(root, full)));
  for (const file of historyFiles) {
    const name = file.slice(HISTORY.length + 1);
    // A release run entry outside a month folder has its own message already.
    if (!KNOWN_NAMES.some((re) => re.test(name)) && !errors.some((error) => error.startsWith(`${file}: ${STRAY_RUN}`))) {
      problems.push(`${file}: a file name that the history folder does not use`);
    }
  }
  for (const file of [...historyFiles, ...decisionFiles]) {
    let text;
    try {
      text = decodeText(fs.readFileSync(path.join(root, file))).replace(/\r\n/g, "\n");
    } catch (error) {
      problems.push(`${file}: ${error.message}`);
      continue;
    }
    const name = file.slice(HISTORY.length + 1);
    const copied = file.startsWith(`${RAW}/`) && !file.endsWith("/README.md");
    const run = isRunEntry(file);
    if (!copied && !run) {
      problems.push(...deadLinks(root, file, text));
    }
    // An entry that the build refused has its own message already.
    const refusedEntry = errors.some((error) => error.includes(file));
    if (file.startsWith(`${HISTORY}/`) && ENTRY_NAME.test(name) && !files.has(file) && !remove.includes(file) && !refusedEntry) {
      problems.push(`${file}: an entry with no merged PR in the raw copies`);
    }
    for (const find of scanFile(text, terms)) {
      problems.push(`${file}:${find.line}: ${find.kind}`);
    }
  }

  if (exportBase !== null) {
    // A raw copy is named by its top block, an entry by the PR in its header.
    const idOf = (text) => {
      try {
        const top = parseTop(text.replace(/\r\n/g, "\n"));
        return itemId(top);
      } catch {
        const pr = entryPull(text);
        return pr === null ? null : `entry|${pr}`;
      }
    };
    const idsOnDisk = new Set(historyFiles.map((file) => idOf(onDisk(file))).filter(Boolean));
    // The base text of each entry whose file changed, by its PR. An entry can move to a path
    // that another entry held, so the compare below goes by the PR, not by the path.
    const baseEntries = new Map();
    for (const file of changedPaths(exportBase)) {
      if (!file.startsWith(`${HISTORY}/`) && file !== `${DECISIONS}/README.md`) {
        problems.push(`${file}: changed, but an export changes only ${HISTORY}/ and ${DECISIONS}/README.md`);
        continue;
      }
      // The base text is needed for a file that is gone and for an entry; a new raw copy has none.
      const isEntry = ENTRY_NAME.test(file.slice(HISTORY.length + 1));
      const gone = onDisk(file) === null;
      // Also for a release copy: its file name comes from a tag, so another release can take it.
      const isRelease = isRawRelease(file);
      const before =
        path.posix.basename(file) === "README.md" || (!gone && !isEntry && !isRelease) ? null : gitShow(exportBase, file);
      const id = before === null ? null : idOf(before);
      if (id?.startsWith("entry|")) {
        baseEntries.set(id, before);
      }
      // An export deletes a file only when its item moved to another path.
      if (before !== null && gone && (id === null || !idsOnDisk.has(id))) {
        problems.push(`${file}: deleted, but an export deletes only the old path of an item that moved`);
      } else if (before !== null && !gone && id !== null && !idsOnDisk.has(id)) {
        // The file is still there, but it now holds another item.
        problems.push(
          id.startsWith("entry|")
            ? `${file}: the entry of PR #${id.slice(6)} is gone, and its file holds another entry`
            : `${file}: the copy of the item in ${exportBase} is gone, and its file holds another item`
        );
      }
    }
    for (const file of historyFiles.filter((name) => ENTRY_NAME.test(name.slice(HISTORY.length + 1)))) {
      let head;
      try {
        head = parseEntry(onDisk(file));
      } catch {
        continue; // already in `errors`
      }
      // The base text of the same PR: from a changed path, or from this path when it did not move.
      const id = idOf(onDisk(file));
      let baseText = baseEntries.get(id) ?? null;
      if (baseText === null) {
        const same = gitShow(exportBase, file);
        baseText = same !== null && idOf(same) === id ? same : null;
      }
      let base = null;
      try {
        base = baseText === null ? null : parseEntry(baseText.replace(/\r\n/g, "\n"));
      } catch {
        base = null;
      }
      if (head.notes !== (base?.notes ?? "")) {
        problems.push(`${file}: the note lines changed by hand`);
      }
      const pr = entryPull(onDisk(file));
      for (const [name] of FIELDS) {
        const before = base?.fields[name];
        const byHand = !isGenerated(head.fields[name], pr, name) || (before !== undefined && !isGenerated(before, pr, name));
        // A field that a person completed must stay as it is: an export may not add, change or remove one.
        if (byHand && head.fields[name] !== before) {
          problems.push(`${file}: the field "${name}" changed by hand`);
        }
      }
    }
  }
  // A problem can repeat text of a file (a link target, a key name): each one is cleaned here,
  // so no caller prints a sensitive value.
  return problems.map((problem) => tidy(problem, terms, root));
}

// ---------------------------------------------------------------------------------------------
// Export

// The path with each symbolic link in it followed. A part that does not exist yet (a file that
// the command will write) stays as it is, after the real path of the folder that exists.
function realPath(file) {
  let at = path.resolve(file);
  const rest = [];
  while (!fs.existsSync(at) && path.dirname(at) !== at) {
    rest.unshift(path.basename(at));
    at = path.dirname(at);
  }
  // The native form also follows a Windows short name. A root that cannot be read (a drive
  // that does not exist) stays as text; the read of the file then fails with its own message.
  try {
    return path.join(fs.realpathSync.native(at), ...rest);
  } catch {
    return path.join(at, ...rest);
  }
}

// True when the path is inside the repo and git does not ignore it. The real paths are
// compared, so a path through a symbolic link (the temp folder on macOS) is seen as it is.
// A file that is a symbolic link itself counts in two places: where it points, and where the
// link is, because a write replaces the link with a file there.
function inRepo(root, file, git) {
  const base = realPath(root);
  const full = path.resolve(file);
  return [realPath(full), path.join(realPath(path.dirname(full)), path.basename(full))].some((place) => {
    const rel = path.relative(base, place);
    // Outside the repo: the path goes up a folder. A name that only starts with two dots
    // (`..local`) is a name inside the repo.
    if (rel === ".." || rel.startsWith(`..${path.sep}`) || path.isAbsolute(rel)) {
      return false;
    }
    try {
      git(["check-ignore", "-q", posix(rel)]);
      return false;
    } catch {
      return true;
    }
  });
}

// What `check` needs to compare the checkout with a ref. The compare is with the commit where
// the branch left the ref, not with the tip of the ref: a file that `main` got after that is no
// change of this branch.
function baseTools(git, ref, find) {
  let start;
  try {
    start = git(["merge-base", ref, "HEAD"]).trim();
  } catch (error) {
    throw new Failure(2, `git failed (merge-base for --export-base): ${errorText(error, find)}`);
  }
  return {
    exportBase: start,
    gitShow: (at, file) => {
      try {
        return git(["show", `${at}:${file}`]);
      } catch (error) {
        // A call that was stopped at the time limit does not say that the file is not there.
        if (error.code === "ETIMEDOUT") {
          throw new Failure(2, `git failed (show ${file}): ${errorText(error, find)}`);
        }
        return null;
      }
    },
    changedPaths: (at) => {
      try {
        // No rename detection: a file that moved must show as its old path and its new path.
        return [
          ...git(["diff", "--name-only", "--no-renames", at]).split(/\r?\n/),
          ...git(["ls-files", "--others", "--exclude-standard"]).split(/\r?\n/)
        ].filter((line) => line !== "");
      } catch (error) {
        throw new Failure(2, `git failed (the changed paths for --export-base): ${errorText(error, find)}`);
      }
    }
  };
}

// Returns the exit code. `log` gets each message.
export function exportHistory({
  root,
  gh,
  git,
  finds: findsPath = null,
  acknowledged: acknowledgedPath = null,
  terms: termsPath = null,
  exportBase = null,
  write = defaultWrite,
  rename = fs.renameSync,
  log: print = console.error
}) {
  // Each message is cleaned before it is printed: a file name, a key name or the error text of
  // a tool can hold a listed word or a secret. This one place keeps them from the log.
  let terms = [];
  const log = (line) => print(tidy(line, terms, root));
  try {
    for (const [name, file] of [["--finds", findsPath], ["--acknowledged", acknowledgedPath], ["--terms", termsPath]]) {
      if (file !== null && inRepo(root, file, git)) {
        throw new Failure(2, `${name} must name a file outside the repo, or one that git ignores`);
      }
    }
    let seen = new Set();
    try {
      terms = termsPath === null ? [] : readTerms(termsPath);
      if (acknowledgedPath !== null) {
        const list = JSON.parse(decodeText(fs.readFileSync(acknowledgedPath)));
        seen = new Set(list.map((find) => `${find.kind}|${find.place}|${find.sha256}`));
      }
    } catch (error) {
      throw new Failure(2, `cannot read the --terms or --acknowledged file: ${error.message}`);
    }

    const data = readGitHub({ gh, git, find: (text) => findSensitive(text, terms) });
    const fresh = [];
    let blocked = false;
    // A secret in text that is not public (a draft release) is reported, but it does not stop the export.
    const clean = (text, place, isPublic = true) => {
      const found = findSensitive(text ?? "", terms);
      for (const find of found) {
        const hash = sha256(find.value);
        const key = `${find.kind}|${place}|${hash}`;
        if (!seen.has(key)) {
          // The run table of a PR is read twice (the PR file and the release run entry).
          seen.add(key);
          fresh.push({ kind: find.kind, group: find.group, place, sha256: hash });
          blocked ||= isPublic && find.group === "secret";
        }
      }
      return leaveOutEncoded(redact(text ?? "", found));
    };
    // The same replacement for text that an earlier export wrote: it lists no find, because
    // that text was checked when it was written. It applies a word that came to the list later.
    const scrub = (text) => leaveOutEncoded(redact(text, findSensitive(text, terms)));
    // A whole copy: only the text values of its top block and the copied text below it. The
    // key names, the numbers and the flags of the top block stay, so the block stays readable.
    // `replace` is `scrub`, or `clean` with a place when the finds of the copy must be listed.
    const scrubCopy = (text, top, replace = scrub) => {
      const scrubValue = (value) => {
        if (typeof value === "string") {
          return replace(value);
        }
        return Array.isArray(value) ? value.map(scrubValue) : value;
      };
      // The end of the top block by lines, as `parseTop` finds it.
      const lines = text.split("\n");
      const body = lines.slice(lines.indexOf("---", 1) + 1).join("\n");
      const values = Object.fromEntries(Object.entries(top).map(([key, value]) => [key, scrubValue(value)]));
      return `${renderTop(values)}${replace(body)}`;
    };
    const refused = [];
    // A failed render (two items with one file name) must not hide a secret that was found
    // before it: the finds are reported first, and exit 4 wins.
    let files = new Map();
    // The failure of a step that must not stop the report of the finds, or null.
    const failureOf = (step) => {
      try {
        step();
        return null;
      } catch (error) {
        if (!(error instanceof Failure)) {
          throw error;
        }
        return error;
      }
    };
    const renderFailure = failureOf(() => {
      files = renderRaw(data, clean, refused);
    });

    // Lists every new find, then stops on a secret. It runs again when a kept copy adds a find.
    let reported = 0;
    const reportFinds = () => {
      if (fresh.length === reported) {
        return;
      }
      const again = reported > 0;
      reported = fresh.length;
      const text = `${JSON.stringify(fresh, null, 2)}\n`;
      try {
        if (findsPath === null) {
          throw new Error("no --finds file was given");
        }
        write(path.resolve(findsPath), text);
        const byGroup = (group) => fresh.filter((find) => find.group === group).length;
        // The second message, after the kept copies, gives the total, not a number to add.
        log(
          `${count(fresh.length, "new sensitive find", "new sensitive finds")}${again ? " in all, with the kept copies" : ""} ` +
            `(${byGroup("secret")} secret, ${byGroup("private")} private): see the --finds file.`
        );
      } catch (error) {
        for (const find of fresh) {
          log(`find: ${find.kind} (${find.group}) at ${find.place}`);
        }
        // A public secret keeps its own exit code, so the workflow still stops and tells the owner.
        if (!blocked) {
          throw new Failure(2, `cannot write the finds file: ${error.message}. No history file was written.`);
        }
        log(`cannot write the finds file: ${error.message}`);
      }
      if (blocked) {
        throw new Failure(4, "A secret is public, on GitHub or in a kept copy in the repo. No history file was written. Tell the owner now.");
      }
    };
    reportFinds();
    if (renderFailure !== null) {
      throw renderFailure;
    }
    const stopOnRefused = () => {
      if (refused.length > 0) {
        refused.forEach((place) => log(`a release tag holds sensitive text: ${place}`));
        throw new Failure(
          2,
          "A release tag holds sensitive text, and a tag cannot be replaced in the copy. No history file was written. " +
            "For a release on GitHub, the owner renames the tag there. For a kept copy of a release that GitHub " +
            "no longer has, remove its file in a ticket of its own. Or take the word from the list."
        );
      }
    };
    // A release on GitHub that was refused stops here, so its copy on disk is not taken below
    // for a release that GitHub no longer has.
    stopOnRefused();

    dropLeftovers(root, rename);
    // Files on disk that this run did not write: a moved item is deleted, a missing one is kept.
    const ids = new Map();
    for (const [file, text] of files) {
      const top = parseTop(text);
      ids.set(itemId(top), file);
    }
    const kept = [];
    const moved = [];
    const candidates = listFiles(path.join(root, HISTORY))
      .map((full) => posix(path.relative(root, full)))
      .filter((file) => isRawCopy(file) || isRunEntry(file));
    // The text of a copy on disk. A copy that cannot be read, or that is no text, stops the
    // export, but what can be read of it is checked first, so that a secret in it gives exit 4.
    const readCopy = (file, listed) => {
      let bytes;
      try {
        bytes = fs.readFileSync(path.join(root, file));
      } catch (error) {
        throw new Failure(2, `cannot read ${file}: ${error.message}`);
      }
      try {
        return decodeText(bytes).replace(/\r\n/g, "\n");
      } catch (error) {
        const text = new TextDecoder(encodingOf(bytes)).decode(bytes).replace(/\0/g, "").replace(/\r\n/g, "\n");
        let top = null;
        try {
          top = parseTop(text);
        } catch {
          // Checked as one text.
        }
        if (top === null) {
          listed(text);
        } else {
          scrubCopy(text, top, listed);
        }
        throw new Failure(2, `${file}: ${error.message}`);
      }
    };
    // A failure in this loop must not hide a secret that a kept copy before it holds: the finds
    // are reported first, and exit 4 wins.
    const eachCandidate = (file) => {
      // A find in a file on disk is listed with the file as its place.
      const listed = (value) => clean(value, `the kept copy ${file}`);
      if (files.has(file)) {
        const diskText = readCopy(file, listed);
        let onDisk = null;
        try {
          onDisk = parseTop(diskText);
        } catch {
          // A file with a broken top block is written again. Its text is in the history of
          // `main`: it is checked as one text before it goes.
          listed(diskText);
        }
        // From copilot-plugin-cc: the old text stays in the history of `main` when the file is written
        // again. A pattern or a listed word can be new, so it is checked, and so is an old path below.
        if (onDisk !== null && diskText !== files.get(file)) {
          scrubCopy(diskText, onDisk, listed);
        }
        // Two release tags can give one file name. The copy on disk can be the last copy of a
        // release that GitHub no longer has, so it is not replaced by another release. GitHub's
        // number of the release tells the two cases apart: the same number is the same release
        // (its tag was renamed), another number is another release. A copy from before the
        // number was kept is compared by its tag. Only release files can clash this way.
        if (isRawRelease(file)) {
          const incoming = parseTop(files.get(file));
          const same = onDisk === null || (onDisk.id != null && incoming.id != null ? onDisk.id === incoming.id : onDisk.tag === incoming.tag);
          // The release on disk can still be on GitHub under a new tag, with its copy in this
          // export at another path. Then this file is its old path, and nothing is lost.
          if (!same && !ids.has(itemId(onDisk))) {
            throw new Failure(
              2,
              `${file} holds the copy of another release with the same file name; no history file was written. ` +
                "Remove that file in a ticket of its own if the old release is not needed, then run the export again."
            );
          }
        }
        return;
      }
      const text = readCopy(file, listed);
      let top;
      try {
        top = parseTop(text);
      } catch (error) {
        // A file with a broken top block is in the history of `main` too: its text is checked
        // as one text before the export stops on it, so that a secret in it gives exit 4.
        listed(text);
        throw new Failure(2, `${file}: ${error.message}`);
      }
      if (ids.has(itemId(top))) {
        scrubCopy(text, top, listed);
        moved.push(file);
        return;
      }
      // A kept release whose tag holds a word that is on the list now: as for a live release.
      if (top.kind === "release" && typeof top.tag !== "string") {
        throw new Failure(2, `${file}: the top block of a release has no \`tag\``);
      }
      // A find in a kept copy is new since the copy was written (a new pattern, a new word). It
      // is in the history of `main`, so it is listed, and a secret stops the export, as for
      // text from GitHub.
      if (top.kind === "release" && scrub(top.tag) !== top.tag) {
        // The file is named by its path, as each kept copy is: the path is public in the repo.
        refused.push(`the kept copy ${file} of a release that GitHub no longer has`);
        // The copy is still checked, so that a secret in it is not hidden by the refused tag.
        scrubCopy(text, top, listed);
        return;
      }
      files.set(file, setGone(scrubCopy(text, top, listed), true));
      kept.push(file);
    };
    // Every file is read, also after a failure, so that the order of the files hides no find.
    // Each failure is named in the log as it happens, so one run names every file to repair.
    let loopFailure = null;
    for (const file of candidates) {
      const failure = failureOf(() => eachCandidate(file));
      if (failure !== null) {
        log(failure.message);
        loopFailure ??= failure;
      }
    }
    reportFinds();
    if (loopFailure !== null) {
      throw new Failure(loopFailure.code, "The export stopped on the files that are named above. No history file was written.");
    }
    stopOnRefused();
    // The old path of a moved item goes only after every new file has its name.
    writeAll(root, files, write, rename, moved);
    build(root, { write, rename });

    if (exportBase !== null) {
      const base = baseTools(git, exportBase, (text) => findSensitive(text, terms));
      const problems = [];
      for (const file of kept) {
        const before = base.gitShow(base.exportBase, file);
        // A private word that was added to the list since the base is replaced in both texts.
        let cleaned = null;
        try {
          const text = before.replace(/\r\n/g, "\n");
          cleaned = setGone(scrubCopy(text, parseTop(text)), false);
        } catch {
          cleaned = null; // no base file, or one with a broken top block
        }
        if (cleaned === null || cleaned !== setGone(files.get(file), false)) {
          problems.push(`${file}: GitHub no longer has this item, and the file differs from ${exportBase}`);
        }
      }
      problems.push(...check(root, { terms, ...base }));
      if (problems.length > 0) {
        problems.forEach((problem) => log(problem));
        throw new Failure(5, "The branch holds a change that the export did not generate.");
      }
    }
    return 0;
  } catch (error) {
    if (!(error instanceof Failure)) {
      throw error;
    }
    log(error.message);
    return error.code;
  }
}

// ---------------------------------------------------------------------------------------------
// Command line

// The limit stops only the direct child, and `git` can be a launcher. So `git` also ends a fetch
// over HTTP itself when almost no data comes for a minute.
export function run(command, timeout = 10 * 60 * 1000) {
  const env = { GIT_HTTP_LOW_SPEED_LIMIT: "1000", GIT_HTTP_LOW_SPEED_TIME: "60", ...process.env };
  return (args) =>
    execFileSync(command, args, { encoding: "utf8", maxBuffer: 256 * 1024 * 1024, stdio: ["ignore", "pipe", "pipe"], timeout, killSignal: "SIGKILL", env });
}

// The forms that GitHub documents under "Skipping workflow runs".
const SKIPS_CI = /\[(?:skip (?:ci|actions)|(?:ci|actions) skip|no ci)\]|^skip-checks:[ \t]*true\s*$/i;

function main(argv) {
  const [command, ...rest] = argv;
  const options = {};
  const names = [];
  for (let index = 0; index < rest.length; index += 1) {
    const match = /^--(finds|acknowledged|terms|export-base)$/.exec(rest[index]);
    if (match) {
      index += 1;
      if (rest[index] === undefined) {
        return usage();
      }
      options[match[1]] = rest[index];
    } else if (rest[index] === "--merge-message" && command === "scan") {
      options["merge-message"] = true;
    } else if (rest[index].startsWith("--")) {
      return usage();
    } else {
      names.push(rest[index]);
    }
  }
  const root = process.cwd();
  const git = run("git");
  const termsOf = () => {
    if (options.terms === undefined) {
      return [];
    }
    if (inRepo(root, options.terms, git)) {
      throw new Failure(2, "--terms must name a file outside the repo, or one that git ignores");
    }
    try {
      return readTerms(options.terms);
    } catch (error) {
      throw new Failure(2, `cannot read the --terms file: ${error.message}`);
    }
  };
  try {
    if (command === "export" && names.length === 0) {
      return exportHistory({
        root,
        gh: run("gh"),
        git,
        finds: options.finds ?? null,
        acknowledged: options.acknowledged ?? null,
        terms: options.terms ?? null,
        exportBase: options["export-base"] ?? null
      });
    }
    if (command === "build" && rest.length === 0) {
      build(root);
      return 0;
    }
    if (command === "check" && names.length === 0 && Object.keys(options).every((key) => key === "terms")) {
      const problems = check(root, { terms: termsOf() });
      problems.forEach((problem) => console.error(problem));
      return problems.length > 0 ? 1 : 0;
    }
    if (command === "scan" && names.length > 0 && Object.keys(options).every((key) => key === "terms" || key === "merge-message")) {
      const terms = termsOf();
      let found = 0;
      let failed = false;
      for (const name of names) {
        let text;
        try {
          text = decodeText(fs.readFileSync(name));
        } catch (error) {
          console.error(`cannot read ${name}: ${error.message}`);
          failed = true;
          continue;
        }
        for (const find of scanFile(text, terms)) {
          console.log(`${name}:${find.line}: ${find.kind}`);
          found += 1;
        }
        for (const [index, line] of options["merge-message"] ? text.split("\n").entries() : []) {
          if (SKIPS_CI.test(line)) {
            console.log(`${name}:${index + 1}: words that skip CI`);
            found += 1;
          }
        }
      }
      if (failed) {
        return 2;
      }
      return found > 0 ? 1 : 0;
    }
    return usage();
  } catch (error) {
    if (!(error instanceof Failure)) {
      throw error;
    }
    console.error(error.message);
    return error.code;
  }
}

function usage() {
  console.error(
    "usage: node scripts/history.mjs export [--finds <path>] [--acknowledged <path>] [--terms <path>] [--export-base <ref>]\n" +
      "       node scripts/history.mjs build\n" +
      "       node scripts/history.mjs check [--terms <path>]\n" +
      "       node scripts/history.mjs scan [--merge-message] [--terms <path>] <file>..."
  );
  return 2;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = main(process.argv.slice(2));
}
