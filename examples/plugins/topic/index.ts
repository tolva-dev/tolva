// A decision topic: a kind of question only people answer, with the verbs they answer it with, who
// may answer, and what tolva does when nobody does. The id is `<plugin>:<topic>`. An asker asks it
// when the default branch has unreleased changes, and its effect opens the release issue.
import { definePlugin, fingerprint, type Asker, type Topic } from '@tolva/plugin';

export const releaseTopic: Topic = {
  id: 'release-train:release',
  options: [
    { verb: 'ship', summary: 'open the issue to tag the release from the default branch' },
    { verb: 'skip', summary: 'skip this train and ask again for the next one' },
    { verb: 'hold', stops: true, summary: 'stop every release until the hold is lifted' },
  ],
  answeredBy: 'owners',
  default: { verb: 'ship', afterDays: 3 },
};

export const releaseAsker: Asker = {
  id: 'release-train:unreleased',
  topic: releaseTopic.id,
  async ask({ fs }) {
    const entries = unreleased((await fs.read('CHANGELOG.md')) ?? '');
    if (entries.length === 0) return [];
    return [
      {
        subject: { kind: 'repository' },
        version: fingerprint(...entries),
        title: 'Release: ship the unreleased changes?',
        question: `CHANGELOG.md lists ${entries.length} unreleased changes. Ship them now?`,
        facts: entries,
      },
    ];
  },
  apply: ({ verb, version = '', by }) =>
    verb === 'ship'
      ? [{ kind: 'issue', key: version, title: 'Tag the release', body: shipBody(by) }]
      : undefined,
};

/** The bullet lines under `## Unreleased`, up to the next heading. */
function unreleased(changelog: string): string[] {
  const [, section = ''] = changelog.split(/^## Unreleased$/m);
  const [body = ''] = section.split(/^## /m);
  return body
    .split('\n')
    .filter((line) => line.startsWith('- '))
    .map((line) => line.slice(2));
}

function shipBody(by: string | undefined): string {
  return `${by ? `@${by}` : 'The default'} chose to ship: tag the default branch and publish.`;
}

export default definePlugin({
  name: 'tolva-plugin-release-train',
  topics: [releaseTopic],
  asks: [releaseAsker],
});
