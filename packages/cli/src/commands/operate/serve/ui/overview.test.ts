import { describe, expect, it } from 'vitest';
import { fakeSite } from '@tolva/runtime/forge/forge.fixtures.ts';
import type { StatusView } from '../../../repo/status/index.ts';
import type { OpenEntry } from '../../decisions/live.ts';
import { cyclesBody, graphIndicators } from './graph-cycles.ts';
import { aspectsSection, hotspotsSection, statusSection } from './overview-status.ts';
import { openWorkSection } from './overview-work.ts';
import { repositoriesBody } from './overview-repos.ts';
import { pullEvent, squashed } from './pull.fixtures.ts';
import type { Read } from './read.ts';

const indicators = [{ status: 'dip' }, { status: 'breach' }, {}];
const status = {
  purpose: { written: true, issues: ['no goal'] },
  features: { goal: 2, invariant: 1 },
  quality: {
    commit: 'abcdef1234',
    recordedAt: '2026-12-01T10:00:00.000Z',
    aspects: [{ id: 'maintainability', weight: 'normal', indicators, score: 0.5 }],
  },
  hotspots: [{ rank: 1, path: 'src/a.ts', score: 12, complexity: 4, commits: 3 }],
} as unknown as StatusView;

const read: Read<StatusView> = { ok: true, result: status };
const failed: Read<StatusView> = { ok: false, error: 'boom', missing: false };
const page = (markup: { html: string }) => squashed(markup.html);

describe('the overview status', () => {
  it('shows the purpose, features, and last record', () => {
    const out = page(statusSection(read));
    expect(out).toContain('written, 1 issues');
    expect(out).toContain('goal features');
    expect(out).toContain('abcdef1');
    expect(out).toContain('Quality last recorded 2026-12-01 10:00.');
  });

  it('says why there is no status', () => {
    expect(page(statusSection(failed))).toContain('No status: boom');
  });

  it('shows each aspect with its worst status and score', () => {
    const out = page(aspectsSection(read));
    expect(out).toContain('maintainability');
    expect(out).toContain('breach');
    expect(out).toContain('0.5');
    expect(page(aspectsSection(failed))).toContain('No quality recorded yet');
  });

  it('lists hotspots, or says the engine has not measured', () => {
    expect(page(hotspotsSection(read))).toContain('src/a.ts');
    expect(page(hotspotsSection(failed))).toContain('No hotspots');
  });
});

const decision = { repo: 'o/r', number: 7, topic: 'verdict', where: 'issue/7' } as OpenEntry;

describe('the overview work', () => {
  const events = [
    pullEvent('verdict', { status: 'tolva/verify', verdict: 'fail' }),
    pullEvent('command/run', { command: 'stage:review', code: 1 }),
  ];

  it('links waiting decisions and lists each pull request with its latest verdict', () => {
    const out = page(openWorkSection('o/r', [decision], events));
    expect(out).toContain('1 decisions wait for you');
    expect(out).toContain('#7 verdict');
    expect(out).toContain('<a href="/pull?repo=o%2Fr&amp;number=7">#7</a>');
  });

  it('links the decision and each pull request to the forge as well', () => {
    const links = new Map([['o/r', fakeSite]]);
    const out = page(openWorkSection('o/r', [decision], events, links));
    expect(out).toContain('href="https://github.com/o/r/issues/7" target="_blank"');
    expect(out).toContain('href="https://github.com/o/r/pull/7" target="_blank"');
    expect(out).toContain('rel="noopener noreferrer"');
    expect(out).toContain('stage:review');
    expect(out).toContain('negative');
  });

  it('says when nothing waits or ran', () => {
    const out = page(openWorkSection('o/r', [], []));
    expect(out).toContain('No decision is waiting for you.');
    expect(out).toContain('Nothing has run on a pull request yet.');
  });

  it('totals the repositories, then lists each with its status and what waits', () => {
    const entry = {
      ...{ repo: 'o/r', owner: 'o', name: 'r', open: 2, decisions: 1 },
      lastRun: { command: 'stage:review', code: 1, at: '2026-12-01T10:00:00.000Z' },
      lastVerdict: { verdict: 'pass', at: '2026-12-01T09:00:00.000Z' },
    };
    const out = page(repositoriesBody([entry], [decision], new Date('2026-12-01T12:00:00Z')));
    expect(out).toContain('<dt>Decisions waiting</dt><dd>1</dd>');
    expect(out).toContain('stage:review');
    expect(out).toContain('2h ago');
    expect(page(repositoriesBody([], [], new Date()))).toContain('names no repository yet');
  });
});

describe('the graph cycles', () => {
  it('lists the files of a large cycle without a ring', () => {
    const members = Array.from({ length: 13 }, (_, index) => `src/f${index}.ts`);
    const out = page(cyclesBody([{ rule: 'cycle', members }]));
    expect(out).toContain('Cycle 1: 13 files');
    expect(out).not.toContain('<svg');
  });

  it('tables the indicators of a report', () => {
    const indicator = { id: 'graph/cycles', summary: 's', value: 2, unit: '', status: 'ok' };
    const report = { aspects: [{ indicators: [{ ...indicator, signals: [{}] }] }] };
    const out = page(graphIndicators(report as unknown as Parameters<typeof graphIndicators>[0]));
    expect(out).toContain('graph/cycles');
  });
});
