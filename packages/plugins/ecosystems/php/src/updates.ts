import type { DependencyUpdateReader } from '@tolva/plugin';
import { lockedUpdates } from './composer-lock.ts';
import { packagistUpstream } from './packagist.ts';

/** Composer packages locked in composer.lock, diffed from the dist archives Packagist lists. */
export const composerUpdates: DependencyUpdateReader = {
  ecosystem: 'composer',
  name: 'Packagist',
  read: (file) =>
    /(^|\/)composer\.lock$/.test(file.path)
      ? lockedUpdates(file).filter(({ name }) => name.includes('/'))
      : [],
  references: namespaceReferences,
  ignore: ['**/composer.json'],
  upstream: packagistUpstream,
};

/** Best-effort namespace guesses for `vendor/package`: `use Vendor\`, `use Package\`, `Vendor\Package\`. */
export function namespaceReferences(name: string): string[] {
  const [vendor = '', project = ''] = name.split('/').map(studly);
  return [...new Set([`use ${vendor}\\`, `use ${project}\\`, `${vendor}\\${project}\\`])];
}

function studly(part: string): string {
  return part
    .split(/[-_.]/)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join('');
}
