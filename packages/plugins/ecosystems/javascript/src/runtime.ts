import { majorLine, type RuntimeSpec } from '@tolva/plugin';

export const node: RuntimeSpec = {
  id: 'node',
  files: [{ path: '.nvmrc' }, { path: '.node-version' }],
  setupKey: 'node-version:',
  images: ['node', 'cimg/node'],
  tools: ['nodejs', 'node'],
  lineOf: majorLine,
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
};
