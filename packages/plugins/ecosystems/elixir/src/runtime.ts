import { majorLine, minorLine, type RuntimeSpec } from '@tolva/plugin';

/** Elixir lines end security support when the fifth newer minor ships (endoflife.date at f04d47fe). */
export const elixirRuntime: RuntimeSpec = {
  id: 'elixir',
  files: [],
  setupKey: 'elixir-version:',
  images: ['elixir', 'hexpm/elixir'],
  tools: ['elixir'],
  lineOf: minorLine,
  endOfLife: {
    '1.5': '2020-01-27',
    '1.6': '2020-10-06',
    '1.7': '2021-05-19',
    '1.8': '2021-12-03',
    '1.9': '2022-09-01',
    '1.10': '2023-06-19',
    '1.11': '2023-12-22',
    '1.12': '2024-06-12',
    '1.13': '2024-12-19',
    '1.14': '2025-10-16',
    '1.15': '2026-06-03',
  },
};

/** Erlang/OTP keeps the three newest major releases supported (endoflife.date at f04d47fe). */
export const erlangRuntime: RuntimeSpec = {
  id: 'erlang',
  files: [],
  setupKey: 'otp-version:',
  images: ['erlang', 'hexpm/erlang'],
  tools: ['erlang'],
  lineOf: (version) => majorLine(version.replace(/^OTP-/i, '')),
  endOfLife: {
    '17': '2018-10-11',
    '18': '2018-11-09',
    '19': '2019-06-21',
    '20': '2020-06-21',
    '21': '2021-06-19',
    '22': '2024-03-18',
    '23': '2024-03-14',
    '24': '2024-05-10',
    '25': '2025-05-17',
    '26': '2026-05-26',
    '27': '2027-05-20',
    '28': '2028-05-20',
    '29': '2029-05-11',
  },
};
