import { outputOf, signalOf, type Rule, type Signal } from '@tolva/core';
import { lineOf, pipelinesConfig, valuesOf, type PipelinesConfig } from './config.ts';

const digest = /@sha256:[0-9a-f]{64}$/;
const exactVersion = /:v?\d+\.\d+\.\d+(?:[-+][\w.]+)?$/;

export const bitbucketUnpinnedImage: Rule = {
  id: 'ci/bitbucket-unpinned-image',
  summary: 'Bitbucket Pipelines images named by a tag that can move, not by digest',
  aspect: 'security',
  severity: 'low',
  uses: [pipelinesConfig.id],
  brief:
    'Pin each flagged image in bitbucket-pipelines.yml by digest (`name:tag@sha256:<digest>`), keeping the tag for readers and the same image version.',
  detect: (input) => {
    const config = outputOf(input, pipelinesConfig);
    return config
      ? unique(imagesOf(config.document)).flatMap((image) => imageSignal(config, image))
      : [];
  },
};

export const bitbucketUnpinnedPipe: Rule = {
  id: 'ci/bitbucket-unpinned-pipe',
  summary:
    'Bitbucket Pipelines pipes at a version that can move, which run with the step’s variables',
  aspect: 'security',
  severity: 'medium',
  uses: [pipelinesConfig.id],
  brief:
    'Pin each flagged pipe in bitbucket-pipelines.yml to an exact version (`atlassian/name:1.2.3`), or a `docker://` pipe by digest, keeping the same pipe and variables.',
  detect: (input) => {
    const config = outputOf(input, pipelinesConfig);
    return config
      ? unique(pipesOf(config.document)).flatMap((pipe) => pipeSignal(config, pipe))
      : [];
  },
};

function imagesOf(document: unknown): string[] {
  return valuesOf(document, 'image').flatMap((image) => {
    const name =
      typeof image === 'object' && image !== null ? (image as { name?: unknown }).name : image;
    return typeof name === 'string' && !name.includes('$') ? [name] : [];
  });
}

function pipesOf(document: unknown): string[] {
  return valuesOf(document, 'pipe').filter((pipe): pipe is string => typeof pipe === 'string');
}

function imageSignal(config: PipelinesConfig, image: string): Signal[] {
  if (digest.test(image)) return [];
  return [signal(bitbucketUnpinnedImage, config, image, `${image} is not pinned by digest`)];
}

function pipeSignal(config: PipelinesConfig, pipe: string): Signal[] {
  const pinned = pipe.startsWith('docker://') ? digest.test(pipe) : exactVersion.test(pipe);
  if (pinned) return [];
  const reason = pipe.startsWith('docker://')
    ? 'is not pinned by digest'
    : 'is not at an exact version';
  return [signal(bitbucketUnpinnedPipe, config, pipe, `${pipe} ${reason}`)];
}

function signal(rule: Rule, config: PipelinesConfig, source: string, message: string): Signal {
  return signalOf(rule, 'bitbucket-pipelines', {
    target: { kind: 'file', id: config.path },
    location: { path: config.path, startLine: lineOf(config, source) },
    message,
    value: { source },
    key: [config.path, source],
    fixable: 'agent',
  });
}

function unique(values: string[]): string[] {
  return [...new Set(values)];
}
