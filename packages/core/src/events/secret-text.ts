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
  [/(\b[a-z][a-z0-9+.-]*:\/\/)[^\s:/@]+:[^\s/@]+@/gi, `$1${masked}@`],
  [
    /(\b[A-Z0-9_]*(?:TOKEN|SECRET|PASSWORD|PASSWD|API_?KEY|PRIVATE_KEY|ACCESS_KEY|CREDENTIALS?)[A-Z0-9_]*["']?\s*[:=]\s*["']?)(?!\*\*\*)[^\s"']{4,}/gi,
    `$1${masked}`,
  ],
];

const privateKey = /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----/g;

/**
 * Text from outside tolva, such as a CI job's log, with credentials masked: the values of the
 * environment's secret-like variables, tokens by their shape, and credentials by where they sit.
 * Line breaks are kept, so line numbers in the text stay valid.
 */
export function redactSecrets(text: string, env: Record<string, string | undefined>): string {
  const keyless = redactOutput(text, env).replace(privateKey, (block) =>
    block.replace(/[^\n]+/g, masked),
  );
  const shaped = tokenShapes.reduce((out, shape) => out.replace(shape, masked), keyless);
  return placed.reduce((out, [pattern, replacement]) => out.replace(pattern, replacement), shaped);
}
