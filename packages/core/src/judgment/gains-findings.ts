import { fingerprint } from '../signals/fingerprint.ts';
import { isEntryPoint, type GainItem, type GainsOutcome } from './gains.ts';
import type { Finding } from './verdicts.ts';

export const untestedCapabilityKind = 'tradeoff/untested-capability';

const shown = 3;

/** Entry points added without any behavior test added: a capability nothing checks, not a gain. */
export function gainsFindings(gains: GainsOutcome | undefined): Finding[] {
  if (gains?.status !== 'measured') return [];
  const entries = gains.added.filter(isEntryPoint);
  const [first] = entries;
  if (!first || gains.added.some((item) => item.kind === 'test')) return [];
  const listed = entries.slice(0, shown).map(placed).join(', ');
  const more = entries.length > shown ? ` and ${entries.length - shown} more` : '';
  return [
    {
      check: 'tradeoff',
      kind: untestedCapabilityKind,
      severity: 'low',
      subject: 'the change',
      message: `Adds ${entries.length} entry point(s) without a behavior test: ${listed}${more}`,
      evidence: { path: first.path, line: first.line },
      fingerprint: fingerprint(untestedCapabilityKind),
    },
  ];
}

function placed({ kind, name, path, line }: GainItem): string {
  return `${kind} \`${name}\` (\`${path}:${line}\`)`;
}
