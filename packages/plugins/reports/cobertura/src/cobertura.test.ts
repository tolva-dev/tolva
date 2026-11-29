import { describe, expect, it } from 'vitest';
import { parseCobertura } from './cobertura.ts';
import { cobertura } from './index.ts';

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

  it('recognizes Cobertura XML among the coverage artifact files, not other XML', () => {
    expect(cobertura.artifact).toBe('tolva-coverage');
    expect([
      cobertura.sniff('coverage.xml', xml),
      cobertura.sniff('junit.xml', '<testsuites/>'),
      cobertura.sniff('coverage.txt', xml),
    ]).toEqual([true, false, false]);
  });
});
