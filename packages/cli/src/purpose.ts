import { parsePurpose, type FileSystem, type Purpose } from '@tolva/core';

export const purposePath = '.tolva/purpose.md';

export async function loadPurpose(fs: FileSystem): Promise<Purpose | undefined> {
  const text = await fs.read(purposePath);
  return text === undefined ? undefined : parsePurpose(text);
}
