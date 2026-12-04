import type { CiRuntime, WorkflowRecipe } from './providers.ts';

/** A recipe whose runtime a CI runs in one of its images, with that image. */
export interface ImagedRecipe {
  recipe: WorkflowRecipe & { runtime: CiRuntime };
  image: string;
}

/** The recipe with the CI's image of its runtime, when the CI has one. */
export function recipeImage(
  recipe: WorkflowRecipe,
  images: Readonly<Record<string, string>>,
): ImagedRecipe | undefined {
  const runtime = recipe.runtime;
  const image = runtime && images[runtime.name];
  return runtime && image ? { recipe: { ...recipe, runtime }, image } : undefined;
}

/** tolva from npm at a pinned release (`<sha> # v1.2.3`), or its major line when unpinned. */
export function tolvaNpx(pin: string | undefined): string {
  const version = /# v(\d+\.\d+\.\d+\S*)/.exec(pin ?? '')?.[1] ?? '0';
  return `npx --yes @tolva/cli@${version}`;
}
