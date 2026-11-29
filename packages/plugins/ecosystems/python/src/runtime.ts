import { minorLine, type RuntimeSpec } from '@tolva/plugin';

export const python: RuntimeSpec = {
  id: 'python',
  files: [{ path: '.python-version' }],
  setupKey: 'python-version:',
  images: ['python', 'cimg/python'],
  tools: ['python'],
  lineOf: minorLine,
  endOfLife: {
    '3.6': '2021-12-23',
    '3.7': '2023-06-27',
    '3.8': '2024-10-07',
    '3.9': '2025-10-31',
    '3.10': '2026-10-31',
    '3.11': '2027-10-31',
    '3.12': '2028-10-31',
  },
};
