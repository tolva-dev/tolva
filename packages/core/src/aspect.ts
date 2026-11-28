export const aspects = [
  'functional-suitability',
  'reliability',
  'security',
  'maintainability',
  'performance-efficiency',
  'compatibility',
  'usability',
  'portability',
] as const;

export type Aspect = (typeof aspects)[number];
