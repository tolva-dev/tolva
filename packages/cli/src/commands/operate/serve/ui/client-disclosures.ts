/**
 * The disclosures' part of `/assets/app.js`. The repository selector: typing filters the list, the
 * arrow keys move through what is shown, Enter opens the one match, Escape and a click outside
 * close it. Indicator categories: each keeps the state it was toggled to across refreshes. The
 * sidebar: collapsed on a wide screen it stays collapsed; open as a drawer, Escape closes it.
 */
export const disclosureScript = `
function picker() {
  const menu = document.getElementById('picker');
  const input = document.getElementById('repo');
  if (!menu || !input) return;
  const choices = [...menu.querySelectorAll('.picker-choice')];
  const shown = () => choices.filter((choice) => !choice.closest('li').hidden);
  const filter = () => {
    const words = input.value.trim().toLowerCase().split(/\\s+/).filter(Boolean);
    choices.forEach((choice) => {
      const repo = choice.dataset.repo.toLowerCase();
      choice.closest('li').hidden = words.length > 0 && (!repo || !words.every((word) => repo.includes(word)));
    });
    menu.querySelectorAll('.picker-group').forEach((group) => { group.hidden = !group.querySelector('li:not([hidden]) .picker-choice'); });
    menu.querySelector('.picker-none').hidden = shown().length > 0;
  };
  const move = (step) => {
    const list = shown();
    const at = list.indexOf(document.activeElement);
    list[at === -1 ? (step > 0 ? 0 : list.length - 1) : Math.min(Math.max(at + step, 0), list.length - 1)]?.focus();
  };
  const keys = {
    ArrowDown: () => move(1), ArrowUp: () => move(-1),
    Home: () => shown()[0]?.focus(), End: () => shown().at(-1)?.focus(),
    Escape: () => { menu.open = false; menu.querySelector('summary').focus(); },
  };
  menu.addEventListener('keydown', (event) => {
    const key = keys[event.key];
    if (!key || (event.target === input && (event.key === 'Home' || event.key === 'End'))) return;
    event.preventDefault();
    key();
  });
  input.form.addEventListener('submit', (event) => {
    const only = shown().filter((choice) => choice.dataset.repo);
    if (input.value.trim() && only.length === 1) { event.preventDefault(); location.href = only[0].href; }
  });
  input.addEventListener('input', filter);
  menu.addEventListener('toggle', () => { if (menu.open) input.focus(); });
  document.addEventListener('click', (event) => { if (menu.open && !menu.contains(event.target)) menu.open = false; });
}

function categories() {
  const key = (category) => 'tolva-category-' + category.id;
  const read = (category) => { try { return sessionStorage.getItem(key(category)); } catch { return null; } };
  const write = (category) => { try { sessionStorage.setItem(key(category), category.open ? 'open' : 'closed'); } catch {} };
  document.querySelectorAll('details.category').forEach((category) => {
    const state = read(category);
    if (state) category.open = state === 'open';
    category.addEventListener('toggle', () => write(category));
  });
  const reveal = () => { const target = location.hash && document.getElementById(location.hash.slice(1)); if (target?.matches('details.category')) target.open = true; };
  addEventListener('hashchange', reveal);
  reveal();
}

function sidebarToggle() {
  const toggle = document.getElementById('nav-toggle');
  if (!toggle) return;
  const wide = () => matchMedia('(min-width: 961px)').matches;
  try { if (wide() && localStorage.getItem('tolva-sidebar') === 'collapsed') toggle.checked = true; } catch {}
  toggle.addEventListener('change', () => { if (wide()) try { localStorage.setItem('tolva-sidebar', toggle.checked ? 'collapsed' : 'open'); } catch {} });
  document.addEventListener('keydown', (event) => { if (event.key === 'Escape' && toggle.checked && !wide()) toggle.checked = false; });
}
`;
