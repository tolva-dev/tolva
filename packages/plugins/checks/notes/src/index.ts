import { outputOf, signalOf, type Module, type Plugin, type Rule } from '@tolva/core';
import { agedNotes, type AgedNote } from './notes.ts';

export { markersOf } from './comments.ts';
export { agedNotesProvider, type AgedNote } from './notes.ts';

const defaultMaxAgeDays = 365;
const issueReference = /#\d+|\b[A-Z][A-Z0-9]+-\d+\b|https?:\/\//;

export const agingNotes: Rule = {
  id: 'notes/aging',
  summary:
    'TODO, FIXME, XXX, and HACK comments older than the age budget (modules.notes.maxAgeDays, default 365)',
  aspect: 'maintainability',
  severity: 'low',
  uses: [agedNotes.id],
  thresholds: [{ key: 'maxAgeDays', default: defaultMaxAgeDays }],
  brief: [
    'This note has been in the code for a long time. Do exactly one of these:',
    'resolve it when the change is small and otherwise behavior-preserving, then remove the note;',
    'if it still describes wanted work that is too large here, replace it with a reference to the issue that tracks it, or propose one as a followup intent and leave the note in place;',
    'if it is obsolete, delete only the comment.',
    'Never delete or disable code just to make a note go away.',
  ].join(' '),
  detect: (input) => {
    const { maxAgeDays, reportOnly } = optionsOf(input.config);
    const notes = outputOf(input, agedNotes).filter(
      (note) => note.ageDays > maxAgeDays && !issueReference.test(note.text),
    );
    return notes.map((note, index) =>
      signalOf(agingNotes, 'notes', {
        target: { kind: 'file', id: note.path },
        location: { path: note.path, startLine: note.line },
        message: `${note.keyword} note is ${note.ageDays} days old${quoted(note.text)}`,
        value: { keyword: note.keyword, ageDays: note.ageDays, maxAgeDays },
        key: [note.path, note.keyword, note.text, String(occurrence(notes, index))],
        fixable: reportOnly || note.text === '' ? 'none' : 'agent',
      }),
    );
  },
};

export const notes: Module = {
  id: 'notes',
  summary: 'Aging TODO, FIXME, XXX, and HACK comments, dated by version control',
  appliesTo: () => true,
  providers: [agedNotes],
  rules: [agingNotes],
};

export const plugin: Plugin = { name: '@tolva/plugin-checks-notes', modules: [notes] };

export default plugin;

function optionsOf(config: unknown): { maxAgeDays: number; reportOnly: boolean } {
  const options = config as { maxAgeDays?: unknown; reportOnly?: unknown } | undefined;
  const max = options?.maxAgeDays;
  return {
    maxAgeDays: typeof max === 'number' && max >= 0 ? max : defaultMaxAgeDays,
    reportOnly: options?.reportOnly === true,
  };
}

function quoted(text: string): string {
  if (text === '') return '';
  return `: "${text.length > 80 ? `${text.slice(0, 79)}…` : text}"`;
}

/** How many earlier notes in the same file say the same thing, so repeated notes stay distinct. */
function occurrence(notes: AgedNote[], index: number): number {
  const note = notes[index];
  return notes
    .slice(0, index)
    .filter((n) => n.path === note?.path && n.keyword === note.keyword && n.text === note.text)
    .length;
}
