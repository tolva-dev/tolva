import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { pullRequest, recordedPayloadsOf, verify } from './runtime.fixtures.ts';

const feature = '---\nid: greet\nstatus: goal\n---\n\n# Greet\n\n## Claims\n\n- Prints hello.\n';
const cases = [
  '- claim: Prints hello.',
  '  run: mkdir -p out && echo hi > out/shot.txt && cat greeting.txt',
  '  stdout: hello',
  '  record: [out/shot.txt]',
  '',
].join('\n');

describe('stage:verify recordings', () => {
  it('keeps each side of a claim case with its declared file and names it in the report', async () => {
    const { root, head } = await pullRequest(
      {
        'greeting.txt': 'bye\n',
        '.tolva/features/greet.md': feature,
        '.tolva/features/greet.cases.yml': cases,
      },
      { 'greeting.txt': 'hello\n' },
    );
    const { out, events, recordings } = await verify(root, head);
    const [onHead, onBase] = recordedPayloadsOf(events, 'claim/result') as {
      recordings: string[];
    }[];
    const kept = onHead?.recordings[0] ?? '';
    expect(kept).toMatch(
      /^o\/r\/pull-5\/[0-9a-f]{12}\/claim-greet-prints-hello-[0-9a-f]{8}\/head$/,
    );
    expect(onBase?.recordings[0]).toBe(kept.replace(/head$/, 'base'));
    expect(await readFile(join(recordings, kept, 'stdout.txt'), 'utf8')).toBe('hello\n');
    expect(await readFile(join(recordings, kept, 'files', '1-shot.txt'), 'utf8')).toBe('hi\n');
    expect(out).toContain(`under \`${kept.split('/').slice(0, 4).join('/')}/\``);
    expect(out).toContain(`- \`${kept.split('/').slice(4).join('/')}\``);
  });
});
