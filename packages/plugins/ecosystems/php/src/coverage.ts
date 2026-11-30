import { filesMention, type CoverageCommand } from '@tolva/plugin';
import { measuresSource } from './recipe.ts';

/**
 * PHPUnit writing Cobertura, after an install that runs neither Composer scripts nor plugins; a
 * coverage driver (pcov, or Xdebug, switched to coverage mode here) must be installed.
 */
export const phpunitCoverageCommand: CoverageCommand = {
  id: 'php-phpunit',
  applies: async (facts, fs) =>
    facts.languages.includes('php') &&
    (await filesMention(fs, ['composer.json'], 'phpunit/phpunit')) &&
    (await measuresSource(fs)),
  commands: (directory) => [
    {
      command: 'composer',
      args: ['install', '--no-interaction', '--no-progress', '--no-scripts', '--no-plugins'],
    },
    {
      command: 'php',
      args: [
        '-d',
        'xdebug.mode=coverage',
        'vendor/bin/phpunit',
        '--coverage-cobertura',
        `${directory}/cobertura.xml`,
      ],
    },
  ],
};
