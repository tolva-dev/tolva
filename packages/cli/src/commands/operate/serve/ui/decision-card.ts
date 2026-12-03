import type { OpenEntry } from '../../decisions/live.ts';
import { href, html, link, time, type Html } from './html.ts';
import { badge } from './parts.ts';

/**
 * One decision with a submit button per answer, an argument field when an answer takes one, and a
 * reason. The buttons start disabled; the page script enables them where answers can be posted.
 */
export function decisionCard(decision: OpenEntry, index: number): Html {
  const id = `d${index}`;
  return html`<article class="card decision" aria-labelledby="${id}-q">
    <p class="muted">
      ${where(decision)} · ${badge(decision.topic)}
      ${decision.live === 'open' ? '' : badge('unchecked')}
    </p>
    <h3 id="${id}-q">${decision.question}</h3>
    <p class="muted">
      Asked
      ${time(decision.askedAt)}${defaultText(decision)}${decision.note ? html` · ${decision.note}` : ''}
    </p>
    <form
      class="decision"
      method="post"
      action="/api/stage:decide"
      data-repo="${decision.repo}"
      data-number="${decision.number}"
    >
      ${fields(decision, id)}
      <fieldset>
        <legend class="sr-only">Answer</legend>
        ${decision.choices.map(choiceButton)}
      </fieldset>
      <p class="muted" role="status" aria-live="polite"></p>
    </form>
  </article>`;
}

function where(decision: OpenEntry): Html {
  const text = `${decision.repo}#${decision.number}`;
  return decision.where.startsWith('pull/')
    ? link(href('/pull', { repo: decision.repo, number: decision.number }), text)
    : html`<span>${text}</span>`;
}

function fields(decision: OpenEntry, id: string): Html {
  const argument = decision.choices.some((choice) => choice.argument)
    ? html`<label for="${id}-arg"
          >Argument
          <span class="muted"
            >(for
            ${decision.choices
              .filter((c) => c.argument)
              .map((c) => c.verb)
              .join(', ')})</span
          ></label
        >
        <input id="${id}-arg" name="argument" autocomplete="off" maxlength="200" />`
    : '';
  return html`<div class="fields">
    ${argument}
    <label for="${id}-why">Reason <span class="muted">(optional)</span></label>
    <textarea id="${id}-why" name="reason" rows="2" maxlength="2000"></textarea>
  </div>`;
}

function choiceButton(choice: OpenEntry['choices'][number], index: number): Html {
  const cls = index === 0 ? 'primary' : '';
  return html`<button
    type="submit"
    class="${cls}"
    name="verb"
    value="${choice.verb}"
    data-argument="${String(choice.argument)}"
    title="${choice.summary ?? ''}"
    disabled
  >
    ${choice.verb}
  </button>`;
}

function defaultText({ default: fallback }: OpenEntry): Html | string {
  if (!fallback?.verb) return '';
  const after = fallback.afterDays === undefined ? '' : ` after ${fallback.afterDays} days`;
  return html` · default: <code>${fallback.verb}</code>${after}`;
}
