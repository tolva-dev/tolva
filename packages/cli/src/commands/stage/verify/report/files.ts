import type { ChangedFile } from '../change-summary.ts';
import type { ReportInput, Section } from './input.ts';
import { at, type Links } from '../../../../runtime/report/links.ts';
import { more, plural, table } from '../../../../runtime/report/markdown.ts';

const maxPerGroup = 50;

/** Every changed file with its lines, grouped by area when `areas:` is configured. */
export function filesSection(input: ReportInput): Section {
  const { files } = input.change;
  const added = files.reduce((sum, file) => sum + file.added, 0);
  const removed = files.reduce((sum, file) => sum + file.removed, 0);
  const grouped = files.some((file) => file.area !== undefined);
  return {
    status: 'info',
    title: 'Changed files',
    result: `${plural(files.length, 'file')}, +${added} −${removed}`,
    body: grouped ? byArea(input, files) : fileTable(input, files),
  };
}

function byArea(links: Links, files: readonly ChangedFile[]): string[] {
  const groups = [...Map.groupBy(files, (file) => file.area ?? 'other')].sort(([a], [b]) =>
    a.localeCompare(b),
  );
  return groups.flatMap(([area, inArea]) => [
    `**${area}** · ${plural(inArea.length, 'file')}`,
    '',
    ...fileTable(links, inArea),
    '',
  ]);
}

function fileTable(links: Links, files: readonly ChangedFile[]): string[] {
  const rows = files.slice(0, maxPerGroup).map((file) => fileRow(links, file));
  return [
    ...table(['File', 'Added', 'Removed', 'Note'], rows),
    ...more(files.length - maxPerGroup, 'files'),
  ];
}

function fileRow(links: Links, file: ChangedFile): string[] {
  const notes = [file.deleted && 'deleted', file.generated && 'generated', file.test && 'test'];
  return [
    file.deleted ? `\`${file.path}\`` : at(links, file.path),
    `+${file.added}`,
    `−${file.removed}`,
    notes.filter(Boolean).join(', '),
  ];
}
