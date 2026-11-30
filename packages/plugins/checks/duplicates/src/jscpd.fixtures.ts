/**
 * The duplicates of a JSON report recorded from jscpd 5.4.3 (`--min-tokens 25 --min-lines 3`) over
 * two TypeScript files sharing a function and a Python file repeating one, with the checkout path
 * already stripped as the tool runner does; the statistics block is left out.
 */
export const jscpdReport = `{
  "duplicates": [
    {
      "firstFile": {
        "end": 10,
        "endLoc": {
          "column": 1,
          "line": 10,
          "position": 393
        },
        "name": "src/a.ts",
        "start": 1,
        "startLoc": {
          "column": 21,
          "line": 1,
          "position": 21
        }
      },
      "format": "typescript",
      "fragment": "export function loada(items: number[]) {\\n  const total = items.reduce((sum, item) => sum + item, 0);\\n  const average = total / items.length;\\n  const max = Math.max(...items);\\n  const min = Math.min(...items);\\n  const spread = max - min;\\n  console.log('total', total, 'average', average);\\n  console.log('max', max, 'min', min, 'spread', spread);\\n  return { total, average, max, min, spread };\\n}",
      "isNew": false,
      "kind": "exact",
      "lines": 10,
      "secondFile": {
        "end": 10,
        "endLoc": {
          "column": 1,
          "line": 10,
          "position": 393
        },
        "name": "src/b.ts",
        "start": 1,
        "startLoc": {
          "column": 21,
          "line": 1,
          "position": 21
        }
      },
      "tokens": 110
    },
    {
      "firstFile": {
        "end": 9,
        "endLoc": {
          "column": 51,
          "line": 9,
          "position": 311
        },
        "name": "src/c.py",
        "start": 1,
        "startLoc": {
          "column": 8,
          "line": 1,
          "position": 8
        }
      },
      "format": "python",
      "fragment": "def load(items):\\n    total = sum(items)\\n    average = total / len(items)\\n    maximum = max(items)\\n    minimum = min(items)\\n    spread = maximum - minimum\\n    print(\\"total\\", total, \\"average\\", average)\\n    print(\\"max\\", maximum, \\"min\\", minimum, \\"spread\\", spread)\\n    return total, average, maximum, minimum, spread",
      "isNew": false,
      "kind": "exact",
      "lines": 9,
      "secondFile": {
        "end": 19,
        "endLoc": {
          "column": 51,
          "line": 19,
          "position": 625
        },
        "name": "src/c.py",
        "start": 11,
        "startLoc": {
          "column": 9,
          "line": 11,
          "position": 322
        }
      },
      "tokens": 69
    }
  ]
}
`;
