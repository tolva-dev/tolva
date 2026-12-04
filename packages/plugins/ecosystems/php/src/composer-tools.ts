import type { FileSystem } from '@tolva/plugin';

/** The packages the root composer.json requires, in `require` and `require-dev`. */
export async function composerRequires(fs: FileSystem): Promise<string[]> {
  const manifest = parsed((await fs.read('composer.json')) ?? '');
  return ['require', 'require-dev'].flatMap((field) => Object.keys(manifest?.[field] ?? {}));
}

function parsed(text: string): Record<string, Record<string, unknown> | undefined> | undefined {
  try {
    const manifest: unknown = JSON.parse(text);
    return typeof manifest === 'object' && manifest !== null ? (manifest as never) : undefined;
  } catch {
    return undefined;
  }
}
