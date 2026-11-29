import { describe, expect, it } from 'vitest';
import { planFixes, type Ecosystem } from '@tolva/core';
import { noFacts, signalsOf } from '../check.fixtures.ts';
import { memoryFs } from '../fs.fixtures.ts';
import { manifest } from './index.ts';
import { spdxOf } from './license-text.ts';
import { withLicense } from './license.ts';

const toy: Ecosystem = {
  id: 'toy',
  linters: [
    { language: 'toy', covers: ['toyscript'], configs: ['.toylint.*'] },
    { language: 'inline', configs: ['inline.cfg'], inline: async () => true },
  ],
};
const mit =
  'MIT License\n\nPermission is hereby granted, free of charge, to any person obtaining a copy';
const pkg = (fields: object) =>
  `${JSON.stringify({ name: 'a', version: '1.0.0', ...fields }, null, 2)}\n`;
const linted = { 'eslint.config.js': '' };

describe('manifest module: license field', () => {
  it('fixes a missing license field from a recognized license file', async () => {
    const files = {
      LICENSE: mit,
      ...linted,
      'package.json': pkg({ scripts: { test: 'vitest' } }),
      'packages/x/package.json': pkg({ private: true }),
    };
    const signals = await signalsOf(manifest, files, { languages: ['javascript'] });
    expect(signals.map((s) => [s.rule, s.fixable])).toEqual([
      ['manifest/missing-license', 'deterministic'],
    ]);
    const plan = await planFixes([manifest], signals, { fs: memoryFs(files), facts: noFacts });
    expect(plan.edits[0]?.content).toBe(
      pkg({ license: 'MIT', scripts: { test: 'vitest' } }).replace(
        '"version": "1.0.0",\n  "license"',
        '"version": "1.0.0",\n  "license"',
      ),
    );
  });

  it('keeps indent and order, and reports without a fix when the license is unknown', async () => {
    expect(withLicense('{\n\t"name": "a",\n\t"description": "d",\n\t"main": "x"\n}', 'ISC')).toBe(
      '{\n\t"name": "a",\n\t"description": "d",\n\t"license": "ISC",\n\t"main": "x"\n}',
    );
    const signals = await signalsOf(
      manifest,
      { 'package.json': pkg({ scripts: { test: 'jest' } }), ...linted },
      { languages: ['javascript'] },
    );
    expect(signals.map((s) => s.fixable)).toEqual(['none']);
    expect(spdxOf('Apache License\n   Version 2.0, January 2004')).toBe('Apache-2.0');
    expect(spdxOf('All rights reserved.')).toBeUndefined();
  });
});

describe('manifest module: linters and test scripts', () => {
  it('reports languages without a linter configuration', async () => {
    const files = { 'package.json': pkg({ license: 'MIT', scripts: { test: 'vitest' } }) };
    const facts = { languages: ['toy', 'toyscript', 'inline', 'unlinted'] };
    const signals = await signalsOf(manifest, files, facts, [toy]);
    expect(signals.map((s) => s.value.language)).toEqual(['toy']);
    const linted = { ...files, 'sub/.toylint.yml': '' };
    expect(await signalsOf(manifest, linted, facts, [toy])).toEqual([]);
    expect(await signalsOf(manifest, files, facts)).toEqual([]);
  });

  it('reports a root package.json without a test script', async () => {
    const rules = async (scripts: object) =>
      (
        await signalsOf(manifest, { ...linted, 'package.json': pkg({ license: 'MIT', scripts }) })
      ).map((s) => s.rule);
    expect(await rules({ test: 'echo "Error: no test specified" && exit 1' })).toEqual([
      'manifest/no-test-script',
    ]);
    expect(await rules({})).toEqual(['manifest/no-test-script']);
    expect(await rules({ test: 'node --test' })).toEqual([]);
    const nested = {
      'server/package.json': pkg({ scripts: { test: 'jest' } }),
      'server/eslint.config.mjs': '',
    };
    const signals = await signalsOf(
      manifest,
      { ...nested, 'package.json': pkg({ license: 'MIT' }) },
      { languages: ['javascript'] },
    );
    expect(signals.map((s) => s.rule)).toEqual(['manifest/missing-license']);
  });
});
