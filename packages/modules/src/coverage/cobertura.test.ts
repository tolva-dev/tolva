import { runCheck, staticArtifacts } from '@tolva/core';
import { describe, expect, it } from 'vitest';
import { noFacts } from '../check.fixtures.ts';
import { memoryFs } from '../fs.fixtures.ts';
import { parseCobertura } from './cobertura.ts';
import { coverage } from './index.ts';
import { patchCoverage } from './patch.ts';

const xml = `<?xml version="1.0" ?>
<coverage line-rate="0.6" version="7.6">
  <sources><source>/home/runner/work/app/app</source></sources>
  <packages><package name="app"><classes>
    <class name="Order" filename="src/app/order.py" line-rate="0.5">
      <methods/>
      <lines>
        <line number="1" hits="3"/>
        <line number="2" hits="0"/>
      </lines>
    </class>
    <class name="Order$Inner" filename="src/app/order.py" line-rate="1">
      <lines><line number="2" hits="1"/><line number="5" hits="0" branch="true"/></lines>
    </class>
    <class name="Util" filename="src/app/util.py" line-rate="1">
      <lines><line number="1" hits="1"/></lines>
    </class>
  </classes></package></packages>
</coverage>`;

describe('Cobertura coverage', () => {
  it('parses per-file lines and merges classes of one file', () => {
    expect(parseCobertura(xml)).toEqual([
      { path: 'src/app/order.py', found: 3, hit: 2, uncovered: [5], covered: [1, 2] },
      { path: 'src/app/util.py', found: 1, hit: 1, uncovered: [], covered: [1] },
    ]);
  });

  it('feeds the coverage indicator and patch coverage', async () => {
    const fs = memoryFs({ 'src/app/order.py': '', 'src/app/util.py': '' });
    const artifacts = staticArtifacts({
      'tolva-coverage': { 'coverage.xml': xml, 'junit.xml': '<testsuites/>' },
    });
    const report = await runCheck({ modules: [coverage], fs, facts: noFacts, artifacts });
    const indicator = report.aspects
      .flatMap((a) => a.indicators)
      .find((i) => i.id === 'coverage/lines');
    expect(indicator?.value).toBe(75);
    const patch = patchCoverage(
      [
        {
          path: 'src/app/order.py',
          addedLines: [2, 5],
          removedLines: 0,
          assertionLinesRemoved: 0,
        } as never,
      ],
      new Map([['coverage.xml', xml]]),
      new Set(['src/app/order.py']),
    );
    expect(patch).toMatchObject({
      covered: 1,
      total: 2,
      uncovered: [{ path: 'src/app/order.py', lines: [5] }],
    });
  });
});
