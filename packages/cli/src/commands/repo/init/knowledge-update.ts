import { messageOf } from '../../../runtime/cli/errors.ts';
import {
  knowledgeFile,
  knowledgeSections,
  markerPattern,
  type KnowledgeDraft,
  type KnowledgeFacts,
  type KnowledgeSection,
} from './knowledge.ts';

/** What refreshing `.tolva/knowledge.md` does: the outcome, and the content when it changes. */
export type KnowledgeRefresh =
  | { kind: 'created'; content: string }
  | { kind: 'refreshed'; content: string; sections: string[] }
  | { kind: 'unchanged' }
  | { kind: 'unreadable'; reason: string };

/** The file `repo:init --update` proposes: created when missing, else its marked parts refreshed. */
export function updatedKnowledge(
  current: string | undefined,
  facts: KnowledgeFacts,
  draft?: KnowledgeDraft,
): KnowledgeRefresh {
  if (current === undefined)
    return { kind: 'created', content: knowledgeFile(facts, draft).content };
  return refreshKnowledge(current, knowledgeSections(facts, draft));
}

/**
 * Pure: rewrites only the lines between tolva's markers of the fresh sections. Text outside the
 * markers is the owner's and stays byte for byte; a section whose markers the owner removed is not
 * added back, and one not in `fresh` (no draft this run) keeps what it has.
 */
export function refreshKnowledge(
  current: string,
  fresh: readonly KnowledgeSection[],
): KnowledgeRefresh {
  try {
    const lines = current.split('\n');
    const spans = markedSpans(lines).filter((span) =>
      fresh.some((each) => each.name === span.name),
    );
    const next = spans.reduceRight((all, span) => replaced(all, span, fresh), lines).join('\n');
    if (next === current) return { kind: 'unchanged' };
    return { kind: 'refreshed', content: next, sections: changed(lines, spans, fresh) };
  } catch (error) {
    return { kind: 'unreadable', reason: messageOf(error) };
  }
}

interface Span {
  name: string;
  /** The begin marker's line and the end marker's line. */
  begin: number;
  end: number;
}

function markedSpans(lines: readonly string[]): Span[] {
  const markers = lines.flatMap((line, index) => {
    const match = markerPattern.exec(line.trim());
    return match ? [{ edge: match[1], name: match[2] ?? '', index }] : [];
  });
  const spans = markers.flatMap((marker, index) =>
    index % 2 === 0 ? [spanOf(marker, markers[index + 1])] : [],
  );
  const names = spans.map((span) => span.name);
  const repeated = names.find((name, index) => names.indexOf(name) !== index);
  if (repeated) throw new Error(`the ${repeated} section is marked more than once`);
  return spans;
}

type Marker = { edge: string | undefined; name: string; index: number };

function spanOf(begin: Marker, end: Marker | undefined): Span {
  if (begin.edge !== 'begin' || end?.edge !== 'end' || end.name !== begin.name)
    throw new Error(`the ${begin.name} section's markers do not pair up`);
  return { name: begin.name, begin: begin.index, end: end.index };
}

function replaced(lines: string[], span: Span, fresh: readonly KnowledgeSection[]): string[] {
  const body = fresh.find((section) => section.name === span.name)?.lines ?? [];
  return [...lines.slice(0, span.begin + 1), ...body, ...lines.slice(span.end)];
}

function changed(lines: readonly string[], spans: Span[], fresh: readonly KnowledgeSection[]) {
  return spans
    .filter((span) => {
      const body = fresh.find((section) => section.name === span.name)?.lines ?? [];
      return lines.slice(span.begin + 1, span.end).join('\n') !== body.join('\n');
    })
    .map((span) => span.name);
}
