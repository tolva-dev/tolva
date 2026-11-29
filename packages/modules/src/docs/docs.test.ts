import { describe, expect, it } from 'vitest';
import { signalsOf } from '../check.fixtures.ts';
import { docs } from './index.ts';

const readme = '# tool\n\n## Installation\n\nnpm i tool\n\n## Usage\n\ntool run\n';

describe('docs module', () => {
  it('reports relative links to missing files, ignoring external links, anchors, and code blocks', async () => {
    const files = {
      'README.md': `${readme}\nSee [design](docs/design.md), [gone](docs/gone.md#top), [dir](docs), [web](https://x.dev), [top](#usage), ![img](img/a%20b.png).\n\`\`\`\n[fake](missing.md)\n\`\`\`\n`,
      'docs/design.md': 'Back to [readme](../README.md) and [plan](./plan/missing.md "title").\n',
      'img/a b.png': '',
      'CONTRIBUTING.md': 'See [release](.github/workflows/release.yml).\n',
      '.github/workflows/release.yml': '',
      'dist/docs/copy.md': '[gone](nowhere.md)',
    };
    const signals = await signalsOf(docs, files);
    expect(signals.map((s) => [s.location?.path, s.location?.startLine, s.value.target])).toEqual([
      ['docs/design.md', 1, './plan/missing.md'],
      ['README.md', 11, 'docs/gone.md#top'],
    ]);
  });

  it('reports README sections that are missing', async () => {
    const signals = await signalsOf(docs, { 'README.md': '# tool\n\n## Getting started\n' });
    expect(signals.map((s) => s.value.section)).toEqual(['usage']);
    expect(await signalsOf(docs, { 'README.md': readme })).toEqual([]);
    expect(await signalsOf(docs, { 'docs/a.md': 'no readme' })).toEqual([]);
  });
});
