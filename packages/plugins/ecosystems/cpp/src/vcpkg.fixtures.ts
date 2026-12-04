import type { VcpkgBaseline } from './vcpkg.ts';

/** vcpkg.json of otland/forgottenserver at 1561fa91d0a0a879dd90792a87f82ea31083de03, trimmed. */
export const forgottenServerManifest = `{
  "$schema": "https://raw.githubusercontent.com/microsoft/vcpkg-tool/main/docs/vcpkg.schema.json",
  "dependencies": [
    "boost-asio",
    "fmt",
    {
      "name": "libiconv",
      "platform": "osx"
    },
    "zlib"
  ],
  "features": {
    "lua": {
      "description": "Use Lua instead of LuaJIT",
      "dependencies": [
        "lua"
      ]
    }
  },
  "builtin-baseline": "07f4812200df3d3c931c0c8a6081d3b21fe2bf9f"
}
`;

/** microsoft/vcpkg tags 2025.07.25 and 2026.10.16. */
export const baselineCommits = {
  from: 'dd3097e305afa53f7b4312371f62058d2e665320',
  to: '9eec002df1cd109f8f104cd966a763daf9751489',
};

/** `versions/baseline.json` at those commits, recorded 2026-12-05 and trimmed to three ports. */
export const baselines: Record<'from' | 'to', VcpkgBaseline> = {
  from: {
    default: {
      fmt: { baseline: '11.0.2', 'port-version': 1 },
      spdlog: { baseline: '1.15.3', 'port-version': 0 },
      zlib: { baseline: '1.3.1', 'port-version': 0 },
    },
  },
  to: {
    default: {
      fmt: { baseline: '12.2.0', 'port-version': 1 },
      spdlog: { baseline: '1.17.0', 'port-version': 1 },
      zlib: { baseline: '1.3.2', 'port-version': 2 },
    },
  },
};
