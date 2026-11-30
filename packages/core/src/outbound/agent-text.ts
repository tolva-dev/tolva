import { summaryLimit } from '@tolva/plugin';
import { withoutMarkers } from './marker-strip.ts';
import { withoutComments } from './outbound.ts';

/** The field limits of model-written text; the writer's body limit still applies around them. */
export const agentTextLimits = {
  summary: summaryLimit,
  title: 200,
  line: 500,
  paragraph: 4_000,
  code: 4_000,
} as const;

export type AgentTextField = keyof typeof agentTextLimits;

const singleLine: readonly AgentTextField[] = ['title', 'line'];
const ellipsis = '…';

/**
 * Model text shaped for its field: HTML comments removed so no marker can be forged, a title or a
 * line kept on one line with table pipes escaped, and the field's limit. Mentions are left to the
 * writer, which renders the whole body once.
 */
export function agentText(text: string, field: AgentTextField): string {
  const clean = withoutComments(text);
  const shaped = singleLine.includes(field) ? oneLine(clean) : clean.trim();
  return clipped(shaped, agentTextLimits[field]);
}

/**
 * A suggested replacement, or null when it is too long: a cut suggestion would be wrong code. Only
 * tolva's markers are removed; other HTML comments are part of the code.
 */
export function agentCode(text: string): string | null {
  const clean = withoutMarkers(text);
  return clean.length > agentTextLimits.code ? null : clean;
}

function oneLine(text: string): string {
  return text.replace(/\s+/g, ' ').trim().replace(/\\*\|/g, '\\|');
}

function clipped(text: string, limit: number): string {
  if (text.length <= limit) return text;
  return `${text.slice(0, Math.max(limit - ellipsis.length, 0))}${ellipsis}`;
}
