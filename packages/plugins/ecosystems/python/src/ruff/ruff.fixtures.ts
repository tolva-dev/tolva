/** ruff 0.17.6 `check --output-format json --no-cache --no-respect-gitignore --exit-zero` over recordedPython, with checkout paths made relative as the tool runner does. */
export const ruffOutput = JSON.stringify([
  {
    cell: null,
    code: 'F401',
    end_location: {
      column: 10,
      row: 1,
    },
    filename: 'pkg/app.py',
    fix: {
      applicability: 'safe',
      edits: [
        {
          content: '',
          end_location: {
            column: 1,
            row: 2,
          },
          location: {
            column: 1,
            row: 1,
          },
        },
      ],
      message: 'Remove unused import: `os`',
    },
    location: {
      column: 8,
      row: 1,
    },
    message: '`os` imported but unused',
    name: 'unused-import',
    noqa_row: 1,
    severity: 'error',
    url: 'https://docs.astral.sh/ruff/rules/unused-import',
  },
  {
    cell: null,
    code: 'F401',
    end_location: {
      column: 11,
      row: 2,
    },
    filename: 'pkg/app.py',
    fix: {
      applicability: 'safe',
      edits: [
        {
          content: '',
          end_location: {
            column: 1,
            row: 3,
          },
          location: {
            column: 1,
            row: 2,
          },
        },
      ],
      message: 'Remove unused import: `sys`',
    },
    location: {
      column: 8,
      row: 2,
    },
    message: '`sys` imported but unused',
    name: 'unused-import',
    noqa_row: 2,
    severity: 'error',
    url: 'https://docs.astral.sh/ruff/rules/unused-import',
  },
  {
    cell: null,
    code: 'UP035',
    end_location: {
      column: 24,
      row: 3,
    },
    filename: 'pkg/app.py',
    fix: null,
    location: {
      column: 1,
      row: 3,
    },
    message: '`typing.List` is deprecated, use `list` instead',
    name: 'deprecated-import',
    noqa_row: 3,
    severity: 'error',
    url: 'https://docs.astral.sh/ruff/rules/deprecated-import',
  },
  {
    cell: null,
    code: 'UP006',
    end_location: {
      column: 23,
      row: 6,
    },
    filename: 'pkg/app.py',
    fix: {
      applicability: 'safe',
      edits: [
        {
          content: 'list',
          end_location: {
            column: 23,
            row: 6,
          },
          location: {
            column: 19,
            row: 6,
          },
        },
      ],
      message: 'Replace with `list`',
    },
    location: {
      column: 19,
      row: 6,
    },
    message: 'Use `list` instead of `List` for type annotation',
    name: 'non-pep585-annotation',
    noqa_row: 6,
    severity: 'error',
    url: 'https://docs.astral.sh/ruff/rules/non-pep585-annotation',
  },
  {
    cell: null,
    code: 'E711',
    end_location: {
      column: 22,
      row: 10,
    },
    filename: 'pkg/app.py',
    fix: {
      applicability: 'unsafe',
      edits: [
        {
          content: 'result is None',
          end_location: {
            column: 22,
            row: 10,
          },
          location: {
            column: 8,
            row: 10,
          },
        },
      ],
      message: 'Replace with `cond is None`',
    },
    location: {
      column: 18,
      row: 10,
    },
    message: 'Comparison to `None` should be `cond is None`',
    name: 'none-comparison',
    noqa_row: 10,
    severity: 'error',
    url: 'https://docs.astral.sh/ruff/rules/none-comparison',
  },
  {
    cell: null,
    code: 'B006',
    end_location: {
      column: 19,
      row: 15,
    },
    filename: 'pkg/app.py',
    fix: {
      applicability: 'unsafe',
      edits: [
        {
          content: 'None',
          end_location: {
            column: 19,
            row: 15,
          },
          location: {
            column: 17,
            row: 15,
          },
        },
        {
          content: '    if items is None:\n        items = []\n',
          end_location: {
            column: 1,
            row: 16,
          },
          location: {
            column: 1,
            row: 16,
          },
        },
      ],
      message: 'Replace with `None`; initialize within function',
    },
    location: {
      column: 17,
      row: 15,
    },
    message: 'Do not use mutable data structures for argument defaults',
    name: 'mutable-argument-default',
    noqa_row: 15,
    severity: 'error',
    url: 'https://docs.astral.sh/ruff/rules/mutable-argument-default',
  },
  {
    cell: null,
    code: 'E722',
    end_location: {
      column: 11,
      row: 18,
    },
    filename: 'pkg/app.py',
    fix: null,
    location: {
      column: 5,
      row: 18,
    },
    message: 'Do not use bare `except`',
    name: 'bare-except',
    noqa_row: 18,
    severity: 'error',
    url: 'https://docs.astral.sh/ruff/rules/bare-except',
  },
  {
    cell: null,
    code: 'UP006',
    end_location: {
      column: 22,
      row: 22,
    },
    filename: 'pkg/app.py',
    fix: {
      applicability: 'safe',
      edits: [
        {
          content: 'list',
          end_location: {
            column: 22,
            row: 22,
          },
          location: {
            column: 18,
            row: 22,
          },
        },
      ],
      message: 'Replace with `list`',
    },
    location: {
      column: 18,
      row: 22,
    },
    message: 'Use `list` instead of `List` for type annotation',
    name: 'non-pep585-annotation',
    noqa_row: 22,
    severity: 'error',
    url: 'https://docs.astral.sh/ruff/rules/non-pep585-annotation',
  },
]);

/** The files the output above was recorded over. */
export const recordedPython: Record<string, string> = {
  'pyproject.toml':
    '[project]\nname = "demo"\nversion = "0.1.0"\n\n[tool.ruff.lint]\nselect = ["E", "F", "UP", "B"]\n',
  'pkg/app.py':
    'import os\nimport sys\nfrom typing import List\n\n\ndef total(values: List[int]) -> int:\n    result = 0\n    for v in values:\n        result += v\n    if result == None:\n        return 0\n    return result\n\n\ndef risky(items=[]):\n    try:\n        return items[0]\n    except:\n        return None\n\n\ndef grüße(names: List[str]) -> str:\n    return "héllo " + ", ".join(names)\n',
  'pkg/ok.py': 'print("ok")\n',
};
