import { describe, expect, it } from 'vitest';
import { spdxOfLicenseText } from './license-text.ts';

const mit = [
  'Permission is hereby granted, free of charge, to any person obtaining a copy',
  'of this software ... The above copyright notice and this permission notice shall be included',
].join('\n');
const bsd = 'Redistribution and use in source and binary forms, with or without modification';
const bsd2 = `${bsd}\n2. Redistributions in binary form must reproduce the above copyright notice`;
const bsd3 = `${bsd2}\n3. Neither the name of the copyright holder nor the names of its\ncontributors may be used to endorse or promote products derived from this software`;
const isc = (grant: string, notice = true) =>
  `Permission to use, copy, modify, ${grant} distribute this software for any\npurpose with or without fee is hereby granted${notice ? ', provided that the above\ncopyright notice and this permission notice appear in all copies' : ''}.`;
const gnu = (name: string, version: string) =>
  `under the terms of the ${name} as published by\nthe Free Software Foundation, either version ${version} of the License, or\n(at your option) any later version.`;

describe('spdxOfLicenseText', () => {
  it.each([
    ['MIT', mit, 'MIT'],
    ['MIT without its condition', mit.split('\n')[0], undefined],
    ['Apache-2.0 in full', '   Apache License\n   Version 2.0, January 2004', 'Apache-2.0'],
    [
      'an Apache-2.0 notice',
      'Licensed under the Apache License, Version 2.0 (the "License")',
      'Apache-2.0',
    ],
    ['BSD-2-Clause', bsd2, 'BSD-2-Clause'],
    ['BSD-3-Clause over BSD-2-Clause', bsd3, 'BSD-3-Clause'],
    ['BSD-4-Clause', `${bsd3}\nAll advertising materials mentioning features`, 'BSD-4-Clause'],
    ['ISC', isc('and/or'), 'ISC'],
    ['the older ISC wording', isc('and'), 'ISC'],
    ['0BSD, the ISC grant without its notice', isc('and/or', false), '0BSD'],
    ['MPL-2.0', 'Mozilla Public License Version 2.0\n==================', 'MPL-2.0'],
    ['MPL-2.0 titled with a comma', 'Mozilla Public License, version 2.0', 'MPL-2.0'],
    [
      'Unlicense',
      'This is free and unencumbered software released into the public domain.',
      'Unlicense',
    ],
    ['GPL-3.0 in full', '  GNU GENERAL PUBLIC LICENSE\n  Version 3, 29 June 2007', 'GPL-3.0-only'],
    ['GPL-2.0 in full', '  GNU GENERAL PUBLIC LICENSE\n  Version 2, June 1991', 'GPL-2.0-only'],
    [
      'LGPL-2.1 in full',
      'GNU LESSER GENERAL PUBLIC LICENSE\nVersion 2.1, February 1999',
      'LGPL-2.1-only',
    ],
    [
      'LGPL-3.0 in full',
      'GNU LESSER GENERAL PUBLIC LICENSE\nVersion 3, 29 June 2007',
      'LGPL-3.0-only',
    ],
    [
      'LGPL-2.0 in full',
      'GNU LIBRARY GENERAL PUBLIC LICENSE\nVersion 2, June 1991',
      'LGPL-2.0-only',
    ],
    [
      'AGPL-3.0 in full',
      'GNU AFFERO GENERAL PUBLIC LICENSE\nVersion 3, 19 November 2007',
      'AGPL-3.0-only',
    ],
    ['a GPL-3.0 notice', gnu('GNU General Public License', '3'), 'GPL-3.0-or-later'],
    ['a GPL-2.0 notice', gnu('GNU General Public License', '2'), 'GPL-2.0-or-later'],
    ['an LGPL-2.1 notice', gnu('GNU Lesser General Public License', '2.1'), 'LGPL-2.1-or-later'],
    [
      'a GPL title away from the top',
      `${'x '.repeat(200)}GNU GENERAL PUBLIC LICENSE Version 3`,
      undefined,
    ],
    [
      'the full text over its own notice',
      `GNU GENERAL PUBLIC LICENSE Version 3\n${gnu('GNU General Public License', '3')}`,
      'GPL-3.0-only',
    ],
    [
      'several licenses in one file',
      `${mit}\n\nLicensed under the Apache License, Version 2.0`,
      'Apache-2.0 AND MIT',
    ],
    ['a version only as a prefix', 'GNU GENERAL PUBLIC LICENSE Version 30', undefined],
    ['an unknown text', 'All rights reserved.', undefined],
  ])('recognizes %s', (_case, text, expected) => {
    expect(spdxOfLicenseText(text ?? '')).toBe(expected);
  });
});
