import {
  blobUpdates,
  lineEntries,
  pairedUpdates,
  type ChangedLines,
  type DependencyUpdateReader,
} from '@tolva/plugin';
import { hexUpstream } from './hex.ts';

/** `"key": {:hex, :package, "version", ...}` on hex.pm itself, not a private organization. */
const publicHex = /^\s*"[^"]+": \{:hex, :(\w+), "([^"]+)"(?!.*"hexpm:)/;

/** Hex packages locked in mix.lock, diffed from the tarballs hex.pm publishes. */
export const mixUpdates: DependencyUpdateReader = {
  ecosystem: 'mix',
  name: 'hex.pm',
  read: (file) => (/(^|\/)mix\.lock$/.test(file.path) ? lockedUpdates(file) : []),
  references: moduleReferences,
  ignore: ['**/mix.exs'],
  upstream: hexUpstream,
};

/** Best-effort module guesses: `phoenix_live_view` → `PhoenixLiveView.`, `Phoenix.LiveView`; Erlang `:cowboy`. */
export function moduleReferences(name: string): string[] {
  const [first = '', ...rest] = name.split('_').map(capitalized);
  const dotted = rest.length > 0 ? [`${first}.${rest.join('')}`] : [];
  return [`${first}${rest.join('')}.`, ...dotted, `:${name}`];
}

function capitalized(word: string): string {
  return word.charAt(0).toUpperCase() + word.slice(1);
}

function lockedUpdates(file: ChangedLines) {
  return (
    blobUpdates(file, 'mix', (text) => lineEntries(text, publicHex)) ??
    pairedUpdates(file, publicHex, 'mix')
  );
}
