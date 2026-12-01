import type { ModelFinding } from '@tolva/plugin';
import { describe, expect, it } from 'vitest';
import { mergeFindings, panelVerdict, type MemberVerdict, type PanelVerdict } from './panel.ts';

const finding = (path: string, title: string): ModelFinding => ({
  path,
  title,
  severity: 'high',
  reasoning: `${path} ${title}`,
});

describe('panelVerdict', () => {
  it.each<[MemberVerdict[], PanelVerdict]>([
    [[], 'unverified'],
    [['unverified', 'unverified'], 'unverified'],
    [['confirmed'], 'confirmed'],
    [['confirmed', 'unverified', 'confirmed'], 'confirmed'],
    [['refuted', 'refuted'], 'refuted'],
    [['confirmed', 'refuted'], 'disputed'],
    [['refuted', 'unverified', 'confirmed'], 'disputed'],
  ])('%j is %s', (verdicts, expected) => {
    expect(panelVerdict(verdicts)).toBe(expected);
  });
});

describe('mergeFindings', () => {
  it('keeps the first report of each finding, by path and normalized title', () => {
    const first = finding('a.ts', 'Null deref');
    const merged = mergeFindings([
      [first, finding('b.ts', 'Leak')],
      [finding('a.ts', '  null   DEREF '), finding('c.ts', 'Race')],
    ]);
    expect(merged.map((each) => each.path)).toEqual(['a.ts', 'b.ts', 'c.ts']);
    expect(merged[0]).toBe(first);
  });
});
