import { minorLine, type RuntimeSpec } from '@tolva/plugin';

/** Swift publishes no end-of-life dates, so its versions are read but no line is judged. */
export const swift: RuntimeSpec = {
  id: 'swift',
  files: [{ path: '.swift-version' }],
  setupKey: 'swift-version:',
  images: ['swift'],
  tools: ['swift'],
  lineOf: minorLine,
  endOfLife: {},
};
