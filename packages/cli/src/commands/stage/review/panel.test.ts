import type { Agent, AgentPrompt } from '@tolva/agents';
import { defaultIntentRules, type EventDraft } from '@tolva/core';
import { describe, expect, it } from 'vitest';
import { panelEvents } from './panel-events.ts';
import { runPanelReview } from './panel.ts';
import { refuteReply } from './refute.fixtures.ts';
import { reviewReply } from './review.fixtures.ts';

const pull = { title: 'Add sum', body: '', diff: '+const sum = (a, b) => a - b;' };
const at = (title: string, severity = 'high') => ({
  path: 'src/sum.ts',
  line: 1,
  severity,
  title,
  reasoning: 'r',
});
const findings = { subtracts: at('Subtracts'), style: at('Style', 'low'), race: at('Race') };

type Verdict = 'confirmed' | 'refuted';

/** A member that reports `reported` and judges another's finding by its title. */
function member(name: string, reported: object[], judge: (title: string) => Verdict): Agent {
  return {
    name,
    run: async (prompt: AgentPrompt) => {
      const title = Object.values(findings).find((f) =>
        prompt.prompt.includes(`: ${f.title}`),
      )?.title;
      const refuting = prompt.prompt.includes('Finding (');
      const message = refuting
        ? refuteReply(judge(title ?? ''), `${name} on ${title}`)
        : reviewReply(reported);
      return { agent: name, ok: true, message };
    },
  };
}

const panel = [
  member('claude', [findings.subtracts, findings.style], () => 'confirmed'),
  member('codex', [findings.subtracts], () => 'refuted'),
  member('gemini', [findings.race], (title) => (title === 'Subtracts' ? 'confirmed' : 'refuted')),
];

describe('runPanelReview', () => {
  it('keeps confirmed findings, drops refuted ones, and disputes a split', async () => {
    const review = await runPanelReview({ panel, cwd: '/w', pull });
    expect(review.outcome).toMatchObject({
      status: 'ran',
      reviewer: 'claude, codex, gemini',
      findings: [{ title: 'Subtracts' }],
      disputed: [{ title: 'Race' }],
      refuted: 1,
      unverified: 0,
    });
    expect(review.refutations.map((each) => `${each.member}:${each.finding}`)).toEqual([
      '2:0',
      '1:1',
      '0:2',
      '2:1',
      '1:2',
    ]);
  });

  it('skips the extra reviews and refutation rounds the budget has no room for', async () => {
    const review = await runPanelReview({ panel, cwd: '/w', pull, budget: () => 'over budget' });
    expect(review.reviews.map((each) => ('skipped' in each ? 'skipped' : 'asked'))).toEqual([
      'asked',
      'skipped',
      'skipped',
    ]);
    expect(review.refutations).toHaveLength(2);
    expect(review.skipped).toEqual({ attempts: 1, reason: 'over budget' });
    expect(review.outcome).toMatchObject({ findings: [], refuted: 2 });
  });

  it('is unavailable when no member could review', async () => {
    const failed: Agent = {
      name: 'claude',
      run: async () => ({ agent: 'claude', ok: false, message: '', error: 'timed out' }),
    };
    const review = await runPanelReview({ panel: [failed, failed], cwd: '/w', pull });
    expect(review.outcome).toMatchObject({ status: 'error', error: 'timed out' });
    expect(review.outcome.calls).toHaveLength(2);
  });
});

describe('panelEvents', () => {
  it('records each member under its index and how the panel ended', async () => {
    const review = await runPanelReview({ panel, cwd: '/w', pull });
    const events = panelEvents({ repo: 'o/r', pull: 7, head: 'h' }, review, defaultIntentRules);
    const reports = events.filter(
      (e): e is Extract<EventDraft, { kind: 'agent/report' }> => e.kind === 'agent/report',
    );
    expect(reports.map((e) => `${e.payload.agent}#${e.payload.attempt}`)).toEqual([
      'claude#0',
      'codex#1',
      'gemini#2',
      'claude#0',
      'codex#1',
      'gemini#2',
    ]);
    const results = events.flatMap((e) => (e.kind === 'attempt/result' ? [e.payload] : []));
    expect(results.map((r) => [r.step, r.strategy, r.attempts.length])).toEqual([
      ['review', 'panel', 3],
      ['refute', 'panel', 3],
    ]);
    expect(results[0]?.findings).toEqual({ confirmed: 1, refuted: 1, disputed: 1, unverified: 0 });
  });
});
