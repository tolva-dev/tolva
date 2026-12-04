import type { ModuleRules, Provider, StrictSetting } from '@tolva/plugin';

const toolsVersion = /^\/\/\s*swift-tools-version\s*:\s*(\d+)/;
/** A package-wide language mode list without Swift 6. */
const swift5Package = /swiftLanguage(?:Modes|Versions)\s*:\s*\[(?![^\]]*(?:\.v6|"6))[^\]]*\]/;
/** A target pinned to the Swift 5 (or 4) language mode. */
const swift5Target = /\.swiftLanguage(?:Mode|Version)\(\s*\.v[45]\b/;
const strictFeature = /StrictConcurrency(?!=(?:minimal|targeted))|-strict-concurrency=complete/;

/**
 * Complete concurrency checking in Package.swift: the Swift 6 language mode, which tools version 6
 * selects unless the package or a target pins Swift 5, or the `StrictConcurrency` feature or flag
 * under an older tools version. Without a tools version line it is unknown.
 */
export const swiftConcurrency: Provider<StrictSetting[]> = {
  id: 'swift-concurrency',
  appliesTo: (facts) => facts.languages.includes('swift'),
  async run({ fs }) {
    const text = await fs.read('Package.swift');
    const major = Number(toolsVersion.exec(text ?? '')?.[1] ?? Number.NaN);
    if (!text || Number.isNaN(major) || concurrencyChecked(text, major)) return [];
    return [
      {
        path: 'Package.swift',
        setting: 'strict-concurrency',
        message: 'complete concurrency checking is off',
      },
    ];
  },
};

/** The Swift provider feeds the `types` module's `types/strict-off`. */
export const typesRules: ModuleRules = {
  module: 'types',
  providers: [swiftConcurrency],
  rules: [],
  feeds: ['types/strict-off'],
};

function concurrencyChecked(text: string, major: number): boolean {
  if (major < 6) return strictFeature.test(text);
  return !swift5Package.test(text) && !swift5Target.test(text);
}
