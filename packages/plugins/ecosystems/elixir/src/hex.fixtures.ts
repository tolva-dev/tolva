import type { HexRelease } from './hex.ts';

/** mix.lock of phoenixframework/phoenix at bbbf31dda6cfb08c8e776d1e99a3985d891c7e20, two entries. */
export const phoenixLock = `%{
  "castore": {:hex, :castore, "1.0.20", "455e48f7115eca98c9f2b0e7a152b5a2e8f2a8a4f964c96e95bd31645ee5fa59", [:mix], [], "hexpm", "940eafbfd8b14bee649f083bc11b3b54ec555b54c3e4ea8213351ff6fee39c10"},
  "cowboy": {:hex, :cowboy, "2.18.0", "bff388eb4d6356cb3f88c26e65b515976bf04b401b805d31550c3e60eba8fe18", [:make, :rebar3], [{:cowlib, ">= 2.19.0 and < 3.0.0", [hex: :cowlib, repo: "hexpm", optional: false]}, {:ranch, ">= 1.8.0 and < 3.0.0", [hex: :ranch, repo: "hexpm", optional: false]}], "hexpm", "62d0b26abcf455054972b0da242389c69d5982ce5914afb8c344517f667b9600"},
}
`;

/** `GET https://hex.pm/api/packages/castore/releases/<version>`, recorded 2026-12-05, the fields read. */
export const castoreReleases: Record<'1.0.19' | '1.0.20', HexRelease> = {
  '1.0.19': {
    version: '1.0.19',
    checksum: '3669e6cab13f54c2df26b3e6833745d647f35b6e30d8ddd5975df0d5c842ca98',
    retirement: null,
    meta: { elixir: '~> 1.0', build_tools: ['mix'] },
  },
  '1.0.20': {
    version: '1.0.20',
    checksum: '940eafbfd8b14bee649f083bc11b3b54ec555b54c3e4ea8213351ff6fee39c10',
    retirement: null,
    meta: { elixir: '~> 1.0', build_tools: ['mix'] },
  },
};
