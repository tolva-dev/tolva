import type { Plugin } from '@tolva/core';
import architecture from '@tolva/plugin-checks-architecture';
import bench from '@tolva/plugin-checks-bench';
import community from '@tolva/plugin-checks-community';
import complexity from '@tolva/plugin-checks-complexity';
import coverage from '@tolva/plugin-checks-coverage';
import docs from '@tolva/plugin-checks-docs';
import duplicates from '@tolva/plugin-checks-duplicates';
import features from '@tolva/plugin-checks-features';
import licenses from '@tolva/plugin-checks-licenses';
import lint from '@tolva/plugin-checks-lint';
import lockfile from '@tolva/plugin-checks-lockfile';
import manifest from '@tolva/plugin-checks-manifest';
import metrics from '@tolva/plugin-checks-metrics';
import notes from '@tolva/plugin-checks-notes';
import patterns from '@tolva/plugin-checks-patterns';
import repository from '@tolva/plugin-checks-repository';
import runtime from '@tolva/plugin-checks-runtime';
import sarif from '@tolva/plugin-checks-sarif';
import secrets from '@tolva/plugin-checks-secrets';
import shell from '@tolva/plugin-checks-shell';
import smells from '@tolva/plugin-checks-smells';
import tests from '@tolva/plugin-checks-tests';
import types from '@tolva/plugin-checks-types';
import unused from '@tolva/plugin-checks-unused';
import vulnerabilities from '@tolva/plugin-checks-vulnerabilities';

/** The language-neutral check modules, one plugin each, in the order `repo:modules` lists them. */
export const checkPlugins: Plugin[] = [
  repository,
  features,
  coverage,
  bench,
  types,
  metrics,
  notes,
  complexity,
  duplicates,
  architecture,
  smells,
  unused,
  docs,
  runtime,
  shell,
  lint,
  patterns,
  manifest,
  lockfile,
  tests,
  sarif,
  secrets,
  vulnerabilities,
  community,
  licenses,
];
