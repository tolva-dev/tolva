import { describe, expect, it } from 'vitest';
import { runCheck, type BlameLine, type FileSystem, type Signal } from '@tolva/core';
import { memoryFs, noFacts } from '@tolva/core/testing';
import { toyLanguages } from './comments.fixtures.ts';
import { notes } from './index.ts';

const now = Date.now() / 1000;
const daysAgo = (days: number) => Math.floor(now - days * 86_400 - 3600);

const files = {
  'src/old.ts': '// TODO: split this module\nconst a = 1; // FIXME see #12\n// HACK\n',
  'src/new.py': 'x = 1  # TODO: rename\n',
  'src/strings.ts': 'const s = "// TODO: not a comment";\n',
  'docs/guide.ts': '// TODO: docs are skipped\n',
  'README.md': '<!-- TODO: markdown is skipped -->\n',
  'vendor/lib.js': '// TODO: vendored\n',
  'dist/app.js': '// TODO: generated\n',
};

const ages: Record<string, number[]> = {
  'src/old.ts': [400, 900, 500],
  'src/new.py': [30],
  'src/strings.ts': [999],
  'docs/guide.ts': [999],
  'README.md': [999],
  'vendor/lib.js': [999],
  'dist/app.js': [999],
};

function blameOf(byPath: Record<string, number[]>) {
  return async (path: string): Promise<BlameLine[] | undefined> =>
    byPath[path]?.map((age, index) => ({ line: index + 1, time: daysAgo(age) }));
}

const blamed: FileSystem = { ...memoryFs(files), blame: blameOf(ages) };

async function signals(config?: unknown, fs: FileSystem = blamed) {
  const report = await runCheck({
    modules: [notes],
    fs,
    facts: noFacts,
    ecosystems: toyLanguages,
    ...(config !== undefined && { config: { notes: config } }),
  });
  return report.aspects.flatMap((a) => a.indicators.flatMap((i) => i.signals)) as Signal[];
}

describe('notes module', () => {
  it('reports comment notes older than a year, outside docs, vendored, and generated files', async () => {
    const found = await signals();
    expect(found.map((s) => [s.location?.path, s.location?.startLine, s.fixable])).toEqual([
      ['src/old.ts', 1, 'agent'],
      ['src/old.ts', 3, 'none'],
    ]);
    expect(found[0]?.message).toBe('TODO note is 400 days old: "split this module"');
    expect(found[1]?.message).toBe('HACK note is 500 days old');
    expect(found[0]?.value).toEqual({ keyword: 'TODO', ageDays: 400, maxAgeDays: 365 });
    expect(found.every((s) => s.severity === 'low')).toBe(true);
  });

  it('takes the age budget and report-only from the module options', async () => {
    const found = await signals({ maxAgeDays: 7, reportOnly: true });
    expect(found.map((s) => [s.location?.path, s.location?.startLine])).toEqual([
      ['src/new.py', 1],
      ['src/old.ts', 1],
      ['src/old.ts', 3],
    ]);
    expect(found.every((s) => s.fixable === 'none')).toBe(true);
  });

  it('keeps the fingerprint when the note moves to another line', async () => {
    const [before] = await signals();
    const moved = { ...files, 'src/old.ts': `\n${files['src/old.ts']}` };
    const blame = blameOf({ ...ages, 'src/old.ts': [1, 400, 900, 500] });
    const [after] = await signals(undefined, { ...memoryFs(moved), blame });
    expect(after?.location?.startLine).toBe(2);
    expect(after?.fingerprint).toBe(before?.fingerprint);
  });

  it('reports nothing without version control', async () => {
    expect(await signals(undefined, memoryFs(files))).toEqual([]);
  });
});
