import type { CommandSpec } from '@tolva/runtime/cli/lazy.ts';

/**
 * What help and argument parsing need of the commands a CI job runs; @tolva/cli lists the same
 * specs among its own, so both binaries parse these commands alike.
 */
export const commandSpecs = {
  'quality:check': {
    name: 'quality:check',
    aliases: ['check'],
    scope: 'read',
    summary: 'Measure quality aspects, indicators, and signals',
    options: {
      format: { type: 'string' },
      'fail-on': { type: 'string' },
      diff: { type: 'string' },
      artifacts: { type: 'string' },
      bundle: { type: 'string' },
    },
  },
  'quality:measure': {
    name: 'quality:measure',
    aliases: ['measure'],
    scope: 'read',
    summary: 'Run the producers and write the measurement bundle verify, check, and record read',
    options: {
      out: { type: 'string' },
      rev: { type: 'string' },
      artifacts: { type: 'string' },
      ci: { type: 'boolean' },
    },
  },
  'quality:record': {
    name: 'quality:record',
    aliases: [],
    scope: 'forge',
    summary: 'Record the indicator values of HEAD in the tolva/history branch',
    options: {
      local: { type: 'boolean' },
      artifacts: { type: 'string' },
      bundle: { type: 'string' },
      runtime: { type: 'boolean' },
    },
  },
  'quality:sbom': {
    name: 'quality:sbom',
    aliases: [],
    scope: 'read',
    summary: 'Convert a package license listing into the tolva-sbom CycloneDX JSON',
    options: {},
  },
  'stage:verify': {
    name: 'stage:verify',
    aliases: ['verify'],
    scope: 'forge',
    summary: 'Judge a pull request head and post the verdict and report',
    options: {
      ci: { type: 'boolean' },
      artifacts: { type: 'string' },
      bundle: { type: 'string' },
      wait: { type: 'string' },
      'base-wait': { type: 'string' },
    },
  },
} satisfies Record<string, CommandSpec>;
