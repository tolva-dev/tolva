import {
  decisionEvents,
  fileKind,
  isOwn,
  workTypeAnswers,
  workTypeDecision,
  type Classification,
  type EventDraft,
  type WorkProfile,
} from '@tolva/core';
import type { Issue } from '@tolva/forge';
import {
  classifyWork,
  doableTypes,
  typeSettings,
  type Doable,
} from '../../../runtime/recipes/classify.ts';
import type { RecipeSettings } from '../../../runtime/recipes/settings.ts';
import { authorsWhoWrite } from '../../../runtime/stage/answers.ts';
import { canBuild } from './implement-bindings.ts';
import { judgeType, textVersion } from './implement-judge.ts';
import type { ImplementContext } from './implement-context.ts';
import type { ImplementRun } from './implement-run.ts';
import { plannedText } from './planned-issue.ts';

/** Build's work type when nothing classifies a planned issue: what it always did. */
export const defaultBuildType = 'feature-slice';

/** A planned issue's work type, why, the recipe Build runs for it, and its configured settings. */
export interface Classified {
  classification: Classification;
  doable: Doable;
  settings: RecipeSettings;
}

/**
 * Classifies a planned issue, deterministic first: a `/tolva type` answer on it, the work types'
 * rules over its labels and named files, the type its plan gave it, a bounded `classify-work`
 * call when only its text can tell, then `feature-slice`. Recorded as `work/classified`.
 */
export async function classifyPlanned(
  context: ImplementContext,
  run: ImplementRun,
): Promise<Classified> {
  const { issue } = context.planned;
  const doable = doableTypes(await run.registry(), canBuild);
  const known = doable.map(({ workType }) => workType.id);
  const override = await overrideOn(issue, known, run);
  const classification = await classifyWork(doable, {
    profile: profileOf(context, await run.isTest()),
    override,
    planned: context.planned.workType,
    fallback: defaultBuildType,
    judge: (candidates) => judgeType(issue, candidates, run),
  });
  const chosen = doable.find(({ workType }) => workType.id === classification.workType);
  if (!chosen)
    throw new Error(`no recipe Build can run does the work type ${classification.workType}`);
  run.ctx.events.record(classifiedEvent(run.repo, issue, classification, chosen));
  return { classification, doable: chosen, settings: typeSettings(run.ctx, chosen.workType) };
}

/** Pure: what the rules see of a planned issue: its labels, the files it names, its text. */
export function profileOf(
  { planned, files }: ImplementContext,
  isTest: (path: string) => boolean,
): WorkProfile {
  return {
    origin: 'build',
    labels: planned.issue.labels,
    files: files.map(({ path }) => ({ path, kind: fileKind(path, isTest) })),
    text: { title: planned.issue.title, body: plannedText(planned.issue) },
  };
}

/** The latest `/tolva type <work-type>` answer on the issue, its decision events recorded. */
async function overrideOn(issue: Issue, known: readonly string[], run: ImplementRun) {
  const comments = await run.forge.issueComments(issue.number, 'issue');
  const people = comments.filter((comment) => !isOwn(comment.body));
  const writers = await authorsWhoWrite(run.forge, people);
  const decision = workTypeDecision(issue.number);
  const { override, answers } = workTypeAnswers(decision, comments, { writers, known });
  const resolution = override
    ? { state: 'answered' as const, answers: [override] }
    : { state: 'open' as const };
  decisionEvents(run.repo, decision, answers, resolution).forEach(run.ctx.events.record);
  return override && { workType: override.argument, by: override.by };
}

function classifiedEvent(
  repo: string,
  issue: Issue,
  classification: Classification,
  { recipe }: Doable,
): EventDraft {
  return {
    repo,
    subject: { kind: 'issue', number: issue.number },
    version: textVersion(issue),
    kind: 'work/classified',
    payload: { ...classification, recipe: recipe.id },
  };
}
