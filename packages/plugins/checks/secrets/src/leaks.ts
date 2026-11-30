import { outputIfRan, signalOf, type Rule } from '@tolva/plugin';
import { committedSecrets } from './committed.ts';
import { gitleaks, type Leak } from './gitleaks.ts';

/**
 * Secrets gitleaks finds that the built-in patterns do not: a line the built-in patterns already
 * reported stays one `secrets/committed` signal. Without gitleaks it reports nothing.
 */
export const gitleaksSecret: Rule = {
  id: 'secrets/gitleaks',
  summary: 'Credentials gitleaks finds beyond the built-in token formats, such as webhook URLs',
  aspect: 'security',
  severity: 'high',
  uses: [gitleaks.id, committedSecrets.id],
  detect: (input) => {
    const reported = new Set((outputIfRan(input, committedSecrets) ?? []).map(lineOf));
    return (outputIfRan(input, gitleaks) ?? [])
      .filter((leak) => !reported.has(lineOf(leak)))
      .map(leakSignal);
  },
};

function leakSignal(leak: Leak) {
  return signalOf(gitleaksSecret, 'secrets', {
    target: { kind: 'file', id: leak.path },
    location: { path: leak.path, startLine: leak.line },
    message: `Possible ${leak.rule} (${leak.preview}); rotate it, then remove it from the repository`,
    value: { kind: leak.rule },
    key: [leak.path, leak.rule, leak.preview],
    fixable: 'none',
  });
}

function lineOf(hit: { path: string; line: number }): string {
  return `${hit.path}:${hit.line}`;
}
