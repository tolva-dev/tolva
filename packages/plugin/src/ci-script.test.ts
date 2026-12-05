import { describe, expect, it } from 'vitest';
import { asRoot, ciScriptItem, ciScripts } from './ci-script.ts';

describe('ciScriptItem', () => {
  it.each([
    ['make test', 2, ['  - make test']],
    ['echo "a: b"', 4, ['    - |', '      echo "a: b"']],
    ['a\n\nb', 2, ['  - |', '    a', '', '    b']],
  ])('writes %j at %i spaces', (command, indent, lines) => {
    expect(ciScriptItem(command, indent)).toEqual(lines);
  });
});

describe('ciScripts', () => {
  it('moves steps that run after a failure to after, keeping comments and names', () => {
    const steps = [
      '      # setup',
      '      - name: Test',
      '        run: npm test',
      '      - if: ${{ always() }}',
      '        run: collect',
    ];
    expect(ciScripts(steps, 2)).toEqual({
      script: ['  # setup', '  # Test', '  - npm test'],
      after: ['  - collect'],
    });
  });
});

describe('asRoot', () => {
  it('drops sudo', () => {
    expect(asRoot(['sudo apt-get install x', 'make'])).toEqual(['apt-get install x', 'make']);
  });
});
