/** One language runtime: where repositories pin it, how to read a release line, and when lines end. */
export interface RuntimeSpec {
  id: string;
  /** Files that hold only a version, or a reader that finds it in the file. */
  files: { path: string; read?: (text: string) => string | undefined }[];
  /** The setup action input, as in `node-version:`. */
  setupKey: string;
  /** Container images by name; the tag carries the version. */
  images: string[];
  /** Names in .tool-versions. */
  tools: string[];
  lineOf(version: string): string | undefined;
  /** End-of-life dates by release line; lines missing here are not judged. */
  endOfLife: Record<string, string>;
}

const numeric = (version: string) => version.replace(/^v/, '').split(/[.\-+_]/);
const major = (version: string) =>
  /^\d+$/.test(numeric(version)[0] ?? '') ? numeric(version)[0] : undefined;
const minor = (version: string) => {
  const [a = '', b = ''] = numeric(version);
  return /^\d+$/.test(a) && /^\d+$/.test(b) ? `${a}.${b}` : undefined;
};

export const runtimeSpecs: RuntimeSpec[] = [
  {
    id: 'node',
    files: [{ path: '.nvmrc' }, { path: '.node-version' }],
    setupKey: 'node-version:',
    images: ['node', 'cimg/node'],
    tools: ['nodejs', 'node'],
    lineOf: major,
    endOfLife: {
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
  },
  {
    id: 'python',
    files: [{ path: '.python-version' }],
    setupKey: 'python-version:',
    images: ['python', 'cimg/python'],
    tools: ['python'],
    lineOf: minor,
    endOfLife: {
      '3.6': '2021-12-23',
      '3.7': '2023-06-27',
      '3.8': '2024-10-07',
      '3.9': '2025-10-31',
      '3.10': '2026-10-31',
      '3.11': '2027-10-31',
      '3.12': '2028-10-31',
    },
  },
  {
    id: 'ruby',
    files: [{ path: '.ruby-version' }],
    setupKey: 'ruby-version:',
    images: ['ruby', 'cimg/ruby'],
    tools: ['ruby'],
    lineOf: minor,
    endOfLife: {
      '2.6': '2022-03-31',
      '2.7': '2023-03-31',
      '3.0': '2024-04-23',
      '3.1': '2025-03-26',
      '3.2': '2026-03-31',
      '3.3': '2027-03-31',
      '3.4': '2028-03-31',
    },
  },
  {
    id: 'go',
    files: [
      { path: '.go-version' },
      { path: 'go.mod', read: (text) => lineAfter(text, 'toolchain go') },
    ],
    setupKey: 'go-version:',
    images: ['golang', 'cimg/go'],
    tools: ['golang', 'go'],
    lineOf: minor,
    endOfLife: {
      '1.19': '2023-08-08',
      '1.20': '2024-02-06',
      '1.21': '2024-08-13',
      '1.22': '2025-02-11',
      '1.23': '2025-08-12',
      '1.24': '2026-02-10',
      '1.25': '2026-08-11',
    },
  },
  {
    id: 'java',
    files: [
      { path: '.java-version' },
      { path: '.sdkmanrc', read: (text) => lineAfter(text, 'java=') },
    ],
    setupKey: 'java-version:',
    images: ['eclipse-temurin', 'openjdk', 'amazoncorretto', 'cimg/openjdk'],
    tools: ['java'],
    lineOf: (version) => (version.startsWith('1.') ? numeric(version)[1] : major(version)),
    // Feature releases without long-term support end when the next one ships; LTS support varies by vendor.
    endOfLife: {
      '6': '2015-04-30',
      '7': '2015-04-30',
      '9': '2018-03-20',
      '10': '2018-09-25',
      '12': '2019-09-17',
      '13': '2020-03-17',
      '14': '2020-09-15',
      '15': '2021-03-16',
      '16': '2021-09-14',
      '18': '2022-09-20',
      '19': '2023-03-21',
      '20': '2023-09-19',
      '22': '2024-09-17',
      '23': '2025-03-18',
      '24': '2025-09-16',
      '26': '2026-09-15',
    },
  },
  {
    id: 'php',
    files: [{ path: '.php-version' }],
    setupKey: 'php-version:',
    images: ['php', 'cimg/php'],
    tools: ['php'],
    lineOf: minor,
    endOfLife: {
      '7.2': '2020-11-30',
      '7.3': '2021-12-06',
      '7.4': '2022-11-28',
      '8.0': '2023-11-26',
      '8.1': '2025-12-31',
      '8.2': '2026-12-31',
      '8.3': '2027-12-31',
    },
  },
  {
    id: 'dotnet',
    files: [{ path: 'global.json', read: (text) => globalJsonSdk(text) }],
    setupKey: 'dotnet-version:',
    images: [
      'mcr.microsoft.com/dotnet/sdk',
      'mcr.microsoft.com/dotnet/aspnet',
      'mcr.microsoft.com/dotnet/runtime',
    ],
    tools: ['dotnet', 'dotnet-core'],
    lineOf: minor,
    endOfLife: {
      '3.1': '2022-12-13',
      '5.0': '2022-05-10',
      '6.0': '2024-11-12',
      '7.0': '2024-05-14',
      '8.0': '2026-11-10',
      '9.0': '2026-11-10',
      '10.0': '2028-11-14',
    },
  },
];

function lineAfter(text: string, prefix: string): string | undefined {
  return text
    .split('\n')
    .map((line) => line.trim())
    .find((line) => line.startsWith(prefix))
    ?.slice(prefix.length)
    .trim();
}

function globalJsonSdk(text: string): string | undefined {
  try {
    const version = (JSON.parse(text) as { sdk?: { version?: unknown } }).sdk?.version;
    return typeof version === 'string' ? version : undefined;
  } catch {
    return undefined;
  }
}
