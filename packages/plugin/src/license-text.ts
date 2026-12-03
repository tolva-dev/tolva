/**
 * The SPDX expression of a license file's text, from the licenses tolva recognizes with certainty:
 * every one found, joined with AND; undefined when none is.
 */
export function spdxOfLicenseText(text: string): string | undefined {
  const flat = normalized(text);
  const ids = groups.flatMap((group) => group.find((each) => matches(each, flat))?.id ?? []);
  return ids.length > 0 ? ids.join(' AND ') : undefined;
}

interface Signature {
  id: string;
  /** Phrases, normalized, that must all appear. */
  all: string[];
  none?: string[];
  /** The phrases must open the text, as a full license's title does. */
  title?: boolean;
}

const titleLength = 200;
const gnuNotice = (name: string, version: string) =>
  `${name} as published by the free software foundation either version ${version} of the license or at your option any later version`;

/** Each group yields its first match, so a text matches a license or a stricter variant, not both. */
const groups: Signature[][] = [
  [
    { id: 'AGPL-3.0-only', all: ['gnu affero general public license version 3'], title: true },
    { id: 'LGPL-3.0-only', all: ['gnu lesser general public license version 3'], title: true },
    { id: 'LGPL-2.1-only', all: ['gnu lesser general public license version 2 1'], title: true },
    { id: 'LGPL-2.0-only', all: ['gnu library general public license version 2'], title: true },
    { id: 'GPL-3.0-only', all: ['gnu general public license version 3'], title: true },
    { id: 'GPL-2.0-only', all: ['gnu general public license version 2'], title: true },
    { id: 'LGPL-3.0-or-later', all: [gnuNotice('gnu lesser general public license', '3')] },
    { id: 'LGPL-2.1-or-later', all: [gnuNotice('gnu lesser general public license', '2 1')] },
    { id: 'GPL-3.0-or-later', all: [gnuNotice('gnu general public license', '3')] },
    { id: 'GPL-2.0-or-later', all: [gnuNotice('gnu general public license', '2')] },
  ],
  [{ id: 'MPL-2.0', all: ['mozilla public license version 2 0'] }],
  [
    { id: 'Apache-2.0', all: ['apache license version 2 0 january 2004'] },
    { id: 'Apache-2.0', all: ['licensed under the apache license version 2 0'] },
  ],
  [
    {
      id: 'MIT',
      all: [
        'permission is hereby granted free of charge to any person obtaining a copy',
        'the above copyright notice and this permission notice shall be included',
      ],
    },
  ],
  [
    { id: 'BSD-4-Clause', all: ['redistribution and use', 'all advertising materials mentioning'] },
    {
      id: 'BSD-3-Clause',
      all: ['redistribution and use', 'used to endorse or promote products derived from'],
    },
    {
      id: 'BSD-2-Clause',
      all: ['redistribution and use', 'redistributions in binary form must reproduce'],
    },
  ],
  [
    { id: 'ISC', all: [iscGrant('and or'), iscNotice()] },
    { id: 'ISC', all: [iscGrant('and'), iscNotice()] },
    { id: '0BSD', all: [iscGrant('and or')], none: [iscNotice()] },
  ],
  [
    {
      id: 'Unlicense',
      all: ['this is free and unencumbered software released into the public domain'],
    },
  ],
];

function iscGrant(conjunction: string): string {
  return `permission to use copy modify ${conjunction} distribute this software for any purpose with or without fee is hereby granted`;
}

function iscNotice(): string {
  return 'provided that the above copyright notice and this permission notice appear in all copies';
}

function matches(signature: Signature, flat: string): boolean {
  const scope = signature.title ? flat.slice(0, titleLength) : flat;
  const found = (phrase: string) => scope.includes(` ${phrase} `);
  return signature.all.every(found) && !(signature.none ?? []).some(found);
}

/** Lower case words and digits only, so line breaks, punctuation, and quotes do not matter. */
function normalized(text: string): string {
  return ` ${text.toLowerCase().replaceAll(/[^a-z0-9]+/g, ' ')} `;
}
