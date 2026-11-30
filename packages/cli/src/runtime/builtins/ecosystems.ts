import type { Plugin } from '@tolva/core';
import cpp from '@tolva/plugin-ecosystems-cpp';
import dart from '@tolva/plugin-ecosystems-dart';
import docker from '@tolva/plugin-ecosystems-docker';
import dotnet from '@tolva/plugin-ecosystems-dotnet';
import elixir from '@tolva/plugin-ecosystems-elixir';
import go from '@tolva/plugin-ecosystems-go';
import javascript from '@tolva/plugin-ecosystems-javascript';
import jvm from '@tolva/plugin-ecosystems-jvm';
import php from '@tolva/plugin-ecosystems-php';
import python from '@tolva/plugin-ecosystems-python';
import ruby from '@tolva/plugin-ecosystems-ruby';
import rust from '@tolva/plugin-ecosystems-rust';
import shell from '@tolva/plugin-ecosystems-shell';
import swift from '@tolva/plugin-ecosystems-swift';

/** The built-in ecosystems in the order their facts, runtimes, and CI recipes are read. */
export const ecosystemPlugins: Plugin[] = [
  javascript,
  python,
  ruby,
  go,
  jvm,
  php,
  rust,
  dotnet,
  swift,
  dart,
  elixir,
  cpp,
  docker,
  shell,
];
