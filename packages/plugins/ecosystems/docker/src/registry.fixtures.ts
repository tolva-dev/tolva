/**
 * Registry responses recorded 2026-11-30 through the anonymous token flow, trimmed to the fields
 * the reader reads: the index (linux/amd64, linux/arm64, one attestation), the linux/amd64 image
 * manifest, and its config blob. Tokens are replaced and digests shortened. Two edits exercise more
 * of the comparison: 3.20.2 keeps its linux/386 entry (trimmed from 3.20.3, so it reads as dropped)
 * and uv 0.5.1 gets a `User`.
 */
const hub = 'https://registry-1.docker.io/v2/library/alpine';
const ghcr = 'https://ghcr.io/v2/astral-sh/uv';
const path = 'PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin';
const attestation = { architecture: 'unknown', os: 'unknown' };
const amd64 = { architecture: 'amd64', os: 'linux' };

export const alpine = {
  'https://auth.docker.io/token?service=registry.docker.io&scope=repository:library/alpine:pull': {
    token: 'hub-token',
  },
  [`${hub}/manifests/3.20.2`]: {
    manifests: [
      { digest: 'sha256:eddacbc7', platform: amd64 },
      {
        digest: 'sha256:24ba417e',
        platform: { architecture: 'arm64', os: 'linux', variant: 'v8' },
      },
      { digest: 'sha256:fa66aa59', platform: { architecture: '386', os: 'linux' } },
    ],
  },
  [`${hub}/manifests/sha256:eddacbc7`]: {
    config: { digest: 'sha256:324bc02a' },
    layers: [{ digest: 'sha256:c6a83fed', size: 3622892 }],
  },
  [`${hub}/blobs/sha256:324bc02a`]: {
    architecture: 'amd64',
    os: 'linux',
    created: '2024-07-22T22:26:43.778747613Z',
    config: { User: '', Env: [path], Cmd: ['/bin/sh'], WorkingDir: '', Entrypoint: null },
  },
  [`${hub}/manifests/3.20.3`]: {
    manifests: [
      { digest: 'sha256:029a7520', platform: amd64 },
      { digest: 'sha256:5fea9537', platform: attestation },
      {
        digest: 'sha256:ea3c5a96',
        platform: { architecture: 'arm64', os: 'linux', variant: 'v8' },
      },
    ],
  },
  [`${hub}/manifests/sha256:029a7520`]: {
    config: { digest: 'sha256:63b790fc' },
    layers: [{ digest: 'sha256:da9db072', size: 3623904 }],
    annotations: {
      'org.opencontainers.image.revision': '7d63673353bd39d92ba42f6effcc199aeebd45ee',
      'org.opencontainers.image.source':
        'https://github.com/alpinelinux/docker-alpine.git#7d63673353bd39d92ba42f6effcc199aeebd45ee:x86_64',
      'org.opencontainers.image.version': '3.20.3',
    },
  },
  [`${hub}/blobs/sha256:63b790fc`]: {
    architecture: 'amd64',
    os: 'linux',
    created: '2024-09-06T12:05:36Z',
    config: { Env: [path], Cmd: ['/bin/sh'], WorkingDir: '/' },
  },
};

const uvLabels = (version: string, revision: string) => ({
  'org.opencontainers.image.revision': revision,
  'org.opencontainers.image.source': 'https://github.com/astral-sh/uv',
  'org.opencontainers.image.version': version,
});

/** ghcr.io/astral-sh/uv 0.5.0 (by digest) and 0.5.1. */
export const uv = {
  'https://ghcr.io/token?service=ghcr.io&scope=repository:astral-sh/uv:pull': {
    token: 'ghcr-token',
  },
  [`${ghcr}/manifests/sha256:3c43ad02`]: {
    config: { digest: 'sha256:85c61a92' },
    layers: [
      { digest: 'sha256:d4df6e67', size: 13920598 },
      { digest: 'sha256:10ef02cf', size: 91 },
    ],
  },
  [`${ghcr}/blobs/sha256:85c61a92`]: {
    architecture: 'amd64',
    os: 'linux',
    created: '2024-11-07T22:57:28.193059651Z',
    config: {
      Env: [path],
      Entrypoint: ['/uv'],
      WorkingDir: '/io',
      Labels: uvLabels('0.5.0', '8d665267cdd45fd8cf00f690dc8d9399f6147d4e'),
    },
  },
  [`${ghcr}/manifests/0.5.1`]: {
    manifests: [
      { digest: 'sha256:3133b609', platform: amd64 },
      { digest: 'sha256:135cfbc1', platform: attestation },
    ],
  },
  [`${ghcr}/manifests/sha256:3133b609`]: {
    config: { digest: 'sha256:98106d9f' },
    layers: [
      { digest: 'sha256:9aa2c647', size: 13923723 },
      { digest: 'sha256:7cc68462', size: 94 },
    ],
  },
  [`${ghcr}/blobs/sha256:98106d9f`]: {
    architecture: 'amd64',
    os: 'linux',
    created: '2024-11-08T23:27:38.53160616Z',
    config: {
      Env: [path],
      Entrypoint: ['/uv'],
      WorkingDir: '/io',
      User: 'uv',
      Labels: uvLabels('0.5.1', 'f399a52719a032ee41975c3eb3fdd1631b3d10cc'),
    },
  },
};
