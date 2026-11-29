import type { FileSystem } from '@tolva/plugin';

/** ESLint settings kept in the root package.json under `eslintConfig`. */
export async function eslintInPackageJson(fs: FileSystem): Promise<boolean> {
  const manifest = parsed((await fs.read('package.json')) ?? '');
  return manifest !== undefined && 'eslintConfig' in manifest;
}

function parsed(text: string): object | undefined {
  try {
    const manifest: unknown = JSON.parse(text);
    return typeof manifest === 'object' && manifest !== null ? manifest : undefined;
  } catch {
    return undefined;
  }
}
