import type { WriteExpected, WriteKind, WriteOf, WriteSource } from '@tolva/core';

/** A write as tolva about a pull request, expecting its head unless told otherwise. */
export function pullWrite<K extends WriteKind>(
  kind: K,
  pull: { number: number; head: string },
  payload: WriteOf<K>['payload'],
  source: WriteSource,
  expected: WriteExpected = { head: pull.head },
): WriteOf<K> {
  const subject = { kind: 'pull' as const, number: pull.number };
  return { kind, subject, payload, expected, as: 'tolva', source } as WriteOf<K>;
}
