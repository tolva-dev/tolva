import { describe, expect, it } from 'vitest';
import type { Topic } from './decisions.ts';
import { breachTopic, defaultDeadline, ideaTopic, suppressionTopic, topicOf } from './topics.ts';

describe('defaultDeadline', () => {
  const since = '2026-11-01T00:00:00.000Z';

  it.each<[string, Topic, string, string | undefined]>([
    ['a topic that waits has none', breachTopic, since, undefined],
    ['an idea waits for its owners', ideaTopic, since, undefined],
    [
      'a defaulting topic applies after its days',
      suppressionTopic,
      since,
      '2026-11-15T00:00:00.000Z',
    ],
    ['an unreadable time has none', suppressionTopic, 'soon', undefined],
  ])('%s', (_name, topic, asked, deadline) => {
    expect(defaultDeadline(topic, asked)).toBe(deadline);
  });
});

describe('topicOf', () => {
  it('knows the idea topic and its verbs', () => {
    expect(topicOf('idea')?.options.map((option) => option.verb)).toEqual([
      'discuss',
      'park',
      'drop',
    ]);
  });
});
