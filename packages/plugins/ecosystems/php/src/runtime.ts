import { minorLine, type RuntimeSpec } from '@tolva/plugin';

export const php: RuntimeSpec = {
  id: 'php',
  files: [{ path: '.php-version' }],
  setupKey: 'php-version:',
  images: ['php', 'cimg/php'],
  tools: ['php'],
  lineOf: minorLine,
  endOfLife: {
    '7.2': '2020-11-30',
    '7.3': '2021-12-06',
    '7.4': '2022-11-28',
    '8.0': '2023-11-26',
    '8.1': '2025-12-31',
    '8.2': '2026-12-31',
    '8.3': '2027-12-31',
  },
};
