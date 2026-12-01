// A work type and the recipe that does it: an agent task, then a deterministic gate. The agent step
// names a task kind; the stage that runs the recipe builds that task's prompt and checks. The gate
// is code: it reads the work's changes through the step context and fails when one is not docs.
import { definePlugin, type Recipe, type StepContext, type WorkType } from '@tolva/plugin';

export const docsFix: WorkType = {
  id: 'docs-only:docs-fix',
  summary: 'A change to documentation alone',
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
