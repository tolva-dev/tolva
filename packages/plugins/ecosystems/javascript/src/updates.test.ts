import { describe, expect, it, vi } from 'vitest';
import { npmUpdates } from './updates.ts';

const file = (path: string, removed: string[], added: string[]) => ({ path, added, removed });

describe('npmUpdates', () => {
  it('pairs dependency entries whose version changed, ignoring manifest fields', () => {
    const manifest = file(
      'package.json',
      ['    "vite": "^7.4.1",', '    "@types/node": "26.6.0",', '    "zod": "^4.0.0"'],
      ['    "vite": "^7.4.2",', '    "@types/node": "26.7.0",', '    "left-pad": "1.0.0"'],
    );
    const nested = file(
      'packages/web/package.json',
      ['  "version": "1.0.0",'],
      ['  "version": "1.0.1",'],
    );
    expect([manifest, nested, file('src/a.ts', ['x'], ['y'])].flatMap(npmUpdates.read)).toEqual([
      { ecosystem: 'npm', name: 'vite', from: '7.4.1', to: '7.4.2', path: 'package.json' },
      { ecosystem: 'npm', name: '@types/node', from: '26.6.0', to: '26.7.0', path: 'package.json' },
    ]);
  });

  it('reports a new install hook and added dependencies from npm view', async () => {
    const run = vi.fn(async (_command: string, args: string[]) => {
      if (args[0] === 'diff') return '+changed';
      const [, spec = '', field] = args;
      const next = spec.endsWith('@2.0.0');
      if (field === 'scripts') return JSON.stringify(next ? { postinstall: 'node x.js' } : {});
      return JSON.stringify(next ? { 'tiny-dep': '1' } : {});
    });
    const update = { ecosystem: 'npm', name: 'pad', from: '1.0.0', to: '2.0.0', path: '' };
    const facts = await npmUpdates.upstream(update, {
      run,
      compare: async () => [],
      fetch: () => Promise.reject(new Error('offline')),
    });
    expect(facts.diff).toBe('+changed');
    expect(facts.notes).toEqual(['adds dependencies: tiny-dep']);
    expect(facts.findings.map((finding) => finding.title)).toEqual([
      'Adds or changes a postinstall script',
    ]);
  });

  it('says the diff failed and treats unreadable views as empty', async () => {
    const run = vi.fn(async (_command: string, args: string[]) => {
      if (args[0] === 'diff') throw new Error('registry down');
      throw new Error('no view');
    });
    const update = { ecosystem: 'npm', name: 'pad', from: '1.0.0', to: '2.0.0', path: '' };
    const facts = await npmUpdates.upstream(update, {
      run,
      compare: async () => [],
      fetch: () => Promise.reject(new Error('offline')),
    });
    expect(facts).toEqual({ diff: 'npm diff failed: registry down', notes: [], findings: [] });
  });
});
