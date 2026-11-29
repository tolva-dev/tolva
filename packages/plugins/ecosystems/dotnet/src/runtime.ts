import { minorLine, type RuntimeSpec } from '@tolva/plugin';

export const dotnet: RuntimeSpec = {
  id: 'dotnet',
  files: [{ path: 'global.json', read: (text) => globalJsonSdk(text) }],
  setupKey: 'dotnet-version:',
  images: [
    'mcr.microsoft.com/dotnet/sdk',
    'mcr.microsoft.com/dotnet/aspnet',
    'mcr.microsoft.com/dotnet/runtime',
  ],
  tools: ['dotnet', 'dotnet-core'],
  lineOf: minorLine,
  endOfLife: {
    '3.1': '2022-12-13',
    '5.0': '2022-05-10',
    '6.0': '2024-11-12',
    '7.0': '2024-05-14',
    '8.0': '2026-11-10',
    '9.0': '2026-11-10',
    '10.0': '2028-11-14',
  },
};

function globalJsonSdk(text: string): string | undefined {
  try {
    const version = (JSON.parse(text) as { sdk?: { version?: unknown } }).sdk?.version;
    return typeof version === 'string' ? version : undefined;
  } catch {
    return undefined;
  }
}
