/**
 * Why a regular expression may not be used on command output, or `undefined` when it may: it has to
 * compile and must not backtrack catastrophically, so backreferences, lookarounds, and repeating a
 * group that itself repeats or alternates (`(a+)+`, `(a|b)*`) are refused.
 */
export function unsafePatternReason(pattern: string): string | undefined {
  if (!compiles(pattern)) return 'is not a valid regular expression';
  if (/\\[1-9]|\\k</.test(pattern)) return 'uses a backreference';
  if (/\(\?<?[=!]/.test(pattern)) return 'uses a lookaround';
  if (repeatsComplexGroup(pattern))
    return 'repeats a group that itself repeats or alternates, which can backtrack catastrophically';
  return undefined;
}

interface Scan {
  /** For each open group, whether it holds a quantifier or an alternation. */
  open: boolean[];
  /** Whether the token before closed a group that was complex. */
  closed: boolean;
  unsafe: boolean;
}

function repeatsComplexGroup(pattern: string): boolean {
  const start: Scan = { open: [], closed: false, unsafe: false };
  return tokens(pattern).reduce(step, start).unsafe;
}

/** The pattern split into escapes, classes, group openers, quantifiers, and single characters. */
export function tokens(pattern: string): string[] {
  const parts: string[] = [];
  let index = 0;
  while (index < pattern.length) {
    const length = tokenLength(pattern, index);
    parts.push(pattern.slice(index, index + length));
    index += length;
  }
  return parts;
}

function tokenLength(pattern: string, at: number): number {
  const char = pattern[at];
  if (char === '\\') return Math.min(2, pattern.length - at);
  if (char === '[') return classLength(pattern, at);
  if (char === '(') return groupOpenLength(pattern, at);
  if (char === '{') return braceLength(pattern, at);
  return 1;
}

function classLength(pattern: string, at: number): number {
  let index = at + 1;
  while (index < pattern.length && pattern[index] !== ']') index += pattern[index] === '\\' ? 2 : 1;
  return Math.min(index + 1, pattern.length) - at;
}

function groupOpenLength(pattern: string, at: number): number {
  if (pattern[at + 1] !== '?') return 1;
  const next = pattern[at + 2];
  if (next === ':' || next === '=' || next === '!') return 3;
  if (next !== '<') return 2;
  if (pattern[at + 3] === '=' || pattern[at + 3] === '!') return 4;
  const close = pattern.indexOf('>', at + 3);
  return close < 0 ? 3 : close + 1 - at;
}

function braceLength(pattern: string, at: number): number {
  const close = pattern.indexOf('}', at);
  const inside = close < 0 ? '' : pattern.slice(at + 1, close);
  const [min = '', max, ...rest] = inside.split(',');
  const digits = (text: string) => [...text].every((c) => c >= '0' && c <= '9');
  const quantifier =
    min !== '' && digits(min) && rest.length === 0 && (max === undefined || digits(max));
  return quantifier ? close + 1 - at : 1;
}

function step(scan: Scan, part: string): Scan {
  if (part.startsWith('(')) return { ...scan, open: [...scan.open, false], closed: false };
  if (part === ')') return close(scan);
  if (part === '|') return { ...markTop(scan), closed: false };
  if (isQuantifier(part)) return quantify(scan, part);
  return { ...scan, closed: false };
}

function close(scan: Scan): Scan {
  const complex = scan.open.at(-1) ?? false;
  const rest = { ...scan, open: scan.open.slice(0, -1) };
  return { ...(complex ? markTop(rest) : rest), closed: complex };
}

function quantify(scan: Scan, part: string): Scan {
  const unsafe = scan.unsafe || (scan.closed && part !== '?');
  return { ...markTop(scan), closed: false, unsafe };
}

function markTop(scan: Scan): Scan {
  if (scan.open.length === 0) return scan;
  return { ...scan, open: [...scan.open.slice(0, -1), true] };
}

function isQuantifier(part: string): boolean {
  return part === '*' || part === '+' || part === '?' || part.startsWith('{');
}

function compiles(pattern: string): boolean {
  try {
    new RegExp(pattern, 'gm');
    return true;
  } catch {
    return false;
  }
}
