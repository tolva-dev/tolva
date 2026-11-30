import { subjectText } from '../decisions/decisions.ts';
import type { EventQuery } from '../events/query.ts';
import type { RunEvent } from '../events/run-event.ts';
import type { Write, WriteKind } from '../writes/write.ts';
import { dayStart } from './spent.ts';

export const writeLimitNames = ['issue-create', 'decision-issue', 'comment'] as const;
export type WriteLimitName = (typeof writeLimitNames)[number];

/** What a write is counted within: its repository, the command run, and the time. */
export interface LimitScope {
  repo: string;
  run: string;
  now: Date;
}

type WritePayload = Extract<RunEvent, { kind: 'write' }>['payload'];

/** One write rate limit: which writes it covers, where earlier ones are, and which count. */
export interface WriteLimitRule {
  name: WriteLimitName;
  per: string;
  kind: WriteKind;
  applies(write: Write): boolean;
  query(write: Write, scope: LimitScope): EventQuery;
  same(write: Write, earlier: WritePayload): boolean;
}

export const writeLimitRules: readonly WriteLimitRule[] = [
  {
    name: 'issue-create',
    per: 'run',
    kind: 'issue-create',
    applies: (write) => write.kind === 'issue-create',
    query: (_, { repo, run }) => ({ repo, run }),
    same: () => true,
  },
  {
    name: 'decision-issue',
    per: 'repository per day',
    kind: 'issue-create',
    applies: (write) => write.kind === 'issue-create' && write.payload.role === 'decision',
    query: (_, { repo, now }) => ({ repo, since: dayStart(now) }),
    same: (_, earlier) => earlier.payload.role === 'decision',
  },
  {
    name: 'comment',
    per: 'subject, head, and source',
    kind: 'comment',
    applies: (write) => write.kind === 'comment',
    query: (write, { repo }) => ({ repo, subject: subjectText(write.subject) }),
    same: (write, earlier) =>
      headOf(earlier) === headOf(write) && sourceText(earlier.source) === sourceText(write.source),
  },
];

interface Bound {
  expected: { head?: string | undefined };
  payload: object;
}

interface Source {
  command: string;
  action?: string | undefined;
  intent?: string | undefined;
}

function headOf(write: Bound): string | undefined {
  const bound = 'head' in write.payload ? write.payload.head : undefined;
  return typeof bound === 'string' ? bound : write.expected.head;
}

function sourceText({ command, action, intent }: Source): string {
  return [command, action ?? '', intent ?? ''].join('\u0000');
}
