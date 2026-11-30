import type { AnnotationSeverity, CheckAnnotation, CheckRunInput } from '@tolva/forge';
import type { Request } from './client.ts';

interface OwnRun {
  id: number;
  app?: { slug?: string } | null;
  output?: { annotations_count?: number };
}

/**
 * Posts the check run, updating the app's own run with this name on the head in place. Annotations
 * can only be appended to a run, so a run that already has some is superseded by a new one.
 */
export async function setCheckRun(
  request: Request,
  slug: string | undefined,
  run: CheckRunInput,
): Promise<string> {
  const existing = await reusableRun(request, slug, run);
  const body = runBody(run);
  const posted = existing
    ? await request<{ html_url: string }>('PATCH', `/check-runs/${existing.id}`, body)
    : await request<{ html_url: string }>('POST', '/check-runs', { ...body, head_sha: run.sha });
  return posted.html_url;
}

/** The fields a create and an update share; a pending run stays in progress. */
export function runBody({ name, conclusion, title, summary, annotations }: CheckRunInput) {
  const state =
    conclusion === 'pending' ? { status: 'in_progress' } : { status: 'completed', conclusion };
  return { name, ...state, output: { title, summary, annotations: annotations.map(toGitHub) } };
}

async function reusableRun(request: Request, slug: string | undefined, run: CheckRunInput) {
  const name = encodeURIComponent(run.name);
  const path = `/commits/${run.sha}/check-runs?check_name=${name}&filter=latest&per_page=100`;
  const { check_runs: runs } = await request<{ check_runs: OwnRun[] }>('GET', path);
  const own = runs.find((each) => each.app?.slug === slug);
  return own && !own.output?.annotations_count ? own : undefined;
}

const levels: Record<AnnotationSeverity, string> = {
  high: 'failure',
  medium: 'warning',
  low: 'notice',
};

function toGitHub({ path, line, severity, title, message }: CheckAnnotation) {
  const place = { path, start_line: line, end_line: line };
  return { ...place, annotation_level: levels[severity], message, ...(title && { title }) };
}
