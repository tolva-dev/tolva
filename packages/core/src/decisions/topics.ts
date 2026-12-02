import type { Topic } from './decisions.ts';
import { verdictTopic } from './overrides.ts';

/** An indicator in breach that no rule can fix: the owner accepts it, holds tolva, or waits. */
export const breachTopic: Topic = {
  id: 'breach',
  options: [
    {
      verb: 'accept',
      summary: 'accept the current value as tolerated and stop asking until it changes',
    },
    {
      verb: 'hold',
      summary: 'label this issue `tolva:hold`, which stops tolva until the label is removed',
    },
    { verb: 'wait', summary: 'leave the value as it is and ask again only if it changes' },
  ],
  answeredBy: 'writers',
  default: { verb: 'wait' },
};

/** A learned suppression that needs a yes before it applies. */
export const suppressionTopic: Topic = {
  id: 'suppression',
  options: [
    { verb: 'accept', summary: 'apply the suppression' },
    { verb: 'reject', stops: true, summary: 'drop the suppression' },
  ],
  answeredBy: 'writers',
  default: { verb: 'reject', afterDays: 14 },
};

/** A triaged idea: only the owners move it into discussion, park it, or drop it. */
export const ideaTopic: Topic = {
  id: 'idea',
  options: [
    { verb: 'discuss', summary: 'start Build rounds on it: the issue becomes `tolva:discussing`' },
    { verb: 'park', summary: 'keep it open without discussing it for now' },
    { verb: 'drop', stops: true, summary: 'close it without building it' },
  ],
  answeredBy: 'owners',
  default: { verb: 'wait' },
};

/** An idea in Build discussion: only the owners approve its spec, answer, park, or drop it. */
export const specTopic: Topic = {
  id: 'spec',
  options: [
    { verb: 'approve', summary: 'approve the current spec draft; planning starts from it' },
    {
      verb: 'choose',
      argument: 'optional',
      summary: 'pick an option of an open question; the next round builds on it',
    },
    { verb: 'park', summary: 'stop the discussion for now and keep the idea open' },
    { verb: 'drop', stops: true, summary: 'close the idea without building it' },
  ],
  answeredBy: 'owners',
  default: { verb: 'wait' },
};

/** The work type tolva classified a work as: anyone with write access may set another one. */
export const workTypeTopic: Topic = {
  id: 'work-type',
  options: [
    {
      verb: 'type',
      argument: 'optional',
      summary:
        'set the work type (`/tolva type bug-fix`): of an issue for its next implementation, of a pull request for its review',
    },
  ],
  answeredBy: 'writers',
  default: { verb: 'wait' },
};

export const builtInTopics: readonly Topic[] = [
  verdictTopic,
  breachTopic,
  suppressionTopic,
  ideaTopic,
  specTopic,
  workTypeTopic,
];

/** The topic with this id: a built-in one, else one a plugin registered. */
export function topicOf(id: string, registered: readonly Topic[] = []): Topic | undefined {
  return [...builtInTopics, ...registered].find((topic) => topic.id === id);
}

/** When the topic's default applies to a decision asked at `since`; none for a topic that waits. */
export function defaultDeadline(topic: Topic, since: string): string | undefined {
  const { verb, afterDays } = topic.default;
  if (verb === 'wait' || afterDays === undefined) return undefined;
  const at = Date.parse(since);
  return Number.isNaN(at) ? undefined : new Date(at + afterDays * 86_400_000).toISOString();
}
