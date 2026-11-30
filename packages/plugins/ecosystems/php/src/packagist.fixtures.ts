import type { PackagistMetadata } from './packagist.ts';

const zipball = 'https://api.github.com/repos/Seldaek/monolog/zipball';

export const metadataUrl = 'https://repo.packagist.org/p2/monolog/monolog.json';
export const distUrl = {
  '3.13.0': `${zipball}/1f5f55bb4a9a230ff6d8a4ceccea31d10b0142ac`,
  '3.12.1': `${zipball}/d7059e4c691d05ea1222b5124bed0f961be46e15`,
};

/** `GET https://repo.packagist.org/p2/monolog/monolog.json`, recorded 2026-11-30, trimmed to two versions and the fields read. */
export const monologMetadata: PackagistMetadata = {
  packages: {
    'monolog/monolog': [
      {
        name: 'monolog/monolog',
        version: '3.13.0',
        type: 'library',
        dist: { type: 'zip', url: distUrl['3.13.0'] },
        require: { php: '>=8.1', 'psr/log': '^2.0 || ^3.0' },
      },
      { version: '3.12.1', dist: { type: 'zip', url: distUrl['3.12.1'] } },
    ],
  },
};
