import { copyFile, mkdir, writeFile } from 'node:fs/promises';
import type { AstroIntegration } from 'astro';

/** The files of docs/assets/brand served from the site root, so the brand has one source. */
export const servedAssets = [
  'favicon.svg',
  'favicon.ico',
  'apple-touch-icon.png',
  'icon-192.png',
  'icon-512.png',
  'og.png',
] as const;

export const manifestFile = 'site.webmanifest';

const brandDirectory = new URL('../../../docs/assets/brand/', import.meta.url);

/** Copies the served brand files and writes the web manifest into the public directory first. */
export function brandAssets(source: URL = brandDirectory): AstroIntegration {
  return {
    name: 'tolva-brand-assets',
    hooks: {
      'astro:config:setup': async ({ config }) => writeBrandAssets(source, config.publicDir),
    },
  };
}

export async function writeBrandAssets(source: URL, target: URL): Promise<void> {
  await mkdir(target, { recursive: true });
  await Promise.all([
    ...servedAssets.map((file) => copyFile(new URL(file, source), new URL(file, target))),
    writeFile(new URL(manifestFile, target), `${JSON.stringify(webManifest(), null, 2)}\n`),
  ]);
}

/** Icon paths are relative to the manifest, so it works under any base path. */
export function webManifest() {
  return {
    name: 'tolva',
    short_name: 'tolva',
    start_url: '.',
    display: 'standalone',
    background_color: '#070B14',
    theme_color: '#070B14',
    icons: [192, 512].map((size) => ({
      src: `icon-${size}.png`,
      sizes: `${size}x${size}`,
      type: 'image/png',
    })),
  };
}
