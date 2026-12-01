import { describe, expect, it } from 'vitest';
import { factsLines, type KnowledgeFacts } from './knowledge-facts.ts';
import { knowledgeFile, knowledgeLimit, knowledgePath } from './knowledge.ts';

const facts: KnowledgeFacts = {
  facts: { languages: ['typescript'], packageManagers: ['pnpm'], testRunners: [], ci: [] },
  paths: ['package.json', 'packages/cli/src/main.ts', 'packages/core/index.ts', 'docs/a.md'],
  runtime: {
    setup: 'pnpm install',
    smoke: [{ name: 'cli help', run: 'node bin/`x`.js --help' }],
    investigated: ['cli help'],
  },
};

describe('factsLines', () => {
  it.each([
    ['the detected facts', '- Languages: typescript'],
    ['facts it found nothing for', '- Test runners: none detected'],
    ['the setup command', '- Setup: `pnpm install`'],
    ['a command with backticks', '- cli help: `` node bin/`x`.js --help ``'],
    ['what an agent found', '(found by an agent reading the code)'],
    ['root files', '- Root files: `package.json`'],
    ['directories with their subdirectories', '- `packages/` (2 files): `cli/`, `core/`'],
    ['a flat directory', '- `docs/` (1 files)'],
  ])('lists %s', (_, line) => {
    expect(factsLines(facts).join('\n')).toContain(line);
  });

  it('leaves the commands out when nothing is suggested', () => {
    const lines = factsLines({ ...facts, runtime: { smoke: [] } });
    expect(lines).not.toContain('### Commands');
  });

  it('caps the directories it lists', () => {
    const paths = Array.from({ length: 40 }, (_, index) => `d${index}/f`);
    const lines = factsLines({ ...facts, paths });
    expect(lines.filter((line) => line.startsWith('- `d'))).toHaveLength(12);
    expect(lines).toContain('- 28 more directories');
  });
});

describe('knowledgeFile', () => {
  it('marks the facts and leaves placeholders for the owner without a draft', () => {
    const { path, content } = knowledgeFile(facts);
    expect(path).toBe(knowledgePath);
    expect(content).toContain('<!-- tolva:knowledge:begin facts -->\n## Repository facts');
    expect(content).toContain('<!-- tolva:knowledge:end facts -->');
    expect(content).not.toContain('begin draft');
    expect(content).toContain('## Architecture\n\nHow the code is organised');
  });

  it('marks the drafted architecture and conventions', () => {
    const draft = { architecture: 'A CLI over a core.', conventions: ['No classes.'] };
    const { content } = knowledgeFile(facts, draft);
    expect(content).toContain(
      '<!-- tolva:knowledge:begin draft -->\n## Architecture\n\nA CLI over a core.\n\n' +
        '## Conventions\n\n- No classes.\n<!-- tolva:knowledge:end draft -->',
    );
    expect(content).not.toContain('How the code is organised');
  });

  it('stays well under the read limit at its largest', () => {
    const long = (length: number) => 'x'.repeat(length);
    const paths = Array.from({ length: 400 }, (_, index) => `${long(37)}${index}/${long(40)}/f`);
    const roots = Array.from({ length: 40 }, (_, index) => `${long(37)}${index}`);
    const smoke = Array.from({ length: 20 }, () => ({ name: long(80), run: long(300) }));
    const largest = { ...facts, paths: [...roots, ...paths], runtime: { setup: long(300), smoke } };
    const draft = { architecture: long(4_000), conventions: Array(10).fill(long(240)) };
    expect(knowledgeFile(largest, draft).content.length).toBeLessThan(knowledgeLimit - 4_000);
  });
});
