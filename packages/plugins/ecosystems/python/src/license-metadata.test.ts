import { describe, expect, it } from 'vitest';
import { licensesOf } from './license-metadata.ts';

const mit = 'License :: OSI Approved :: MIT License';
const bsd = 'License :: OSI Approved :: BSD License';

describe('licensesOf', () => {
  it.each([
    ['the PEP 639 expression first', { license_expression: 'MIT', license: 'BSD' }, ['MIT']],
    [
      'an SPDX-shaped License field',
      { license: 'Apache-2.0 OR BSD-2-Clause' },
      ['Apache-2.0 OR BSD-2-Clause'],
    ],
    [
      'classifiers over a free-text name',
      { license: 'Apache 2.0', classifier: ['License :: OSI Approved :: Apache Software License'] },
      ['Apache-2.0'],
    ],
    [
      'classifiers over the whole license text',
      { license: 'MIT License\n\nCopyright', classifier: [mit] },
      ['MIT'],
    ],
    [
      'each license classifier as an alternative',
      { classifier: [bsd, mit] },
      ['BSD License', 'MIT'],
    ],
    ['classifiers outside OSI', { classifier: ['License :: Public Domain'] }, ['Public Domain']],
    ['no license from the bare OSI classifier', { classifier: ['License :: OSI Approved'] }, []],
    [
      'a short free-text name without classifiers',
      { license: 'Apache License 2.0' },
      ['Apache License 2.0'],
    ],
    ['UNKNOWN as none', { license: 'UNKNOWN', classifier: ['Topic :: Utilities'] }, []],
    ['a long single line as none', { license: 'x '.repeat(60) }, []],
  ])('reads %s', (_case, metadata, licenses) => {
    expect(licensesOf(metadata)).toEqual(licenses);
  });
});
