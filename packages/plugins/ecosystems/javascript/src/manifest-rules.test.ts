import { describe, expect, it } from 'vitest';
import { planFixes, withModuleRules, type Module } from '@tolva/core';
import { memoryFs, noFacts, signalsOf } from '@tolva/core/testing';
import { javascript } from './index.ts';
import { spdxOf } from './license-text.ts';
import { withLicense } from './manifest-license.ts';

const manifest: Module = {
  id: 'manifest',
  summary: 'manifest',
  appliesTo: () => true,
  providers: [],
  rules: [],
};
const signals = (files: Record<string, string>) =>
  signalsOf(manifest, files, { languages: ['javascript'] }, [javascript]);
const mit =
  'MIT License\n\nPermission is hereby granted, free of charge, to any person obtaining a copy';
const pkg = (fields: object) =>
  `${JSON.stringify({ name: 'a', version: '1.0.0', ...fields }, null, 2)}\n`;

describe('manifest rules: license field', () => {
  it('fixes a missing license field from a recognized license file', async () => {
    const files = {
      LICENSE: mit,
      'package.json': pkg({ scripts: { test: 'vitest' } }),
      'packages/x/package.json': pkg({ private: true }),
    };
    const found = await signals(files);
    expect(found.map((s) => [s.rule, s.fixable])).toEqual([
      ['manifest/missing-license', 'deterministic'],
    ]);
    const modules = withModuleRules([manifest], [javascript]);
    const plan = await planFixes(modules, found, { fs: memoryFs(files), facts: noFacts });
    expect(plan.edits[0]?.content).toBe(pkg({ license: 'MIT', scripts: { test: 'vitest' } }));
  });

  it('keeps indent and order, and reports without a fix when the license is unknown', async () => {
    expect(withLicense('{\n\t"name": "a",\n\t"description": "d",\n\t"main": "x"\n}', 'ISC')).toBe(
      '{\n\t"name": "a",\n\t"description": "d",\n\t"license": "ISC",\n\t"main": "x"\n}',
    );
    const found = await signals({ 'package.json': pkg({ scripts: { test: 'jest' } }) });
    expect(found.map((s) => s.fixable)).toEqual(['none']);
    expect(spdxOf('Apache License\n   Version 2.0, January 2004')).toBe('Apache-2.0');
    expect(spdxOf('All rights reserved.')).toBeUndefined();
  });
});

describe('manifest rules: test script', () => {
  it('reports a root package.json without a test script', async () => {
    const rules = async (scripts: object) =>
      (await signals({ 'package.json': pkg({ license: 'MIT', scripts }) })).map((s) => s.rule);
    expect(await rules({ test: 'echo "Error: no test specified" && exit 1' })).toEqual([
      'manifest/no-test-script',
    ]);
    expect(await rules({})).toEqual(['manifest/no-test-script']);
    expect(await rules({ test: 'node --test' })).toEqual([]);
  });

  it('accepts a test script in a nested package', async () => {
    const files = {
      'server/package.json': pkg({ scripts: { test: 'jest' } }),
      'package.json': pkg({ license: 'MIT' }),
    };
    expect((await signals(files)).map((s) => s.rule)).toEqual(['manifest/missing-license']);
  });
});
