import type { FileSystem, ModuleRules, Provider, StrictSetting } from '@tolva/plugin';
import { composerRequires } from './composer-tools.ts';
import { phpCheckerPackages } from './linters.ts';

const phpstanConfigs = ['phpstan.neon', 'phpstan.neon.dist', 'phpstan.dist.neon'];
const psalmConfigs = ['psalm.xml', 'psalm.xml.dist'];
/** The lenient half of each scale: PHPStan levels 0 to 4 of 0 to 10, Psalm levels 5 to 8 of 1 to 8. */
const phpstanStrictFrom = 5;
const psalmStrictTo = 4;

/**
 * The root PHPStan `level` or Psalm `errorLevel` in the lenient half of its scale, or neither
 * checker configured nor required; a missing level, or one from parameters or includes, is unknown.
 */
export const phpCheckerLevel: Provider<StrictSetting[]> = {
  id: 'php-checker-level',
  appliesTo: (facts) => facts.languages.includes('php'),
  async run({ fs }) {
    const phpstan = await firstOf(fs, phpstanConfigs);
    if (phpstan) return phpstanLevel(phpstan);
    const psalm = await firstOf(fs, psalmConfigs);
    if (psalm) return psalmLevel(psalm);
    const required = await composerRequires(fs);
    return required.some((name) => phpCheckerPackages.includes(name)) ? [] : [noChecker];
  },
};

const noChecker: StrictSetting = {
  path: 'composer.json',
  setting: 'type-checker',
  message: 'no static type checker (PHPStan or Psalm) is configured',
};

/** The PHP provider feeds the `types` module's `types/strict-off`. */
export const typesRules: ModuleRules = {
  module: 'types',
  providers: [phpCheckerLevel],
  rules: [],
  feeds: ['types/strict-off'],
};

interface Config {
  path: string;
  text: string;
}

function phpstanLevel({ path, text }: Config): StrictSetting[] {
  const match = /^[ \t]*level:[ \t]*(\d+)\b/m.exec(text);
  if (!match || Number(match[1]) >= phpstanStrictFrom) return [];
  const message = `PHPStan level ${match[1]} is below ${phpstanStrictFrom}`;
  return [{ path, line: lineAt(text, match.index), setting: 'level', message }];
}

function psalmLevel({ path, text }: Config): StrictSetting[] {
  const match = /\berrorLevel="(\d+)"/.exec(text);
  if (!match || Number(match[1]) <= psalmStrictTo) return [];
  const message = `Psalm errorLevel ${match[1]} is above ${psalmStrictTo}`;
  return [{ path, line: lineAt(text, match.index), setting: 'errorLevel', message }];
}

async function firstOf(fs: FileSystem, paths: string[]): Promise<Config | undefined> {
  const texts = await Promise.all(paths.map((path) => fs.read(path)));
  const index = texts.findIndex((text) => text !== undefined);
  return index === -1 ? undefined : { path: paths[index] ?? '', text: texts[index] ?? '' };
}

function lineAt(text: string, index: number): number {
  return text.slice(0, index).split('\n').length;
}
