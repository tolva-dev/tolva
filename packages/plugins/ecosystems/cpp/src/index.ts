import { cLikeComments, hashComments, type Ecosystem, type Plugin } from '@tolva/plugin';
import { cppLinter } from './linters.ts';

/**
 * C and C++ by their build files, and their linter configuration; language-neutral modules and
 * standard reports cover the rest.
 */
export const cpp: Ecosystem = {
  id: 'cpp',
  commentMarkers: [
    { ...cLikeComments, extensions: ['c', 'h', 'cc', 'cpp', 'hpp'] },
    { ...hashComments, extensions: ['cmake'] },
  ],
  sourceExtensions: ['c', 'cc', 'cpp', 'cxx', 'h', 'hpp'],
  markers: [
    { file: 'CMakeLists.txt', fact: 'languages', value: 'cpp' },
    { file: 'meson.build', fact: 'languages', value: 'cpp' },
  ],
  linters: [cppLinter],
};

export const plugin: Plugin = { name: '@tolva/plugin-ecosystems-cpp', ecosystems: [cpp] };

export default plugin;
