import { runCheck, type Signal } from '@tolva/core';
import { memoryFs, noFacts } from '@tolva/plugin/testing';
import { describe, expect, it } from 'vitest';
import { bitbucketPipelinesModule } from './index.ts';

const digest = `@sha256:${'a'.repeat(64)}`;

async function signalsOf(config: string, ci = ['bitbucket-pipelines']) {
  const report = await runCheck({
    modules: [bitbucketPipelinesModule],
    fs: memoryFs({ 'bitbucket-pipelines.yml': config }),
    facts: { ...noFacts, ci },
  });
  return report.aspects.flatMap((a) => a.indicators.flatMap((i) => i.signals)) as Signal[];
}

const config = [
  'image: node:24',
  'definitions:',
  '  services:',
  '    db:',
  `      image: postgres:17${digest}`,
  '  steps:',
  '    - step: &build',
  '        image:',
  '          name: python:3.13',
  '        script:',
  '          - pipe: atlassian/aws-s3-deploy:1',
  '          - pipe: atlassian/slack-notify:2.3.0',
  '          - pipe: docker://acme/deploy:latest',
  `          - pipe: docker://acme/pinned:1${digest}`,
  'pipelines:',
  '  default:',
  '    - step: *build',
  '    - step:',
  '        image: $CUSTOM_IMAGE',
  '        script: [make]',
].join('\n');

describe('ci/bitbucket-unpinned-image and ci/bitbucket-unpinned-pipe', () => {
  it('reports images without a digest and pipes at moving versions, once each', async () => {
    const found = await signalsOf(config);
    expect(
      found.map((signal) => [signal.rule, signal.message, signal.location?.startLine]),
    ).toEqual([
      ['ci/bitbucket-unpinned-image', 'node:24 is not pinned by digest', 1],
      ['ci/bitbucket-unpinned-image', 'python:3.13 is not pinned by digest', 9],
      ['ci/bitbucket-unpinned-pipe', 'atlassian/aws-s3-deploy:1 is not at an exact version', 11],
      ['ci/bitbucket-unpinned-pipe', 'docker://acme/deploy:latest is not pinned by digest', 13],
    ]);
  });

  it('leaves repositories without Bitbucket Pipelines and unparsable configs alone', async () => {
    expect(await signalsOf(config, ['gitlab-ci'])).toEqual([]);
    expect(await signalsOf('image: [unclosed\n')).toEqual([]);
  });
});
