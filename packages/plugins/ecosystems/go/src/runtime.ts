import { minorLine, valueAfter, type RuntimeSpec } from '@tolva/plugin';

export const go: RuntimeSpec = {
  id: 'go',
  files: [
    { path: '.go-version' },
    { path: 'go.mod', read: (text) => valueAfter(text, 'toolchain go') },
  ],
  setupKey: 'go-version:',
  images: ['golang', 'cimg/go'],
  tools: ['golang', 'go'],
  lineOf: minorLine,
  endOfLife: {
    '1.19': '2023-08-08',
    '1.20': '2024-02-06',
    '1.21': '2024-08-13',
    '1.22': '2025-02-11',
    '1.23': '2025-08-12',
    '1.24': '2026-02-10',
    '1.25': '2026-08-11',
  },
};
