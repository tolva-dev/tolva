// A work type and the recipe that does it: an agent task, then a deterministic gate. The work type's
// rule classifies a work as docs-only from its facts; its guidance is the work-type prompt layer.
// The agent step names a task kind; the stage that runs the recipe builds that task's prompt and
// checks. The gate is code: it reads the work's changes through the step context and fails when
// one is not docs.
import { definePlugin, type Recipe, type StepContext, type WorkType } from '@tolva/plugin';

export const docsFix: WorkType = {
  id: 'docs-only:docs-fix',
  summary: 'A change to documentation alone',
  guidance: 'Change only documentation files; leave the code as it is.',
  rules: [
    {
      id: 'docs-only:docs-files',
      summary: 'Every file the work names or changes is documentation',
      matches: (work) => work.files.length > 0 && work.files.every((file) => file.kind === 'docs'),
    },
  ],
};

export const docsRecipe: Recipe = {
  id: 'docs-only:docs-fix',
  summary: 'Edit the documentation, then require that nothing else changed',
  workTypes: [docsFix.id],
  steps: [
    { id: 'edit', type: 'agent', summary: 'Edit the docs', taskKind: 'implement-plan' },
    {
      id: 'docs-only',
      type: 'deterministic',
      summary: 'Only Markdown files changed',
      run: docsOnly,
    },
  ],
};

async function docsOnly(context: StepContext) {
  const others = (await context.changed()).filter((path) => !path.endsWith('.md'));
  return others.length === 0
    ? { status: 'passed' as const }
    : { status: 'failed' as const, detail: `changes outside the docs: ${others.join(', ')}` };
}

export default definePlugin({
  name: 'tolva-plugin-docs-only',
  workTypes: [docsFix],
  recipes: [docsRecipe],
});
