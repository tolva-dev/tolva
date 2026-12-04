import type { LinterSpec } from '@tolva/plugin';
import { composerRequires } from './composer-tools.ts';

/** Tools that lint or check PHP with their defaults, so requiring one configures it. */
export const phpLintPackages = [
  'squizlabs/php_codesniffer',
  'friendsofphp/php-cs-fixer',
  'laravel/pint',
  'symplify/easy-coding-standard',
  'phpmd/phpmd',
];

/** Packages of the static type checkers `types/strict-off` looks for. */
export const phpCheckerPackages = [
  'phpstan/phpstan',
  'vimeo/psalm',
  'larastan/larastan',
  'nunomaduro/larastan',
];

/**
 * PHP_CodeSniffer, PHP-CS-Fixer, PHPStan, Psalm, Easy Coding Standard, Pint, and PHPMD: their
 * configuration files, or the tool required in composer.json.
 */
export const phpLinter: LinterSpec = {
  language: 'php',
  configs: [
    'phpcs.xml',
    'phpcs.xml.dist',
    '.phpcs.xml',
    '.phpcs.xml.dist',
    '.php-cs-fixer.php',
    '.php-cs-fixer.dist.php',
    '.php_cs',
    '.php_cs.dist',
    'phpstan.neon',
    'phpstan.neon.dist',
    'phpstan.dist.neon',
    'psalm.xml',
    'psalm.xml.dist',
    'ecs.php',
    'pint.json',
    'phpmd.xml',
    'phpmd.xml.dist',
  ],
  inline: async (fs) => {
    const tools = [...phpLintPackages, ...phpCheckerPackages];
    return (await composerRequires(fs)).some((name) => tools.includes(name));
  },
};
