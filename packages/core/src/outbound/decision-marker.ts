import { tolvaMarkerPrefix } from './markers.ts';

/** What a decision issue was asked on and, once tolva acted, what it resolved to. */
export interface DecisionMark {
  /** The version the question is bound to, when the topic has one. */
  version?: string;
  /** When the question was asked on this version; earlier answers do not count. */
  since: string;
  /** When the issue was first opened, for the one-new-issue-per-day rule. */
  asked: string;
  /** The verb tolva applied; set once and never changed. */
  resolved?: string;
  /** The decision's topic, so a reader of the issue alone knows when its default applies. */
  topic?: string;
}

/** The hidden marker that records a decision issue's state in its body. */
export function decisionMarker(mark: DecisionMark): string {
  const pairs = keys.flatMap((key) => (mark[key] === undefined ? [] : [`${key}=${mark[key]}`]));
  if (!pairs.every((pair) => isSafe(pair))) throw new Error(`Invalid decision mark: ${pairs}`);
  return `${decisionPrefix}${pairs.join(' ')} -->`;
}

/** The decision mark in the text, if it has a complete one. */
export function readDecisionMark(text: string): DecisionMark | undefined {
  const start = text.indexOf(decisionPrefix);
  if (start < 0) return undefined;
  const fields = new Map(
    (text.slice(start + decisionPrefix.length).split(' -->')[0] ?? '')
      .split(' ')
      .map((pair) => pair.split('=') as [string, string | undefined]),
  );
  const [since, asked] = [fields.get('since'), fields.get('asked')];
  if (!since || !asked) return undefined;
  const version = fields.get('version');
  const [resolved, topic] = [fields.get('resolved'), fields.get('topic')];
  return {
    ...(version && { version }),
    since,
    asked,
    ...(resolved && { resolved }),
    ...(topic && { topic }),
  };
}

/** The text with its decision marker replaced by one for `mark`, or the marker appended. */
export function withDecisionMark(text: string, mark: DecisionMark): string {
  const start = text.indexOf(decisionPrefix);
  const end = text.indexOf(' -->', start);
  if (start < 0 || end < 0) return `${text}\n\n${decisionMarker(mark)}`;
  return `${text.slice(0, start)}${decisionMarker(mark)}${text.slice(end + ' -->'.length)}`;
}

const keys = ['version', 'since', 'asked', 'topic', 'resolved'] as const;

const decisionPrefix = `${tolvaMarkerPrefix}decision `;

const safeChars = new Set(
  'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789._:/@+=-'.split(''),
);

function isSafe(pair: string): boolean {
  return pair.split('=').length === 2 && [...pair].every((char) => safeChars.has(char));
}
