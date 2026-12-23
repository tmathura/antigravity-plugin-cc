// Changed from upstream codex-plugin-cc (Apache-2.0), through copilot-plugin-cc: a long option is split at
// the first "=" only, so its value keeps any later "="; the raw text keeps Windows paths, apostrophes and
// empty values in quotes; each part of the raw text keeps its place, so text can be cut out of it as typed.
export function parseArgs(argv, config = {}) {
  const valueOptions = new Set(config.valueOptions ?? []);
  const booleanOptions = new Set(config.booleanOptions ?? []);
  const aliasMap = config.aliasMap ?? {};
  const options = {};
  const positionals = [];
  let passthrough = false;
  const addPositional = (token, index) => {
    positionals.push(token);
    config.onPositional?.(index);
  };

  for (let index = 0; index < argv.length; index += 1) {
    const token = argv[index];

    if (passthrough || config.isText?.(index)) {
      addPositional(token, index);
      continue;
    }

    if (token === "--") {
      passthrough = true;
      continue;
    }

    if (!token.startsWith("-") || token === "-") {
      addPositional(token, index);
      continue;
    }

    if (token.startsWith("--")) {
      const separator = token.indexOf("=");
      const rawKey = separator === -1 ? token.slice(2) : token.slice(2, separator);
      const inlineValue = separator === -1 ? undefined : token.slice(separator + 1);
      const key = aliasMap[rawKey] ?? rawKey;

      if (booleanOptions.has(key)) {
        options[key] = inlineValue === undefined ? true : inlineValue !== "false";
        continue;
      }

      if (valueOptions.has(key)) {
        const nextValue = inlineValue ?? argv[index + 1];
        if (nextValue === undefined) {
          throw new Error(`Missing value for --${rawKey}`);
        }
        options[key] = nextValue;
        if (inlineValue === undefined) {
          index += 1;
        }
        continue;
      }

      addPositional(token, index);
      continue;
    }

    const shortKey = token.slice(1);
    const key = aliasMap[shortKey] ?? shortKey;

    if (booleanOptions.has(key)) {
      options[key] = true;
      continue;
    }

    if (valueOptions.has(key)) {
      const nextValue = argv[index + 1];
      if (nextValue === undefined) {
        throw new Error(`Missing value for -${shortKey}`);
      }
      options[key] = nextValue;
      index += 1;
      continue;
    }

    addPositional(token, index);
  }

  return { options, positionals };
}

export function splitRawArgumentString(raw) {
  return splitRawArguments(raw).map((token) => token.value);
}

// Each token with its place in the raw text.
export function splitRawArguments(raw) {
  const tokens = [];
  let current = null;
  let quote = null;
  let start = 0;

  for (let index = 0; index < raw.length; index += 1) {
    const character = raw[index];
    const next = raw[index + 1];
    if (current === null) {
      start = index;
    }

    // Any other backslash can be part of a Windows path, also the one before the quote that ends it.
    const endsQuote = next === quote && !raw.includes(quote, index + 2);
    if (character === "\\" && (next === "'" || next === "\"") && !endsQuote) {
      current = (current ?? "") + next;
      index += 1;
      continue;
    }

    if (quote) {
      if (character === quote) {
        quote = null;
      } else {
        current += character;
      }
      continue;
    }

    // An apostrophe in ordinary text must not hide the options after it.
    if (
      (character === "'" || character === "\"") &&
      (current === null || current.endsWith("=")) &&
      raw.includes(character, index + 1)
    ) {
      quote = character;
      current ??= "";
      continue;
    }

    if (/\s/.test(character)) {
      if (current !== null) {
        tokens.push({ value: current, start, end: index });
        current = null;
      }
      continue;
    }

    current = (current ?? "") + character;
  }

  if (current !== null) {
    tokens.push({ value: current, start, end: raw.length });
  }

  return tokens;
}

// The tokens at these indexes as the user typed them, with their own quotes and line breaks.
export function cutRawText(raw, tokens, indexes) {
  return indexes
    .map((index, position) => {
      const gap = index > 0 && indexes[position - 1] === index - 1 ? raw.slice(tokens[index - 1].end, tokens[index].start) : " ";
      return gap + raw.slice(tokens[index].start, tokens[index].end);
    })
    .join("")
    .trim();
}
