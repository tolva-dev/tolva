import type { Override } from './verdicts.ts';

/** A pull request comment as the forge reports it. */
export interface OverrideComment {
  author: string;
  body: string;
  createdAt: string;
}

export type OverrideCommand = Pick<Override, 'action' | 'fingerprint' | 'reason'>;

export type OverrideCandidate = OverrideComment & { command: OverrideCommand };

/** The `/tolva accept [fingerprint]` or `/tolva reject [reason]` line in a comment, if any. */
export function parseOverride(body: string): OverrideCommand | undefined {
  if (body.includes(tolvaMarker)) return undefined;
  const words = body
    .split('\n')
    .map((line) => line.trim().split(/\s+/))
    .find(
      ([command, action]) => command === '/tolva' && (action === 'accept' || action === 'reject'),
    );
  if (!words) return undefined;
  const [, action, ...rest] = words;
  if (action === 'reject')
    return { action: 'reject', ...(rest.length > 0 && { reason: rest.join(' ') }) };
  return { action: 'accept', ...(rest[0] && { fingerprint: rest[0] }) };
}

/** Override commands written after the head was pushed, so they were given on this head. */
export function overrideCandidates(
  comments: readonly OverrideComment[],
  since: string | undefined,
): OverrideCandidate[] {
  const pushed = Date.parse(since ?? '');
  if (Number.isNaN(pushed)) return [];
  return comments
    .filter((comment) => Date.parse(comment.createdAt) > pushed)
    .map((comment) => ({ ...comment, command: parseOverride(comment.body) }))
    .filter((comment): comment is OverrideCandidate => comment.command !== undefined);
}

/** Binds the candidates whose authors may write to the repository to the head. */
export function bindOverrides(
  candidates: readonly OverrideCandidate[],
  head: string,
  writers: ReadonlySet<string>,
): Override[] {
  return candidates
    .filter((candidate) => writers.has(candidate.author))
    .map((candidate) => ({
      head,
      ...candidate.command,
      by: candidate.author,
      at: candidate.createdAt,
    }));
}

const tolvaMarker = '<!-- tolva:';
