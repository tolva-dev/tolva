import { listed, objectOf, type IgnoreFile } from '@tolva/plugin';
import { parse } from 'yaml';

/** `.hadolint.yaml`: its `ignored` rules, the registries it trusts, and rules lowered to `info` or `style`. */
export const hadolintIgnores: IgnoreFile = {
  tool: 'hadolint',
  paths: ['.hadolint.yaml', '.hadolint.yml'],
  entries: (content) => {
    const config = objectOf(parse(content));
    const override = objectOf(config.override);
    return [
      ...listed('ignored', config.ignored),
      ...listed('trustedRegistries', config.trustedRegistries),
      ...['info', 'style'].flatMap((level) => listed(`override.${level}`, override[level])),
    ];
  },
};
