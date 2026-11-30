import type { AgentKind, Intent } from '@tolva/plugin';
import { describe, expect, it } from 'vitest';
import { screenIntents } from './intents.ts';

const comment: Intent = { kind: 'comment', body: 'b' };
const suppress: Intent = { kind: 'suppress', fingerprint: 'f', reason: 'noise' };
const decision: Intent = { kind: 'decision', question: 'q', options: ['a', 'b'] };
const followup: Intent = { kind: 'followup', title: 't', body: 'b' };
const all = [comment, suppress, decision, followup];

describe('screenIntents', () => {
  it.each<[AgentKind, Intent[], string[]]>([
    ['fix-signals', all, []],
    ['repair-tests', all, ['suppress']],
    ['resolve-conflicts', all, ['suppress']],
    ['refute', [comment, followup], ['comment', 'followup']],
    ['review', all, ['decision', 'followup']],
  ])('keeps what %s allows', (kind, intents, dropped) => {
    const screened = screenIntents(kind, intents);
    expect(screened.dropped.map((intent) => intent.kind)).toEqual(dropped);
    expect(screened.kept).toHaveLength(intents.length - dropped.length);
    expect(screened.dropped.every((intent) => intent.reason === `not allowed for ${kind}`)).toBe(
      true,
    );
  });
});
