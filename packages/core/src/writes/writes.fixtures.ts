import type { WriteKind, WriteOf } from './write.ts';

/** A write of the kind with a pull request subject, for tests. */
export function writeOf<K extends WriteKind>(
  kind: K,
  payload: WriteOf<K>['payload'],
  overrides: Partial<Omit<WriteOf<K>, 'kind' | 'payload'>> = {},
): WriteOf<K> {
  return {
    kind,
    subject: { kind: 'pull', number: 5 },
    payload,
    expected: { head: 'h1' },
    as: 'tolva',
    source: { command: 'stage:test' },
    ...overrides,
  } as WriteOf<K>;
}
