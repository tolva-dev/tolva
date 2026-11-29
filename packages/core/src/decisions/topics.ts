import type { Topic } from './decisions.ts';
import { verdictTopic } from './overrides.ts';

export const builtInTopics: readonly Topic[] = [verdictTopic];

/** The topic with this id, from plugins first, then the built-in ones. */
export function topicOf(id: string, extra: readonly Topic[] = []): Topic | undefined {
  return [...extra, ...builtInTopics].find((topic) => topic.id === id);
}
