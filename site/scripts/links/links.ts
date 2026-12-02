import { dirname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

interface Node {
  type: string;
  url?: string;
  children?: Node[];
}

interface File {
  path?: string;
  history?: string[];
}

const contentRoot = fileURLToPath(new URL('../../src/content/docs/', import.meta.url));

/**
 * A remark plugin that turns relative links between pages, written as `../reference/cli.md#repoinit`
 * so they also resolve on GitHub and in the anchor checker, into the site's routes under `base`.
 */
export function pageLinks(base: string, root: string = contentRoot) {
  return () => (tree: Node, file: File) => {
    const from = file.path ?? file.history?.[0];
    if (from) rewrite(tree, (url) => siteHref(url, from, root, base));
  };
}

/** The route of a relative `.md` link from the page at `from`, or undefined for any other link. */
export function siteHref(
  url: string,
  from: string,
  root: string,
  base: string,
): string | undefined {
  const match = /^([^:#?]+)\.mdx?(#.*)?$/.exec(url);
  if (!match?.[1] || url.startsWith('/')) return undefined;
  const page = relative(root, join(dirname(from), match[1]));
  if (page.startsWith('..')) return undefined;
  return `${route(base, page.split(sep).join('/'))}${match[2] ?? ''}`;
}

function route(base: string, page: string): string {
  const path = page.replace(/(^|\/)index$/, '');
  const prefix = base.replace(/\/$/, '');
  return path ? `${prefix}/${path}/` : `${prefix}/`;
}

function rewrite(node: Node, href: (url: string) => string | undefined): void {
  if ((node.type === 'link' || node.type === 'definition') && node.url) {
    node.url = href(node.url) ?? node.url;
  }
  node.children?.forEach((child) => rewrite(child, href));
}
