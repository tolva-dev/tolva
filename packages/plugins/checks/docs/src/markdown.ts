import { posix } from 'node:path';
import type { FileSystem, Provider } from '@tolva/core';
import { isGenerated } from '@tolva/plugin';

export interface MarkdownLink {
  path: string;
  line: number;
  target: string;
  /** The repository path the link points to, without anchor or query. */
  resolved: string;
  exists: boolean;
}

export interface MarkdownFacts {
  links: MarkdownLink[];
  readme: { path: string; headings: string[] } | undefined;
}

const external = ['http:', 'https:', 'mailto:', 'tel:', 'data:', '#', '/', '<', '{'];

export const markdown: Provider<MarkdownFacts> = {
  id: 'markdown',
  async run({ fs, ecosystems }) {
    const paths = (await fs.glob('**/*.md')).filter(
      (path) => !isGenerated(path, ecosystems) && !path.endsWith('CHANGELOG.md'),
    );
    const texts = await Promise.all(paths.map((path) => fs.read(path)));
    const found = paths.flatMap((path, index) => linksIn(path, texts[index] ?? ''));
    const exists = await Promise.all(found.map((link) => existing(fs, link.resolved)));
    const links = found.map((link, index) => ({ ...link, exists: exists[index] ?? false }));
    const readmeIndex = paths.findIndex((path) => /^readme\.md$/i.test(path));
    const readme =
      readmeIndex === -1
        ? undefined
        : { path: paths[readmeIndex] ?? '', headings: headingsIn(texts[readmeIndex] ?? '') };
    return { links, readme };
  },
};

/** Reads instead of globbing, since globs skip dot directories such as .github. */
async function existing(fs: FileSystem, path: string): Promise<boolean> {
  if ((await fs.read(path)) !== undefined) return true;
  return (await fs.glob(`${path}/**`)).length > 0;
}

function linksIn(path: string, text: string): Omit<MarkdownLink, 'exists'>[] {
  let fenced = false;
  return text.split('\n').flatMap((line, index) => {
    if (line.trimStart().startsWith('```')) fenced = !fenced;
    if (fenced) return [];
    return targetsIn(line)
      .filter((target) => !external.some((prefix) => target.startsWith(prefix)))
      .map((target) => {
        const resolved = posix.normalize(
          posix.join(posix.dirname(path), decodeURI(target.split('#')[0]?.split('?')[0] ?? '')),
        );
        return { path, line: index + 1, target, resolved };
      });
  });
}

/** Inline link and image targets: the text between "](" and the next ")" or space. */
function targetsIn(line: string): string[] {
  return line
    .split('](')
    .slice(1)
    .map((rest) =>
      rest.slice(
        0,
        Math.min(
          ...[rest.indexOf(')'), rest.indexOf(' ')].map((i) => (i === -1 ? rest.length : i)),
        ),
      ),
    );
}

function headingsIn(text: string): string[] {
  return text
    .split('\n')
    .filter((line) => line.startsWith('#'))
    .map((line) => line.replace(/^#+/, '').trim().toLowerCase());
}
