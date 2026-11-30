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

const token =
  /\\.|\[(?:\\.|[^\]\\])*\]|\((?:\?(?:<[^>=!]*>|[:=!]|<[=!]))?|\)|\||\{\d+(?:,\d*)?\}|[*+?]|[^]/g;

function repeatsComplexGroup(pattern: string): boolean {
  const start: Scan = { open: [], closed: false, unsafe: false };
  return (pattern.match(token) ?? []).reduce(step, start).unsafe;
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
