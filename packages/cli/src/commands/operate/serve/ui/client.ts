import { disclosureScript } from './client-disclosures.ts';

/**
 * The page's one script, served as `/assets/app.js` so the page can forbid inline script: the theme
 * switch, the sidebar, the repository selector and categories, answering a decision (posting the words
 * `tolva decide` takes), and the periodic refresh.
 * Every page reads fine without it; only answering needs it.
 */
export const clientScript = `(() => {
const root = document.documentElement;
const stored = () => { try { return localStorage.getItem('tolva-theme'); } catch { return null; } };
const store = (theme) => { try { localStorage.setItem('tolva-theme', theme); } catch {} };
root.dataset.theme = stored() === 'light' ? 'light' : 'dark';

function themeButton() {
  const button = document.getElementById('theme');
  if (!button) return;
  const show = () => { const light = root.dataset.theme === 'light'; button.setAttribute('aria-pressed', String(light)); button.textContent = light ? 'Dark theme' : 'Light theme'; };
  button.hidden = false;
  show();
  button.addEventListener('click', () => { root.dataset.theme = root.dataset.theme === 'light' ? 'dark' : 'light'; store(root.dataset.theme); show(); });
}

const token = () => document.querySelector('meta[name="tolva-token"]')?.content || (document.getElementById('token')?.value ?? '').trim();
function answerBody(form, verb) {
  const data = new FormData(form);
  const argument = String(data.get('argument') ?? '').trim();
  const reason = String(data.get('reason') ?? '').trim();
  const takes = form.querySelector('button[value="' + CSS.escape(verb) + '"]')?.dataset.argument === 'true';
  return { repo: form.dataset.repo, number: Number(form.dataset.number), verb, ...(takes && argument && { argument }), ...(reason && { reason }) };
}
function answerText(envelope) {
  const r = envelope.result;
  if (!r) return envelope.errors?.[0]?.message ?? 'No answer came back.';
  return r.url ? 'Posted ' + r.command + ' (' + r.url + '); the decision is ' + (r.resolution?.state ?? 'not read back yet') + '.' : 'Would post ' + r.command + ' (dry run).';
}
async function answer(event) {
  const form = event.target.closest('form.decision');
  if (!form) return;
  event.preventDefault();
  const body = answerBody(form, event.submitter?.value ?? '');
  const words = ['/tolva', body.verb, body.argument, body.reason].filter(Boolean).join(' ');
  if (!confirm('Post "' + words + '" on ' + body.repo + '#' + body.number + ' as you?')) return;
  const status = form.querySelector('[role="status"]');
  status.textContent = 'Posting…';
  const headers = { 'content-type': 'application/json', 'x-tolva-token': token() };
  const response = await fetch('/api/stage:decide', { method: 'POST', headers, body: JSON.stringify(body) }).catch(() => undefined);
  status.textContent = response ? answerText(await response.json().catch(() => ({}))) : 'The server could not be reached.';
}
${disclosureScript}
function refresh() {
  const seconds = Number(document.body.dataset.refresh || 0);
  if (!seconds) return;
  const busy = () => document.hidden || document.activeElement?.matches('input, select, textarea, button, summary') || document.querySelector('details[open]:not(.category)') || drawerOpen();
  const drawerOpen = () => document.getElementById('nav-toggle')?.checked && !matchMedia('(min-width: 961px)').matches;
  setInterval(() => { if (!busy()) location.reload(); }, seconds * 1000);
}

document.addEventListener('DOMContentLoaded', () => {
  themeButton();
  picker();
  sidebarToggle();
  categories();
  document.querySelectorAll('form.decision button[type="submit"]').forEach((button) => { button.disabled = document.body.dataset.actions !== 'true'; });
  document.addEventListener('submit', answer);
  refresh();
});
})();
`;
