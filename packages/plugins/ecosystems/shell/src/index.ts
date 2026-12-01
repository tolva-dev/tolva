import { hashComments, type Ecosystem, type Plugin } from '@tolva/plugin';

/** A first line that runs the file with a POSIX-family shell, directly or through env. */
export const shellShebang = /^#!.*[/\s](?:ba|z|da|k)?sh(?:\s|$)/;

/**
 * Shell scripts: the `shell` language fact, from files with a shell extension or extensionless
 * files whose shebang names a shell. No package manager, runtime, or CI recipe.
 */
export const shell: Ecosystem = {
  id: 'shell',
  commentMarkers: [{ ...hashComments, extensions: ['sh', 'bash', 'zsh', 'fish'] }],
  markers: [
    { glob: '**/*.{sh,bash,zsh}', fact: 'languages', value: 'shell' },
    { glob: '**/!(*.*)', fact: 'languages', value: 'shell', firstLine: shellShebang },
  ],
};

export const plugin: Plugin = { name: '@tolva/plugin-ecosystems-shell', ecosystems: [shell] };

export default plugin;
