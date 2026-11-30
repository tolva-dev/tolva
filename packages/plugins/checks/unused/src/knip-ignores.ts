import { listed, objectOf, type IgnoreFile } from '@tolva/plugin';

/**
 * knip's JSON configuration, or the `knip` key of a package.json: every `ignore*` list at the top
 * and per workspace, the issue types it excludes, and rules turned off. Only in the mode that reads
 * the repository's configuration (`runRepositoryConfigs: true`); the safe mode uses tolva's own.
 */
export const knipIgnores: IgnoreFile = {
  tool: 'knip',
  optIn: 'runRepositoryConfigs',
  paths: ['knip.json', 'knip.jsonc', '.knip.json', '.knip.jsonc', 'package.json'],
  entries: (content, path) => {
    const parsed = objectOf(JSON.parse(withoutLineComments(content)));
    const config = objectOf(path === 'package.json' ? parsed.knip : parsed);
    const workspaces = Object.entries(objectOf(config.workspaces));
    return [
      ...ignoresOf('', config),
      ...workspaces.flatMap(([name, workspace]) =>
        ignoresOf(`workspaces.${name}.`, objectOf(workspace)),
      ),
    ];
  },
};

function ignoresOf(prefix: string, config: Record<string, unknown>): string[] {
  const off = Object.entries(objectOf(config.rules)).filter(([, level]) => level === 'off');
  return [
    ...Object.entries(config)
      .filter(([key]) => key.startsWith('ignore') || key === 'exclude')
      .flatMap(([key, value]) => listed(`${prefix}${key}`, value)),
    ...off.map(([rule]) => `${prefix}rules.${rule}: off`),
  ];
}

function withoutLineComments(content: string): string {
  return content
    .split('\n')
    .filter((line) => !line.trim().startsWith('//'))
    .join('\n');
}
