import { eventPayloads, eventVersions, runLogSchema, type EventKind } from '@tolva/core';
import type { ZodType } from 'zod';
import { code, orDash, sentence, table, type Page } from './markdown.ts';
import { keyRows, typeOf, type KeyRow } from './schema.ts';

export function eventsPage(): Page {
  const kinds = (Object.keys(eventPayloads) as EventKind[]).sort();
  return {
    file: 'run-log-events.md',
    title: 'Run log events',
    description: 'The event kinds tolva records in the run log and their payload fields.',
    order: 6,
    body: [
      `Every event shares one envelope (schema ${code(runLogSchema)}): \`id\`, \`run\`, \`at\`, \`repo\`, \`subject\`, \`version\`, \`kind\`, \`v\`, and \`payload\`. A plugin registers its own kinds as \`<plugin>:<kind>\`. The payload fields of each built-in kind follow.`,
      '',
      ...kinds.flatMap(kindSection),
    ],
  };
}

function kindSection(kind: EventKind): string[] {
  const payload: ZodType = eventPayloads[kind];
  return [`## ${kind}`, '', `Version ${eventVersions[kind]}.`, '', fieldsOf(payload), ''];
}

function fieldsOf(payload: ZodType): string {
  const rows = keyRows(payload).filter((row) => !/[.[]/.test(row.key));
  if (rows.length === 0) return `Payload: ${code(typeOf(payload))}.`;
  const described = rows.some((row) => row.description);
  const header = ['Field', 'Type', 'Required', ...(described ? ['Description'] : [])];
  return table(
    header,
    rows.map((row) => fieldCells(row, described)),
  );
}

function fieldCells(row: KeyRow, described: boolean): string[] {
  const description = orDash(row.description && sentence(row.description));
  return [
    code(row.key),
    code(row.type),
    row.required ? 'yes' : 'no',
    ...(described ? [description] : []),
  ];
}
