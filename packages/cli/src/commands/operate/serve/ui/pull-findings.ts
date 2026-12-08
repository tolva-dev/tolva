import { commitLink, fileLink, unlinked, type RepoLinks } from './forge-links.ts';
import { html, outsideUrl, time, type Html } from './html.ts';
import { badge, empty, section, table } from './parts.ts';
import { effectOrder, type EventOf } from './pull-model.ts';

type Verdict = EventOf<'verdict'>;
type Finding = EventOf<'finding'>['payload']['finding'];

/** A repository's links and the head its findings were recorded on. */
export type HeadLinks = RepoLinks & { head?: string | undefined };

const effectTitles = {
  reject: 'Closes the pull request',
  block: 'Blocking',
  decide: 'Needs your decision',
  inform: 'For information',
};

/** The newest verdict of each status on the head. */
export function verdictSection(
  verdicts: Verdict[],
  head: string | undefined,
  { repo, links } = unlinked,
): Html {
  const rows = verdicts.map((event) => [
    event.payload.status,
    badge(event.payload.verdict),
    event.version ? commitLink(links, repo, event.version) : html`<code>-</code>`,
    effectOrder
      .map((effect) => `${event.payload.findings[effect]?.length ?? 0} ${effect}`)
      .join(', '),
    time(event.at),
  ]);
  return section(
    'Verdict',
    table({
      caption: 'Verdicts on the head',
      head: ['Status', 'Verdict', 'Head', 'Findings', 'At'],
      rows,
      none: head ? 'No verdict on this head yet.' : 'No verdict recorded for this pull request.',
    }),
  );
}

/** The findings of those verdicts, grouped by what they do to the verdict. */
export function findingsSection(findings: Finding[], at: HeadLinks = unlinked): Html {
  const groups = effectOrder.map((effect) => ({
    effect,
    items: findings.filter((finding) => finding.effect === effect),
  }));
  const shown = groups.filter((group) => group.items.length > 0);
  return section(
    'Findings',
    shown.length === 0
      ? empty('No findings.')
      : shown.map(
          ({ effect, items }) =>
            html`<h3>${effectTitles[effect]} (${items.length})</h3>
              ${findingTable(effect, items, at)}`,
        ),
  );
}

function findingTable(effect: string, items: Finding[], at: HeadLinks): Html {
  return table({
    caption: `${effectTitles[effect as keyof typeof effectTitles]} findings`,
    head: ['Severity', 'Kind', 'Subject', 'Message', 'Evidence'],
    rows: items.map((finding) => [
      badge(finding.severity),
      html`<code>${finding.kind}</code>`,
      finding.subject,
      html`${finding.message}${finding.because ? html`<br /><span class="muted">${finding.because}</span>` : ''}`,
      evidence(finding.evidence, at),
    ]),
    none: '',
  });
}

function evidence(found: Finding['evidence'], { repo, links, head }: HeadLinks): Html {
  if (!found) return html`<span class="muted">-</span>`;
  const place = found.path
    ? fileLink(links, repo, { ref: head, path: found.path, line: found.line })
    : '';
  const url = outsideUrl(found.url);
  return html`${place}${url ? html` <a href="${url}" target="_blank" rel="noopener noreferrer">link</a>` : ''}`;
}
