import { listed, objectOf, type IgnoreFile } from '@tolva/plugin';
import { parse } from 'yaml';

/** `.github/actionlint.yaml`: the error patterns it ignores under each path glob. */
export const actionlintIgnores: IgnoreFile = {
  tool: 'actionlint',
  paths: ['.github/actionlint.yaml', '.github/actionlint.yml'],
  entries: (content) =>
    Object.entries(objectOf(objectOf(parse(content)).paths)).flatMap(([glob, settings]) =>
      listed(`paths.${glob}.ignore`, objectOf(settings).ignore),
    ),
};

/** `zizmor.yml`: the locations each audit ignores and the audits it disables. */
export const zizmorIgnores: IgnoreFile = {
  tool: 'zizmor',
  paths: ['zizmor.yml', 'zizmor.yaml', '.github/zizmor.yml', '.github/zizmor.yaml'],
  entries: (content) =>
    Object.entries(objectOf(objectOf(parse(content)).rules)).flatMap(([rule, settings]) => {
      const { ignore, disable } = objectOf(settings);
      return [
        ...listed(`rules.${rule}.ignore`, ignore),
        ...(disable === true ? [`rules.${rule}.disable`] : []),
      ];
    }),
};
