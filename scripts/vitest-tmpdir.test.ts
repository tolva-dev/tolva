import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { guardLeftovers, removeReporting } from './vitest-tmpdir.ts';

function runDir(entries: string[]): string {
  const dir = mkdtempSync(join(tmpdir(), 'tolva-guard-'));
  entries.forEach((entry) => writeFileSync(join(dir, entry), ''));
  return dir;
}

describe('removeReporting', () => {
  it('removes an empty run directory with nothing to report', () => {
    const dir = runDir([]);
    expect(removeReporting(dir)).toBeUndefined();
    expect(existsSync(dir)).toBe(false);
  });

  it('removes what tests left and names each entry', () => {
    const dir = runDir(['stray.txt']);
    mkdirSync(join(dir, 'tolva-repo-a'));
    expect(removeReporting(dir)).toMatch(/left 2 entries[^]*stray\.txt\n {2}tolva-repo-a$/);
    expect(existsSync(dir)).toBe(false);
  });

  it('counts a worker directory by what it holds', () => {
    const dir = runDir([]);
    mkdirSync(join(dir, 'worker-1', 'tolva-1000'), { recursive: true });
    mkdirSync(join(dir, 'worker-2'));
    writeFileSync(join(dir, 'worker-2', 'stray.txt'), '');
    expect(removeReporting(dir)).toMatch(/left 1 entries[^]*worker-2\/stray\.txt$/);
  });

  it('names the files a leftover directory holds', () => {
    const dir = runDir([]);
    mkdirSync(join(dir, 'worker-1', 'tolva-1000', 'run-1'), { recursive: true });
    writeFileSync(join(dir, 'worker-1', 'tolva-1000', 'run-1', 'owner.json'), '');
    expect(removeReporting(dir)).toMatch(/worker-1\/tolva-1000\n {4}run-1\/owner\.json$/);
  });

  it('lists the first twenty entries and counts the rest', () => {
    const dir = runDir(Array.from({ length: 23 }, (_, i) => `f${String(i).padStart(2, '0')}`));
    expect(removeReporting(dir)).toMatch(/f19\n {2}… and 3 more$/);
  });
});

describe('guardLeftovers', () => {
  it('fails a strict run that left entries', () => {
    expect(() => guardLeftovers(runDir(['stray.txt']), true)).toThrow(/stray\.txt/);
  });

  it('warns about leftovers otherwise', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    guardLeftovers(runDir(['stray.txt']), false);
    expect(warn).toHaveBeenCalledWith(expect.stringMatching(/stray\.txt/));
    warn.mockRestore();
  });

  it('stays quiet when nothing was left, strict or not', () => {
    expect(() => guardLeftovers(runDir([]), true)).not.toThrow();
  });
});
