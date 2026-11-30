import type { LabelSpec } from '@tolva/forge';
import type { Request } from './client.ts';

/** Creates each label; GitHub answers 422 for one the repository already has, which is kept. */
export async function ensureLabels(request: Request, labels: readonly LabelSpec[]): Promise<void> {
  await Promise.all(labels.map((label) => createLabel(request, label)));
}

async function createLabel(request: Request, label: LabelSpec): Promise<void> {
  await request('POST', '/labels', label).catch((error: unknown) => {
    if (!String(error).includes(' 422 ')) throw error;
  });
}
