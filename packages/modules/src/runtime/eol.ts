export type Runtime = 'node' | 'ruby' | 'python';

/** End-of-life dates by release line, from each project's published schedule. */
const endOfLife: Record<Runtime, Record<string, string>> = {
  node: {
    '12': '2022-04-30',
    '14': '2023-04-30',
    '15': '2021-06-01',
    '16': '2023-09-11',
    '17': '2022-06-01',
    '18': '2025-04-30',
    '19': '2023-06-01',
    '20': '2026-04-30',
    '21': '2024-06-01',
    '22': '2027-04-30',
    '23': '2025-06-01',
    '24': '2028-04-30',
    '25': '2026-06-01',
  },
  ruby: {
    '2.6': '2022-03-31',
    '2.7': '2023-03-31',
    '3.0': '2024-04-23',
    '3.1': '2025-03-26',
    '3.2': '2026-03-31',
    '3.3': '2027-03-31',
    '3.4': '2028-03-31',
  },
  python: {
    '3.6': '2021-12-23',
    '3.7': '2023-06-27',
    '3.8': '2024-10-07',
    '3.9': '2025-10-31',
    '3.10': '2026-10-31',
    '3.11': '2027-10-31',
    '3.12': '2028-10-31',
  },
};

/** The release line of a version string (major for Node, major.minor otherwise), or undefined. */
export function lineOf(runtime: Runtime, version: string): string | undefined {
  const parts = version.replace(/^v/, '').split('.');
  if (!parts.every((part, index) => index > 1 || /^\d+$/.test(part))) return undefined;
  const line = runtime === 'node' ? parts[0] : parts.slice(0, 2).join('.');
  return line && (runtime === 'node' || parts.length > 1) ? line : undefined;
}

export function endOfLifeDate(runtime: Runtime, version: string): string | undefined {
  const line = lineOf(runtime, version);
  return line === undefined ? undefined : endOfLife[runtime][line];
}
