import { posix } from 'node:path';
import type { FileSystem } from '@tolva/plugin';

/** The `src/lib.rs` of every crate that can be published (no `publish = false`). */
export async function crateEntries(fs: FileSystem): Promise<string[]> {
  const manifests = await fs.glob('**/Cargo.toml');
  const texts = await Promise.all(manifests.map((path) => fs.read(path)));
  return manifests
    .filter((_, index) => published(texts[index] ?? ''))
    .map((path) => posix.join(posix.dirname(path), 'src/lib.rs'));
}

function published(text: string): boolean {
  return /^\[package\]/m.test(text) && !/^\s*publish\s*=\s*false\b/m.test(text);
}
