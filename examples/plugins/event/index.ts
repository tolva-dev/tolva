// An event kind: a run log kind the plugin owns, named `<plugin>:<kind>`, with the schema its
// payload must match. Any object with `parse` that throws on a bad payload works; a zod schema does.
import { definePlugin, type EventKindSpec } from '@tolva/plugin';

interface ScanPayload {
  files: number;
  missing: number;
}

function parseScan(value: unknown): ScanPayload {
  const { files, missing } = (value ?? {}) as Partial<ScanPayload>;
  if (!Number.isInteger(files) || !Number.isInteger(missing))
    throw new Error('license-header:scan needs integer files and missing');
  return { files: files as number, missing: missing as number };
}

export const scanned: EventKindSpec = {
  id: 'license-header:scan',
  version: 1,
  payload: { parse: parseScan },
};

export default definePlugin({ name: 'tolva-plugin-license-header-events', events: [scanned] });
