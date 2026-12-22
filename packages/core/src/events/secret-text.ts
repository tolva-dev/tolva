import { redactOutput } from './redact.ts';

const masked = '***';

/** Credentials by their published shape: forge, cloud, chat, and model API tokens, and JWTs. */
const tokenShapes = [
  /\b(?:gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,})/g,
  /\bgl[a-z]{2,6}-[A-Za-z0-9_-]{20,}/g,
  /\bxox[abprs]-[A-Za-z0-9-]{10,}/g,
  /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/g,
  /\bsk-[A-Za-z0-9_-]{20,}/g,
  /\bnpm_[A-Za-z0-9]{36}\b/g,
  /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/g,
];

/** A credential by where it sits: a header, a URL's user info, or a secret-named variable. */
const placed: [RegExp, string][] = [
  [/(authorization["']?\s*[:=]\s*)(?:(?:basic|bearer|token)\s+)?[^\s"',]+/gi, `$1${masked}`],
  [/\b(bearer|basic)\s+[A-Za-z0-9._~+/=-]{8,}/gi, `$1 ${masked}`],
  [/(\b[a-z][a-z0-9+.-]{0,20}:\/\/)[^\s:/@]{1,200}:[^\s/@]{1,200}@/gi, `$1${masked}@`],
  [
    /(\b[A-Z0-9_]{0,40}(?:TOKEN|SECRET|PASSWORD|PASSWD|API_?KEY|PRIVATE_KEY|ACCESS_KEY|CREDENTIALS?)[A-Z0-9_]{0,40}["']?\s*[:=]\s*["']?)(?!\*\*\*)[^\s"']{4,}/gi,
    `$1${masked}`,
  ],
];

const keyStart = /-----BEGIN [A-Z ]{0,40}PRIVATE KEY-----/;
const keyEnd = /-----END [A-Z ]{0,40}PRIVATE KEY-----/;

/**
 * Text from outside tolva, such as a CI job's log, with credentials masked: the values of the
 * environment's secret-like variables, tokens by their shape, and credentials by where they sit.
 * Line breaks are kept, so line numbers in the text stay valid.
 */
export function redactSecrets(text: string, env: Record<string, string | undefined>): string {
  const keyless = maskKeys(redactOutput(text, env));
  const shaped = tokenShapes.reduce((out, shape) => out.replace(shape, masked), keyless);
  return placed.reduce((out, [pattern, replacement]) => out.replace(pattern, replacement), shaped);
}

/** Every line from a private key's BEGIN line to its END line, in one pass over the lines. */
function maskKeys(text: string): string {
  const lines = text.split('\n');
  const inside = lines.reduce<boolean[]>((flags, line, index) => {
    const before = index > 0 && flags[index - 1] === true && !keyEnd.test(lines[index - 1] ?? '');
    flags.push(before || keyStart.test(line));
    return flags;
  }, []);
  return lines.map((line, index) => (inside[index] ? masked : line)).join('\n');
}
