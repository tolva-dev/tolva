import {
  asRoot,
  ciScriptItem,
  ciScripts,
  reportCopies,
  dockerImageSetup,
  type ImagedRecipe,
} from '@tolva/plugin';
import { nodeImage } from './images.ts';

/** Where tolva's steps keep the bundle: a step artifact, also uploaded with the commit's archive. */
const bundle = 'tolva-measure';

const item = (command: string) => ciScriptItem(command, 10);
const archive = '"tolva-$BITBUCKET_COMMIT.zip"';
const downloads =
  '"https://api.bitbucket.org/2.0/repositories/$BITBUCKET_REPO_FULL_NAME/downloads"';

/** The recipe's tests in its runtime's image; the reports are kept under the contract's names. */
export function testStep({ recipe, image }: ImagedRecipe): string[] {
  const { runtime, licenses } = recipe;
  const { script, after } = ciScripts([...recipe.steps, ...(licenses?.steps ?? [])], 10);
  const kept = reportCopies(recipe);
  const setup = [...(dockerImageSetup[runtime.name] ?? []), ...asRoot(runtime.setup ?? [])];
  return [
    ...stepHead('tolva-test', image),
    '        on-fail:',
    '          strategy: ignore',
    ...section('script', [...setup.flatMap(item), ...script]),
    ...section('after-script', [...after, ...kept.map(({ copy }) => copy).flatMap(item)]),
    '        artifacts:',
    ...kept.map(({ artifact }) => `          - ${artifact}/**`),
  ];
}

/** `tolva measure` of the commit, reading the test step's reports; uploads the commit's archive. */
export function measureStep(tolva: string, tested: boolean): string[] {
  const reports = tested ? ' --ci --artifacts .' : '';
  return [
    ...stepHead('tolva-measure', nodeImage),
    ...fullClone,
    '        script:',
    ...item(`${tolva} quality:measure --rev "$BITBUCKET_COMMIT"${reports} --out ${bundle}`),
    ...item('apt-get update -qq && apt-get install -y -qq zip'),
    ...item(`zip -qr ${archive} tolva-*/`),
    ...item(
      `curl -sf -H "Authorization: Bearer $BITBUCKET_TOKEN" -F files=@${archive} ${downloads}`,
    ),
    '        artifacts:',
    `          - ${bundle}/**`,
  ];
}

/** Judges the pull request head from the bundle and posts the tolva/verify status and report. */
export function verifyStep(tolva: string): string[] {
  return [
    ...stepHead('tolva-verify', nodeImage),
    ...fullClone,
    '        script:',
    ...item(`${tolva} stage:verify --ci --bundle ${bundle}`),
  ];
}

/** Records the default branch head in tolva/history from the bundle, one step at a time. */
export function recordStep(tolva: string): string[] {
  return [
    ...stepHead('tolva-record', nodeImage),
    ...fullClone,
    '        concurrency-group: tolva-history',
    '        script:',
    ...item(`${tolva} quality:record --bundle ${bundle}`),
  ];
}

const fullClone = ['        clone:', '          depth: full'];

function stepHead(name: string, image: string): string[] {
  return [`    - step: &${name}`, `        name: ${name}`, `        image: ${image}`];
}

function section(key: string, lines: string[]): string[] {
  return lines.length ? [`        ${key}:`, ...lines] : [];
}
