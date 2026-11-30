import { outputOf, signalOf, type Module, type Plugin, type Rule } from '@tolva/core';
import { dockerfiles, type Dockerfile } from './dockerfiles.ts';
import { hadolint } from './hadolint.ts';
import { hadolintIgnores } from './hadolint-ignores.ts';
import { hadolintFinding } from './hadolint-rule.ts';

export { hadolint, hadolintTool, parseHadolintJson } from './hadolint.ts';
export { hadolintFinding } from './hadolint-rule.ts';

export const unpinnedBaseImage: Rule = {
  id: 'container/unpinned-base-image',
  summary: 'Dockerfile base images without a version tag or digest, or on latest',
  aspect: 'reliability',
  severity: 'medium',
  uses: [dockerfiles.id],
  brief:
    'Pin each base image to the version it runs today: a specific tag, plus a digest when the project pins digests elsewhere. Do not change the image itself.',
  detect: (input) =>
    outputOf(input, dockerfiles).flatMap((file) =>
      file.stages
        .filter((stage) => unpinned(stage.image, file))
        .map((stage) =>
          signalOf(unpinnedBaseImage, 'container', {
            target: { kind: 'image', id: stage.image },
            location: { path: file.path, startLine: stage.line },
            message: `${stage.image} has no pinned version`,
            value: { image: stage.image },
            key: [file.path, stage.image],
            fixable: 'agent',
          }),
        ),
    ),
};

export const rootUser: Rule = {
  id: 'container/root-user',
  summary: 'Container images whose final stage runs as root',
  aspect: 'security',
  severity: 'medium',
  uses: [dockerfiles.id],
  brief:
    'Make the final stage run as an unprivileged user: create one if the base image has none, give it ownership of what it writes, and add USER before the entrypoint.',
  detect: (input) =>
    outputOf(input, dockerfiles).flatMap((file) => {
      const last = file.stages.at(-1);
      if (!last || last.image === 'scratch' || last.image.includes('nonroot')) return [];
      const user = last.users.at(-1);
      if (user !== undefined && !['root', '0', '0:0'].includes(user)) return [];
      return [
        signalOf(rootUser, 'container', {
          target: { kind: 'file', id: file.path },
          location: { path: file.path, startLine: last.line },
          message: user
            ? 'The final stage switches back to root'
            : 'The final stage sets no USER, so it runs as root',
          key: [file.path],
          fixable: 'agent',
        }),
      ];
    }),
};

export const container: Module = {
  id: 'container',
  summary: 'Dockerfiles: pinned base images, non-root users, and hadolint findings',
  appliesTo: () => true,
  providers: [dockerfiles, hadolint],
  rules: [unpinnedBaseImage, rootUser, hadolintFinding],
  ignoreFiles: [hadolintIgnores],
};

function unpinned(image: string, file: Dockerfile): boolean {
  if (image === 'scratch' || image.includes('$') || image.includes('@')) return false;
  if (file.stages.some((stage) => stage.alias === image)) return false;
  const name = image.split('/').at(-1) ?? image;
  return !name.includes(':') || name.endsWith(':latest');
}

export const plugin: Plugin = { name: '@tolva/plugin-checks-container', modules: [container] };

export default plugin;
