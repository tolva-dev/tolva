import type { BlameLine, Ecosystem, FileSystem, Provider } from '@tolva/core';
import { isGenerated } from '@tolva/plugin';
import {
  markersOf,
  mayHoldNote,
  noteIn,
  type Markers,
  type MarkersOf,
  type Note,
} from './comments.ts';

export interface AgedNote extends Note {
  path: string;
  line: number;
  ageDays: number;
}

const maxBytes = 1_000_000;
const day = 86_400;
const docs = /(?:^|\/)docs?\/|\.(?:md|mdx|markdown|rst|adoc|txt)$/i;
const vendored = /(?:^|\/)(?:third[_-]party|node_modules|vendors?)\//;

/** TODO, FIXME, XXX, and HACK notes in comments, aged by when their line last changed. */
export function agedNotesProvider(now: () => number = Date.now): Provider<AgedNote[]> {
  return {
    id: 'aged-notes',
    async run({ fs, ecosystems }) {
      if (!fs.blame) return [];
      const markers = markersOf(ecosystems);
      const found = await Promise.all(
        ['**/*', '**/.*', '.*/**/*'].map((pattern) => fs.glob(pattern)),
      );
      const paths = [...new Set(found.flat())].filter((path) => scanned(path, markers, ecosystems));
      const notes = await Promise.all(
        paths.map((path) => agedIn(fs, path, markers(path) as Markers, now() / 1000)),
      );
      return notes.flat();
    },
  };
}

export const agedNotes = agedNotesProvider();

function scanned(path: string, markers: MarkersOf, ecosystems: readonly Ecosystem[]): boolean {
  return (
    !isGenerated(path, ecosystems) && !vendored.test(path) && !docs.test(path) && !!markers(path)
  );
}

async function agedIn(
  fs: FileSystem,
  path: string,
  markers: Markers,
  now: number,
): Promise<AgedNote[]> {
  const text = await fs.read(path);
  if (text === undefined || text.length > maxBytes || text.includes('\u0000')) return [];
  const notes = notesIn(text, markers);
  if (notes.length === 0) return [];
  const times = new Map((await fs.blame?.(path))?.map((b: BlameLine) => [b.line, b.time]));
  return notes.flatMap((note) => {
    const time = times.get(note.line);
    return time === undefined
      ? []
      : [{ ...note, path, ageDays: Math.max(0, Math.floor((now - time) / day)) }];
  });
}

function notesIn(text: string, markers: Markers): (Note & { line: number })[] {
  if (!mayHoldNote(text)) return [];
  return text.split('\n').flatMap((line, index) => {
    const note = mayHoldNote(line) ? noteIn(line, markers) : undefined;
    return note ? [{ ...note, line: index + 1 }] : [];
  });
}
