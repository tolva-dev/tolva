export interface SecretPattern {
  kind: string;
  pattern: RegExp;
}

/** Well-known credential formats: fixed prefixes and lengths, so they rarely match anything else. */
export const secretPatterns: SecretPattern[] = [
  { kind: 'AWS access key', pattern: /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/ },
  { kind: 'GitHub token', pattern: /\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{36}\b/ },
  { kind: 'GitHub fine-grained token', pattern: /\bgithub_pat_[A-Za-z0-9_]{82}\b/ },
  { kind: 'GitLab token', pattern: /\bglpat-[A-Za-z0-9_-]{20}\b/ },
  {
    kind: 'Slack token',
    pattern: /\bxox[abprs]-\d{6,15}-\d{6,15}(?:-\d{6,15})?-[A-Za-z0-9]{20,40}\b/,
  },
  { kind: 'Stripe live key', pattern: /\b(?:sk|rk)_live_[A-Za-z0-9]{24,99}\b/ },
  { kind: 'Google API key', pattern: /\bAIza[0-9A-Za-z_-]{35}\b/ },
  { kind: 'npm token', pattern: /\bnpm_[A-Za-z0-9]{36}\b/ },
  { kind: 'Anthropic API key', pattern: /\bsk-ant-[A-Za-z0-9_-]{32,128}/ },
  { kind: 'OpenAI API key', pattern: /\bsk-(?:proj|svcacct|admin)-[A-Za-z0-9_-]{32,256}/ },
  {
    kind: 'private key',
    pattern: /-----BEGIN (?:RSA |EC |DSA |OPENSSH |PGP |ENCRYPTED )?PRIVATE KEY(?: BLOCK)?-----/,
  },
];

/** Documentation placeholders that look like credentials. */
export function isPlaceholder(text: string): boolean {
  const lower = text.toLowerCase();
  return ['example', 'xxxxxxxx', '00000000', 'test', 'fake', 'dummy', 'sample', 'your'].some(
    (marker) => lower.includes(marker),
  );
}
