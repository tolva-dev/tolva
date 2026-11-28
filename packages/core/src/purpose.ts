import { aspects, type Aspect } from './aspect.ts';
import type { Weight } from './indicator.ts';

export interface Purpose {
  summary: string;
  sections: Record<string, string>;
  weights: Partial<Record<Aspect, Weight>>;
  issues: string[];
}

const weights: readonly Weight[] = ['critical', 'high', 'normal', 'low'];
const requiredSections = ['Users and use', 'Qualities', 'Non-goals'];
const aliases: Record<string, Aspect> = {
  functional: 'functional-suitability',
  performance: 'performance-efficiency',
};

export function parsePurpose(text: string): Purpose {
  const [intro = '', ...chunks] = text.split(/^## /m);
  const sections = Object.fromEntries(chunks.map(toSection));
  const qualities = (sections.Qualities ?? '').split('\n').filter((line) => line.startsWith('- '));
  const parsed = qualities.map(parseQuality);
  const missing = requiredSections.filter((name) => !(name in sections));
  return {
    summary: intro.replace(/^# .*$/m, '').trim(),
    sections,
    weights: Object.fromEntries(parsed.flatMap((quality) => (quality.ok ? [quality.entry] : []))),
    issues: [
      ...missing.map((name) => `missing section "${name}"`),
      ...parsed.flatMap((q) => q.issues),
    ],
  };
}

function toSection(chunk: string): [string, string] {
  const [heading = '', ...body] = chunk.split('\n');
  return [heading.trim(), body.join('\n').trim()];
}

function parseQuality(line: string) {
  const [definition = ''] = line.slice(2).split('#');
  const [name = '', weight = ''] = definition.split(':').map((part) => part.trim());
  const aspect = aliases[name] ?? (aspects as readonly string[]).find((id) => id === name);
  if (!aspect) return { ok: false as const, issues: [`unknown quality "${name}"`] };
  if (!weights.includes(weight as Weight)) {
    return { ok: false as const, issues: [`unknown weight "${weight}" for ${name}`] };
  }
  return { ok: true as const, entry: [aspect, weight as Weight] as const, issues: [] };
}
