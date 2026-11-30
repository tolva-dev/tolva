// A CI provider: whether a repository uses this CI, which pull request a run is for, and how the
// repository publishes the CI contract artifacts in this CI's syntax.
import { definePlugin, type CiArtifactSetup, type CiEnv, type CiProvider } from '@tolva/plugin';

const configPath = '.woodpecker.yml';

const artifactSetup: CiArtifactSetup = {
  path: configPath,
  snippet: [
    '# upload the reports under the contract names tolva reads, after the steps that write them',
    '- name: tolva reports',
    '  image: alpine',
    '  commands:',
    '    - mkdir -p tolva-coverage tolva-tests',
    '    - cp coverage/lcov.info tolva-coverage/',
    '    - cp reports/junit.xml tolva-tests/',
  ].join('\n'),
};

/** The pull request a run is for: Woodpecker names the event and the number in its environment. */
async function event(env: CiEnv) {
  if (env.CI !== 'woodpecker') return undefined;
  const pull = Number(env.CI_COMMIT_PULL_REQUEST);
  return env.CI_PIPELINE_EVENT === 'pull_request' && pull > 0 ? { pull } : {};
}

export const woodpecker: CiProvider = {
  id: 'woodpecker',
  detect: async (fs) =>
    (await fs.read(configPath)) !== undefined || (await fs.glob('.woodpecker/*.yml')).length > 0,
  event,
  artifactSetup,
};

export default definePlugin({ name: 'tolva-plugin-woodpecker', ci: [woodpecker] });
