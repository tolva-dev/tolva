/** One TOML table: its header (`[name]` or `[[name]]`) and its assignments, values left as written. */
export interface TomlTable {
  header: string;
  values: ReadonlyMap<string, string>;
}

/**
 * The tables of a TOML file in order, keys before the first header under the header `''`. Values
 * stay raw (`"GHSA-1"`, `2026-01-01`, `["a", "b"]`); a multi-line array is joined onto one line.
 * Enough to list the ignores of a configuration file, not a full TOML parser.
 */
export function tomlTables(text: string): TomlTable[] {
  return statements(text).reduce<{ header: string; values: Map<string, string> }[]>(
    (tables, statement) => {
      const header = headerOf(statement);
      if (header !== undefined) return [...tables, { header, values: new Map() }];
      const [key = '', ...rest] = splitOutside(statement, '=');
      const current = tables.at(-1) ?? { header: '', values: new Map() };
      current.values.set(unquoted(key.trim()), rest.join('=').trim());
      return tables.length === 0 ? [current] : tables;
    },
    [],
  );
}

/** The items of a raw TOML array value, or the value itself, each without quotes. */
export function tomlItems(raw: string): string[] {
  const inner = raw.startsWith('[') ? raw.slice(1, raw.lastIndexOf(']')) : raw;
  return splitOutside(inner, ',')
    .map((item) => unquoted(item.trim()))
    .filter((item) => item !== '');
}

function headerOf(statement: string): string | undefined {
  if (!statement.startsWith('[') || !statement.endsWith(']')) return undefined;
  return statement.replaceAll('[', '').replaceAll(']', '').trim();
}

function unquoted(value: string): string {
  const quote = value[0];
  return (quote === '"' || quote === "'") && value.endsWith(quote) ? value.slice(1, -1) : value;
}

function statements(text: string): string[] {
  return text
    .split('\n')
    .map((line) => (splitOutside(line, '#')[0] ?? '').trim())
    .filter((line) => line !== '')
    .reduce<string[]>((joined, line) => {
      const last = joined.at(-1);
      if (last !== undefined && open(last)) return [...joined.slice(0, -1), `${last} ${line}`];
      return [...joined, line];
    }, []);
}

/** Whether an assignment's array value continues on the next line. */
function open(statement: string): boolean {
  if (headerOf(statement) !== undefined) return false;
  const value = splitOutside(statement, '=').slice(1).join('=');
  const brackets = splitOutside(value, '[').length - splitOutside(value, ']').length;
  return brackets > 0;
}

/** The text split at `separator` wherever it is outside a quoted string. */
function splitOutside(text: string, separator: string): string[] {
  return [...text].reduce<{ quote: string; parts: string[] }>(
    (state, char) => {
      if (!state.quote && char === separator) return { ...state, parts: [...state.parts, ''] };
      const parts = [...state.parts.slice(0, -1), (state.parts.at(-1) ?? '') + char];
      return { quote: nextQuote(state.quote, char), parts };
    },
    { quote: '', parts: [''] },
  ).parts;
}

function nextQuote(quote: string, char: string): string {
  if (quote) return char === quote ? '' : quote;
  return char === '"' || char === "'" ? char : '';
}
