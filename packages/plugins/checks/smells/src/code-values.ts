import { smellCount } from './smells.ts';

export const emptyCatch = smellCount({
  id: 'smells/empty-catch',
  summary: 'Empty exception handlers, without even a comment, in non-test sources (raw value)',
  kind: 'empty-catch',
  unit: 'handlers',
  aspect: 'reliability',
});

export const catchAll = smellCount({
  id: 'smells/catch-all',
  summary:
    'Handlers of every exception (`except Exception`, `catch (Throwable t)`) that neither rethrow nor log, in non-test sources (raw value)',
  kind: 'catch-all',
  unit: 'handlers',
  aspect: 'reliability',
});

export const magicNumbers = smellCount({
  id: 'smells/magic-numbers',
  summary:
    'Number literals in functions that no declaration, keyword, default, or label names, in non-test sources (raw value)',
  kind: 'magic-number',
  unit: 'numbers',
});

export const longConditions = smellCount({
  id: 'smells/long-conditions',
  summary:
    'Conditions of four or more operands joined by `&&` and `||` in non-test sources (raw value)',
  kind: 'long-condition',
  unit: 'conditions',
});

export const largeSwitches = smellCount({
  id: 'smells/large-switches',
  summary: 'Switches and matches of ten or more arms in non-test sources (raw value)',
  kind: 'large-switch',
  unit: 'switches',
});

export const deepCallbacks = smellCount({
  id: 'smells/deep-callbacks',
  summary: 'Anonymous functions three deep within one another in non-test sources (raw value)',
  kind: 'deep-callback',
  unit: 'callbacks',
});

export const flagParams = smellCount({
  id: 'smells/flag-params',
  summary:
    'Positional boolean parameters of functions in non-test sources, setters left out (raw value)',
  kind: 'flag-param',
  unit: 'parameters',
});

export const unusedPrivate = smellCount({
  id: 'smells/unused-private',
  summary:
    'Private functions whose name appears nowhere else in their file, in non-test sources (raw value)',
  kind: 'unused-private',
  unit: 'functions',
});

export const dynamicEval = smellCount({
  id: 'security/dynamic-eval',
  summary:
    'Calls that run code or a shell command built at run time (`eval`, `new Function`, `exec` with a shell) in non-test sources (raw value)',
  kind: 'dynamic-eval',
  unit: 'calls',
  aspect: 'security',
});

export const dynamicImport = smellCount({
  id: 'security/dynamic-import',
  summary:
    'Imports of a module named at run time (`require(name)`, `import(name)`) in non-test sources (raw value)',
  kind: 'dynamic-import',
  unit: 'calls',
  aspect: 'security',
});
