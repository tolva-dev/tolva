import { cLikeComments, hashComments, type Ecosystem, type Plugin } from '@tolva/plugin';
import { conanUpdates } from './conan-updates.ts';
import { cmakeRecipe } from './recipe.ts';
import { submoduleUpdates } from './submodule-updates.ts';
import { vcpkgUpdates } from './vcpkg-updates.ts';

/** C and C++ by their build files, with vcpkg, Conan, and git submodules for dependencies. */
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
    { file: 'vcpkg.json', fact: 'packageManagers', value: 'vcpkg' },
    { file: 'conanfile.txt', fact: 'packageManagers', value: 'conan' },
    { file: 'conanfile.py', fact: 'packageManagers', value: 'conan' },
    { file: '.gitmodules', fact: 'packageManagers', value: 'gitsubmodule' },
  ],
  updateEcosystems: { vcpkg: 'vcpkg', gitsubmodule: 'gitsubmodule' },
  ciRecipes: [cmakeRecipe],
  dependencyUpdates: [vcpkgUpdates, conanUpdates, submoduleUpdates],
};

export const plugin: Plugin = { name: '@tolva/plugin-ecosystems-cpp', ecosystems: [cpp] };

export default plugin;
