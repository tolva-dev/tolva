import type { ModuleRules, Provider, StrictSetting } from '@tolva/plugin';

const path = 'analysis_options.yaml';
const modes = ['strict-casts', 'strict-inference', 'strict-raw-types'];
/** Included option sets known to leave the strict modes off. */
const laxIncludes = /^package:(?:lints|flutter_lints)\//;

/**
 * The analyzer's strict language modes in the root analysis_options.yaml, each `true` under
 * `analyzer: language:`; unknown when it includes options other than the lints packages' sets.
 */
export const dartStrictModes: Provider<StrictSetting[]> = {
  id: 'dart-strict-modes',
  appliesTo: (facts) => facts.languages.includes('dart'),
  async run({ fs }) {
    const text = await fs.read(path);
    if (text === undefined || !includes(text).every((each) => laxIncludes.test(each))) return [];
    return modes
      .filter((mode) => !new RegExp(String.raw`^[ \t]+${mode}:[ \t]*true\b`, 'm').test(text))
      .map((mode) => ({
        path,
        line: lineOf(text, mode),
        setting: mode,
        message: `${mode} is off`,
      }));
  },
};

/** The Dart provider feeds the `types` module's `types/strict-off`. */
export const typesRules: ModuleRules = {
  module: 'types',
  providers: [dartStrictModes],
  rules: [],
  feeds: ['types/strict-off'],
};

/** The `include:` value, or the items of an `include:` list. */
function includes(text: string): string[] {
  const block = /^include:[ \t]*(\S*)[ \t]*(?:\n|$)((?:[ \t]+-[ \t]*\S+[ \t]*(?:\n|$))*)/m.exec(
    text,
  );
  if (!block) return [];
  const items = (block[2] ?? '').split('\n').map((line) => line.replace(/^\s*-\s*/, '').trim());
  return [block[1] ?? '', ...items].filter((item) => item !== '').map(unquoted);
}

function unquoted(value: string): string {
  return value.replace(/^["']|["']$/g, '');
}

/** The line that sets the mode, or the first. */
function lineOf(text: string, mode: string): number {
  const index = text.search(new RegExp(String.raw`^[ \t]+${mode}:`, 'm'));
  return index === -1 ? 1 : text.slice(0, index).split('\n').length;
}
