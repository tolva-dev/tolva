import { majorLine, valueAfter, versionParts, type RuntimeSpec } from '@tolva/plugin';

export const java: RuntimeSpec = {
  id: 'java',
  files: [
    { path: '.java-version' },
    { path: '.sdkmanrc', read: (text) => valueAfter(text, 'java=') },
  ],
  setupKey: 'java-version:',
  images: ['eclipse-temurin', 'openjdk', 'amazoncorretto', 'cimg/openjdk'],
  tools: ['java'],
  lineOf: (version) => (version.startsWith('1.') ? versionParts(version)[1] : majorLine(version)),
  // Feature releases end when the next one ships. LTS lines end when Eclipse Temurin, the
  // vendor-neutral Adoptium build, stops updating them (endoflife.date at f04d47fe).
  endOfLife: {
    '6': '2015-04-30',
    '7': '2015-04-30',
    '8': '2032-12-31',
    '9': '2018-03-20',
    '10': '2018-09-25',
    '11': '2032-01-31',
    '12': '2019-09-17',
    '13': '2020-03-17',
    '14': '2020-09-15',
    '15': '2021-03-16',
    '16': '2021-09-14',
    '17': '2029-01-31',
    '18': '2022-09-20',
    '19': '2023-03-21',
    '20': '2023-09-19',
    '21': '2031-09-30',
    '22': '2024-09-17',
    '23': '2025-03-18',
    '24': '2025-09-16',
    '25': '2033-09-30',
    '26': '2026-09-15',
  },
};
