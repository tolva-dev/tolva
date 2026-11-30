import type { Provider } from '@tolva/plugin';

export interface TsconfigFacts {
  path: string;
  /** false when strict is off or unset and no base config could turn it on; undefined when unknown. */
  strict: boolean | undefined;
}

/** Reads strict from tsconfig.json without a JSON5 parser: tsconfig allows comments and trailing commas. */
export const tsconfig: Provider<TsconfigFacts | undefined> = {
  id: 'tsconfig',
  async run({ fs }) {
    const candidates = ['tsconfig.json', 'tsconfig.base.json'];
    const texts = await Promise.all(candidates.map((path) => fs.read(path)));
    const index = texts.findIndex((text) => text !== undefined);
    const path = candidates[index];
    if (!path) return undefined;
    const compact = withoutComments(texts[index] ?? '').replaceAll(/\s+/g, '');
    if (compact.includes('"strict":true')) return { path, strict: true };
    if (compact.includes('"strict":false')) return { path, strict: false };
    return { path, strict: compact.includes('"extends":') ? undefined : false };
  },
};

function withoutComments(text: string): string {
  return text
    .split('\n')
    .map((line) => {
      const index = line.indexOf('//');
      return index !== -1 && !line.slice(0, index).includes('"http') ? line.slice(0, index) : line;
    })
    .join('\n');
}
