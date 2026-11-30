import { describe, expect, it } from 'vitest';
import { osvScannerTool, parseOsvJson, scoreSeverity } from './osv.ts';
import { compareVersions, fixedAbove, withinRange } from './versions.ts';
import { remediesOf } from './updates.ts';

const record = (id: string, severity?: string, fixed: string[] = []) => ({
  id,
  summary: `${id} summary`,
  ...(severity && { database_specific: { severity } }),
  affected: [
    { package: { name: 'left-pad' }, ranges: [{ events: fixed.map((f) => ({ fixed: f })) }] },
  ],
});

const scan = (group: object, records: object[]) =>
  JSON.stringify({
    results: [
      {
        source: { path: 'package-lock.json', type: 'lockfile' },
        packages: [
          {
            package: { name: 'left-pad', version: '1.1.0', ecosystem: 'npm' },
            groups: [group],
            vulnerabilities: records,
          },
        ],
      },
    ],
  });

describe('parseOsvJson', () => {
  it('merges an advisory group into one vulnerability with its ids, aliases, and fixes', () => {
    const text = scan(
      { ids: ['RUSTSEC-1', 'GHSA-1'], aliases: ['CVE-1', 'GHSA-1'], max_severity: '6.5' },
      [record('RUSTSEC-1', undefined, ['1.3.0', '0.9.1']), record('GHSA-1', 'HIGH', ['1.3.0'])],
    );
    expect(parseOsvJson(text)).toEqual([
      {
        lockfile: 'package-lock.json',
        ecosystem: 'npm',
        name: 'left-pad',
        version: '1.1.0',
        id: 'GHSA-1',
        aliases: ['RUSTSEC-1', 'CVE-1'],
        summary: 'RUSTSEC-1 summary',
        severity: 'medium',
        cvss: 6.5,
        fixed: ['0.9.1', '1.3.0'],
      },
    ]);
  });

  it.each([
    [[record('A', 'CRITICAL')], 'high'],
    [[record('A', 'moderate'), record('B', 'LOW')], 'medium'],
    [[record('A', 'LOW')], 'low'],
    [[record('A')], 'medium'],
  ])('falls back to the database severity labels %#', (records, severity) => {
    const [found] = parseOsvJson(
      scan({ ids: records.map((r) => r.id), max_severity: '' }, records),
    );
    expect(found?.severity).toBe(severity);
    expect(found).not.toHaveProperty('cvss');
  });

  it('reads a scan without results', () => {
    expect(parseOsvJson('{"results":[]}')).toEqual([]);
  });
});

describe('versions', () => {
  it.each([
    [9.8, 'high'],
    [7, 'high'],
    [5.3, 'medium'],
    [2.1, 'low'],
  ])('CVSS %f is %s', (score, severity) => {
    expect(scoreSeverity(score)).toBe(severity);
  });

  it.each([
    ['1.10.0', '1.9.2', 1],
    ['1.0.0', '1.0.0-rc.1', 1],
    ['v2.0.0', '2.0', 0],
    ['1.0.0-alpha.2', '1.0.0-alpha.10', -1],
  ])('compares %s with %s', (a, b, order) => {
    expect(compareVersions(a, b)).toBe(order);
  });

  it.each([
    ['4.17.20', ['0.2.4', '4.17.21', '4.18.0'], '4.17.21'],
    ['4.18.0', ['4.17.21'], undefined],
  ])('the fix above %s in %o is %s', (version, fixed, found) => {
    expect(fixedAbove(version, fixed)).toBe(found);
  });

  it.each([
    ['4.17.20', '4.18.0', true],
    ['4.17.20', '5.0.0', false],
    ['0.6.3', '0.6.14', true],
    ['0.6.3', '0.7.0', false],
    ['0.0.3', '0.0.4', false],
  ])('%s to %s stays within range: %s', (version, target, within) => {
    expect(withinRange(version, target)).toBe(within);
  });
});

describe('remediesOf', () => {
  const vulnerability = (id: string, fixed: string[]) => ({
    lockfile: 'Cargo.lock',
    ecosystem: 'crates.io',
    name: 'time',
    version: '0.1.40',
    id,
    aliases: [],
    summary: '',
    severity: 'high' as const,
    fixed,
  });

  it('updates only to in-range fixes, the newest of them for every advisory of the package', () => {
    const remedies = remediesOf([
      vulnerability('A', ['0.1.43']),
      vulnerability('B', ['0.1.45']),
      vulnerability('C', ['0.2.23']),
      vulnerability('D', []),
    ]);
    expect(remedies).toEqual([
      { fixedIn: '0.1.43', updateTo: '0.1.45' },
      { fixedIn: '0.1.45', updateTo: '0.1.45' },
      { fixedIn: '0.2.23' },
      {},
    ]);
  });
});

describe('osvScannerTool', () => {
  it('reuses a cached scan for a day at most, since advisories change without the tree', () => {
    expect(osvScannerTool.cacheTtlMs).toBe(24 * 60 * 60_000);
  });
});
