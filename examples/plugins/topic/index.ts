// A decision topic: a kind of question only people answer, with the verbs they answer it with, who
// may answer, and what tolva does when nobody does. The id is `<plugin>:<topic>`.
import { definePlugin, type Topic } from '@tolva/plugin';

export const releaseTopic: Topic = {
  id: 'release-train:release',
  options: [
    { verb: 'ship', summary: 'tag the release from the default branch' },
    { verb: 'skip', summary: 'skip this train and ask again for the next one' },
    { verb: 'hold', stops: true, summary: 'stop every release until the hold is lifted' },
  ],
  answeredBy: 'owners',
  default: { verb: 'ship', afterDays: 3 },
};

export default definePlugin({ name: 'tolva-plugin-release-train', topics: [releaseTopic] });
