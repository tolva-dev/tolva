/**
 * `knip --reporter json` output recorded from knip 6.49.0 over a small TypeScript package: an
 * orphan file, an unused export and type, and an unused dependency and devDependency.
 */
export const knipOutput = JSON.stringify({
  issues: [
    {
      file: 'src/orphan.ts',
      dependencies: [],
      devDependencies: [],
      exports: [],
      files: [{ name: 'src/orphan.ts' }],
      optionalPeerDependencies: [],
      types: [],
    },
    {
      file: 'package.json',
      dependencies: [{ name: 'left-pad', line: 6, col: 22, pos: 111 }],
      devDependencies: [{ name: 'chalk', line: 7, col: 48, pos: 196 }],
      exports: [],
      files: [],
      optionalPeerDependencies: [],
      types: [],
    },
    {
      file: 'src/lib.ts',
      dependencies: [],
      devDependencies: [],
      exports: [{ name: 'unusedHelper', line: 2, col: 17, pos: 53 }],
      files: [],
      optionalPeerDependencies: [],
      types: [{ name: 'Unused', line: 3, col: 13, pos: 94 }],
    },
  ],
});

/** The package.json knip read for `knipOutput`. */
export const recordedManifest = `{
  "name": "sample",
  "version": "1.0.0",
  "type": "module",
  "main": "src/index.ts",
  "dependencies": { "left-pad": "1.3.0", "zod": "4.0.0" },
  "devDependencies": { "typescript": "5.9.0", "chalk": "5.0.0" }
}
`;
