import { writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { commandsPage } from './reference/commands.ts';
import { ownerConfigPage, repoConfigPage } from './reference/config.ts';
import { eventsPage } from './reference/events.ts';
import { indicatorsPage } from './reference/indicators.ts';
import { renderPage, type Page } from './reference/markdown.ts';
import { modulesPage } from './reference/modules.ts';
import { verbsPage } from './reference/verbs.ts';

const directory = new URL('../src/content/docs/reference/', import.meta.url);

const pages = [
  commandsPage,
  repoConfigPage,
  ownerConfigPage,
  modulesPage,
  indicatorsPage,
  eventsPage,
  verbsPage,
];

await Promise.all(pages.map((page) => write(page())));

async function write(page: Page): Promise<void> {
  await writeFile(fileURLToPath(new URL(page.file, directory)), renderPage(page));
}
