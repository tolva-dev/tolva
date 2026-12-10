import type { LabelSpec, ThreadKind } from '@tolva/forge';
import type { Request } from './client.ts';
import type { Subjects } from './subjects.ts';

/** Labels on issues and merge requests; GitLab creates a label it does not have when one is added. */
export function labels(request: Request, subjects: Subjects) {
  const edit = async (number: number, change: Record<string, string>, named?: ThreadKind) => {
    await request('PUT', await subjects.pathOf(number, named), change);
  };
  return {
    addLabels: (number: number, names: string[], named?: ThreadKind) =>
      edit(number, { add_labels: names.join(',') }, named),
    removeLabel: (number: number, name: string, named?: ThreadKind) =>
      edit(number, { remove_labels: name }, named),
    ensureLabels: async (specs: readonly LabelSpec[]) => {
      await Promise.all(specs.map((spec) => createLabel(request, spec)));
    },
  };
}

/** Creates the label; GitLab answers 409 for one the project already has, which is kept. */
async function createLabel(request: Request, { name, color, description }: LabelSpec) {
  await request('POST', '/labels', { name, color: `#${color}`, description }).catch(
    (error: unknown) => {
      if (!String(error).includes(' 409 ')) throw error;
    },
  );
}
