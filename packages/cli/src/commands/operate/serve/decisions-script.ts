/**
 * The page's open decisions and their owner actions. It uses `cell` and `row` from the page script;
 * an answer posts the words `tolva decide` takes and shows the envelope it gets back.
 */
export const decisionsScript = `const actionsOn = document.body.dataset.actions === 'true';
const actionToken = () => document.querySelector('meta[name="tolva-token"]')?.content || (document.getElementById('token')?.value ?? '').trim();
const input = (placeholder) => Object.assign(document.createElement('input'), { placeholder, size: 14 });
function choiceButton(d, choice, fields) {
  const button = Object.assign(document.createElement('button'), { type: 'button', textContent: choice.verb, disabled: !actionsOn });
  if (choice.summary) button.title = choice.summary;
  button.addEventListener('click', () => answer(d, choice, fields));
  return button;
}
function actionCell(d) {
  const td = document.createElement('td');
  const fields = { argument: input('argument'), reason: input('reason (optional)') };
  const argument = d.choices.some((c) => c.argument) ? [fields.argument] : [];
  td.append(...d.choices.map((c) => choiceButton(d, c, fields)), ...argument, fields.reason);
  return td;
}
function answerBody(d, choice, { argument, reason }) {
  const arg = choice.argument ? argument.value.trim() : '';
  const why = reason.value.trim();
  return { repo: d.repo, number: d.number, verb: choice.verb, ...(arg && { argument: arg }), ...(why && { reason: why }) };
}
function answerText(envelope) {
  const r = envelope.result;
  if (!r) return envelope.errors?.[0]?.message ?? 'no answer';
  return r.url ? 'Posted ' + r.command + ' (' + r.url + '); decision ' + (r.resolution?.state ?? 'not read back') : 'Would post ' + r.command;
}
async function answer(d, choice, fields) {
  const body = answerBody(d, choice, fields);
  const words = ['/tolva', body.verb, body.argument, body.reason].filter(Boolean).join(' ');
  if (!confirm('Post "' + words + '" on ' + d.repo + '#' + d.number + ' as you?')) return;
  const headers = { 'content-type': 'application/json', 'x-tolva-token': actionToken() };
  const response = await fetch('/api/stage:decide', { method: 'POST', headers, body: JSON.stringify(body) });
  document.getElementById('decide-status').textContent = answerText(await response.json().catch(() => ({})));
  loadDecisions(document.getElementById('repo').value.trim());
}
const decisionCells = (d) => [cell(d.repo + '#' + d.number), cell(d.topic), cell(d.question), cell(d.live === 'open' ? d.askedAt : 'unchecked: ' + (d.note ?? ''), 'muted'), actionCell(d)];
async function loadDecisions(repo) {
  const envelope = await (await fetch('/api/operate:decisions?' + new URLSearchParams(repo ? { repo } : {}))).json();
  document.getElementById('decisions').replaceChildren(...(envelope.result?.decisions ?? []).map((d) => row(decisionCells(d))));
}`;
