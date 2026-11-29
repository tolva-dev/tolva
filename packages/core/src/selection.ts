import type { Origin } from './change.ts';
import type { DiffFile } from './transition.ts';

export interface ReviewDecision {
  run: boolean;
  reason?: string;
}

export interface SelectionInput {
  origin: Origin;
  files: DiffFile[];
  failedBefore: string[];
}

const documentation = /(^|\/)docs?\/|\.(md|mdx|txt|rst)$|(^|\/)(LICENSE|CHANGELOG|README)[^/]*$/i;
const dependencyManifest =
  /(^|\/)(package\.json|pnpm-lock\.yaml|package-lock\.json|yarn\.lock|Gemfile(\.lock)?|Cargo\.(toml|lock)|go\.(mod|sum)|[\w.-]+\.gradle(\.kts)?|gradle\/libs\.versions\.toml)$/;

export function selectReview({ origin, files, failedBefore }: SelectionInput): ReviewDecision {
  if (failedBefore.length > 0)
    return { run: false, reason: `${failedBefore.join(' and ')} already failed` };
  if (files.length === 0) return { run: false, reason: 'no changes' };
  if (files.every((file) => documentation.test(file.path)))
    return { run: false, reason: 'documentation only' };
  if (origin === 'dependency' && files.every((file) => dependencyManifest.test(file.path))) {
    return { run: false, reason: 'dependency manifests only' };
  }
  return { run: true };
}
