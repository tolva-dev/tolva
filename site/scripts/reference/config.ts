import type { ZodType } from 'zod';
import { ownerConfig, repoConfig } from '../../../packages/cli/src/runtime/config/config.ts';
import { code, orDash, sentence, table, type Page } from './markdown.ts';
import { keyRows, type KeyRow } from './schema.ts';

export function repoConfigPage(): Page {
  return configPage(repoConfig, {
    file: 'repository-config.md',
    title: 'Repository configuration',
    description: 'Every key of .tolva/config.yml in a repository.',
    order: 2,
    intro: 'The repository configuration lives in `.tolva/config.yml` at the repository root.',
  });
}

export function ownerConfigPage(): Page {
  return configPage(ownerConfig, {
    file: 'owner-config.md',
    title: 'Owner configuration',
    description: 'Every key of the owner configuration on the machine that runs tolva.',
    order: 3,
    intro:
      'The owner configuration lives in `$TOLVA_CONFIG`, else `$XDG_CONFIG_HOME/tolva/config.yml`, else `~/.config/tolva/config.yml`.',
  });
}

interface ConfigPage extends Omit<Page, 'body'> {
  intro: string;
}

function configPage(schema: ZodType, { intro, ...page }: ConfigPage): Page {
  const rows = keyRows(schema);
  const withDefault = rows.some((row) => row.default !== undefined);
  const header = ['Key', 'Type', ...(withDefault ? ['Default'] : []), 'Description'];
  const cells = rows.map((row) => rowCells(row, withDefault));
  const legend =
    'Every key is optional unless its type says *required*. `<name>` stands for any key and `[]` for each item of a list.';
  return { ...page, body: [intro, '', legend, '', table(header, cells), ''] };
}

function rowCells(row: KeyRow, withDefault: boolean): string[] {
  const type = `${code(row.type)}${row.required ? ' *required*' : ''}`;
  const description = row.description ? sentence(row.description) : undefined;
  const fallback = withDefault ? [orDash(row.default && code(row.default))] : [];
  return [code(row.key), type, ...fallback, orDash(description)];
}
