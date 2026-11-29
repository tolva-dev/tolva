import { minorLine, type RuntimeSpec } from '@tolva/plugin';

export const ruby: RuntimeSpec = {
  id: 'ruby',
  files: [{ path: '.ruby-version' }],
  setupKey: 'ruby-version:',
  images: ['ruby', 'cimg/ruby'],
  tools: ['ruby'],
  lineOf: minorLine,
  endOfLife: {
    '2.6': '2022-03-31',
    '2.7': '2023-03-31',
    '3.0': '2024-04-23',
    '3.1': '2025-03-26',
    '3.2': '2026-03-31',
    '3.3': '2027-03-31',
    '3.4': '2028-03-31',
  },
};
