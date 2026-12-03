import { readdir, readFile, realpath, stat } from 'node:fs/promises';
import { extname, join, sep } from 'node:path';
import { html, link } from './ui/html.ts';
import { table } from './ui/parts.ts';

/** What the server answers for a recording: a file's bytes or a directory's listing. */
export interface Served {
  status: number;
  headers: Record<string, string>;
  body: string | Buffer;
}

const maxBytes = 6 * 1024 * 1024;

/** Text and images open in the browser; anything else downloads, and nothing runs. */
const inline: Record<string, string> = {
  '.txt': 'text/plain; charset=utf-8',
  '.json': 'text/plain; charset=utf-8',
  '.log': 'text/plain; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
};

const fileHeaders = {
  'x-content-type-options': 'nosniff',
  'content-security-policy': "default-src 'none'; sandbox",
  'cache-control': 'no-store',
  'cross-origin-resource-policy': 'same-origin',
};

/**
 * A file or directory under the recordings directory, read-only. A path that leaves it, by `..`,
 * an encoded separator, or a link pointing elsewhere, is not found.
 */
export async function recording(root: string, urlPath: string): Promise<Served> {
  const resolved = await resolvedPath(root, urlPath);
  if (!resolved) return notFound();
  const info = await stat(resolved);
  if (info.isDirectory()) return listing(resolved, urlPath);
  if (!info.isFile() || info.size > maxBytes) return notFound();
  const type = inline[extname(resolved).toLowerCase()];
  const disposition = type ? {} : { 'content-disposition': 'attachment' };
  const headers = {
    ...fileHeaders,
    ...disposition,
    'content-type': type ?? 'application/octet-stream',
  };
  return { status: 200, headers, body: await readFile(resolved) };
}

/** The real path of `urlPath` inside `root`, or undefined when it is not one. */
export async function resolvedPath(root: string, urlPath: string): Promise<string | undefined> {
  const segments = segmentsOf(urlPath);
  if (!segments) return undefined;
  try {
    const base = await realpath(root);
    const target = await realpath(join(base, ...segments));
    return target === base || target.startsWith(base + sep) ? target : undefined;
  } catch {
    return undefined;
  }
}

function segmentsOf(urlPath: string): string[] | undefined {
  try {
    const segments = urlPath.split('/').filter(Boolean).map(decodeURIComponent);
    const bad = segments.some((s) => s === '.' || s === '..' || /[/\\\0]/.test(s));
    return bad ? undefined : segments;
  } catch {
    return undefined;
  }
}

async function listing(directory: string, urlPath: string): Promise<Served> {
  const entries = (await readdir(directory, { withFileTypes: true })).sort((a, b) =>
    a.name.localeCompare(b.name),
  );
  const base = `/recordings/${urlPath.split('/').filter(Boolean).join('/')}`.replace(/\/$/, '');
  const rows = entries.map((entry) => [
    link(
      `${base}/${encodeURIComponent(entry.name)}`,
      entry.isDirectory() ? `${entry.name}/` : entry.name,
    ),
  ]);
  const body = html`<!doctype html>
    <html lang="en" data-theme="dark">
      <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <title>Recording · tolva</title>
        <link rel="stylesheet" href="/assets/app.css" />
      </head>
      <body>
        <main>
          <h1>Recording</h1>
          <p><code>${urlPath}</code></p>
          ${table({ caption: 'Files', head: ['File'], rows, none: 'Empty.' })}
        </main>
      </body>
    </html>`;
  const headers = {
    ...fileHeaders,
    'content-security-policy': "default-src 'none'; style-src 'self'",
    'content-type': 'text/html; charset=utf-8',
  };
  return { status: 200, headers, body: body.html };
}

function notFound(): Served {
  return {
    status: 404,
    headers: { 'content-type': 'text/plain; charset=utf-8' },
    body: 'Not found',
  };
}
