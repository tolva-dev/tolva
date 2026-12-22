import { contentStyles } from './styles-content.ts';
import { pickerStyles } from './styles-picker.ts';
import { shellStyles } from './styles-shell.ts';
import { widgetStyles } from './styles-widgets.ts';

/**
 * The page's stylesheet, from the brand tokens (docs/assets/brand/README.md): night, card, and pipe
 * grounds with sodium and ice on dark, the default; paper, ink, and amber-700 on light. Oxanium
 * heads and Inter body when installed; nothing is loaded from elsewhere. Every space, type size,
 * and table cell comes from the scales defined once here.
 */
export const styles = `:root {
  --ground: #070b14; --surface: #0d1526; --raised: #111c32; --line: #18233a; --line-strong: #2a3a5a;
  --text: #e6eef7; --muted: #8c9bb4; --accent: #ffb547; --on-accent: #03060c; --link: #a8e6ff;
  --focus: #a8e6ff; --good: #7ee2a8; --warn: #ffb547; --bad: #ff8f8f; --mark: #ffb547; --dot: #a8e6ff; --led: #a8e6ff;
  --shadow: 0 16px 40px rgb(0 0 0 / 0.45);
  --heading: 'Oxanium', 'Inter', system-ui, sans-serif; --body: 'Inter', system-ui, sans-serif;
  --mono: 'JetBrains Mono', ui-monospace, monospace; color-scheme: dark;
  --space-1: 4px; --space-2: 8px; --space-3: 12px; --space-4: 16px; --space-5: 24px; --space-6: 32px; --space-7: 48px;
  --text-xs: 12px; --text-sm: 13px; --text-base: 15px; --text-md: 17px; --text-lg: 20px; --text-xl: 26px;
  --leading: 1.55; --leading-tight: 1.25; --radius-sm: 6px; --radius: 10px;
  --cell-y: 9px; --cell-x: 14px; --sidebar: 264px; --content: 1180px;
}
:root[data-theme='light'] {
  --ground: #f7f7f5; --surface: #ffffff; --raised: #f1f2f0; --line: #e1e3e6; --line-strong: #b8bec8;
  --text: #0b1220; --muted: #4f5b6d; --accent: #b45309; --on-accent: #f7f7f5; --link: #9a4507;
  --focus: #b45309; --good: #15803d; --warn: #9a4507; --bad: #b91c1c; --mark: #0b1220; --dot: #ffb547; --led: #b45309;
  --shadow: 0 16px 40px rgb(11 18 32 / 0.14); color-scheme: light;
}
* { box-sizing: border-box; }
body { margin: 0; background: var(--ground); color: var(--text); font: var(--text-base)/var(--leading) var(--body); }
a { color: var(--link); text-underline-offset: 2px; }
a.forge { color: var(--muted); text-decoration: none; font-size: 0.85em; padding: 0 2px; } a.forge:hover { color: var(--link); }
:focus-visible { outline: 2px solid var(--focus); outline-offset: 2px; }
h1, h2, h3, .wordmark { font-family: var(--heading); font-weight: 600; letter-spacing: -0.01em; line-height: var(--leading-tight); }
h1 { font-size: var(--text-xl); margin: 0; } h2 { font-size: var(--text-lg); margin: 0; } h3 { font-size: var(--text-md); margin: 0; }
p { margin: 0; } ul { margin: 0; padding-left: var(--space-5); }
code, pre, .mono { font-family: var(--mono); font-size: var(--text-sm); }
pre { white-space: pre-wrap; word-break: break-word; background: var(--ground); border: 1px solid var(--line); padding: var(--space-2) var(--space-3); border-radius: var(--radius-sm); max-height: 360px; overflow: auto; margin: var(--space-2) 0 0; }
.sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
label { font-weight: 500; font-size: var(--text-sm); }
input, select, textarea { font: inherit; color: var(--text); background: var(--ground); border: 1px solid var(--line-strong); border-radius: var(--radius-sm); padding: 6px var(--space-2); min-height: 36px; max-width: 100%; }
button { font: inherit; font-weight: 600; min-height: 36px; padding: 6px var(--space-4); border-radius: var(--radius-sm); border: 1px solid var(--line-strong); background: transparent; color: var(--text); cursor: pointer; }
button:hover { border-color: var(--led); }
button.primary { background: var(--accent); border-color: var(--accent); color: var(--on-accent); }
button:disabled { cursor: not-allowed; opacity: 0.55; }
time { white-space: nowrap; }
${shellStyles}
${pickerStyles}
${contentStyles}
${widgetStyles}`;
