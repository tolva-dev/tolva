const integrity = {
  debug:
    'sha512-Er2nc/H7RrMXZBFCEim6TCmMk02Z8vLC2Rbi1KEBggpo0fS6l0S1nnapwmIi3yW/+GOJap1Krg4w0Hg80oCqgQ==',
  ms212:
    'sha512-sGkPx+VjMtmA6MX27oA4FBFELFCZZ4S4XqeGOXCv68tT+jb3vk/RyaKWP0PTKyWtmLSM0b+adUTEvbs1PEaH2w==',
  ms213:
    'sha512-6FlzubTLZG3J2a/NVCAleEhjzq5oxgHyaCU9yYXvcLsvoVaHJq/s5xXI6/XXP6tz7R9xAOtHnSO/tXtF3WRTlA==',
};

/** A pnpm project that locks ms at 2.1.2 for itself and 2.1.3 for debug, which `pnpm dedupe` merges. */
export const duplicatedPnpmProject = {
  LICENSE: '',
  'README.md': '',
  'package.json': `${JSON.stringify({
    name: 'fixture',
    version: '1.0.0',
    private: true,
    dependencies: { debug: '4.3.7', ms: '^2.1.2' },
  })}\n`,
  'pnpm-lock.yaml': `lockfileVersion: '9.0'

settings:
  autoInstallPeers: true
  excludeLinksFromLockfile: false

importers:

  .:
    dependencies:
      debug:
        specifier: 4.3.7
        version: 4.3.7
      ms:
        specifier: ^2.1.2
        version: 2.1.2

packages:

  debug@4.3.7:
    resolution: {integrity: ${integrity.debug}}
    engines: {node: '>=6.0'}
    peerDependencies:
      supports-color: '*'
    peerDependenciesMeta:
      supports-color:
        optional: true

  ms@2.1.2:
    resolution: {integrity: ${integrity.ms212}}

  ms@2.1.3:
    resolution: {integrity: ${integrity.ms213}}

snapshots:

  debug@4.3.7:
    dependencies:
      ms: 2.1.3

  ms@2.1.2: {}

  ms@2.1.3: {}
`,
};

/** The lockfile `pnpm dedupe` leaves: one ms. */
export const dedupedPnpmLock = duplicatedPnpmProject['pnpm-lock.yaml']
  .replace('specifier: ^2.1.2\n        version: 2.1.2', 'specifier: ^2.1.2\n        version: 2.1.3')
  .replace(`  ms@2.1.2:\n    resolution: {integrity: ${integrity.ms212}}\n\n`, '')
  .replace('  ms@2.1.2: {}\n\n', '');
