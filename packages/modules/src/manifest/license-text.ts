const signatures: [string, string[]][] = [
  ['MIT', ['Permission is hereby granted, free of charge']],
  ['ISC', ['Permission to use, copy, modify, and/or distribute this software for any']],
  ['Apache-2.0', ['Apache License', 'Version 2.0']],
  ['BSD-3-Clause', ['Redistribution and use in source and binary forms', 'Neither the name']],
  ['BSD-2-Clause', ['Redistribution and use in source and binary forms']],
  ['GPL-3.0-only', ['GNU GENERAL PUBLIC LICENSE', 'Version 3']],
  ['MPL-2.0', ['Mozilla Public License Version 2.0']],
  ['Unlicense', ['This is free and unencumbered software']],
];

/** The SPDX id of a license text tolva recognizes with certainty, or undefined. */
export function spdxOf(text: string): string | undefined {
  const flat = text.replaceAll(/\s+/g, ' ');
  return signatures.find(([, phrases]) => phrases.every((phrase) => flat.includes(phrase)))?.[0];
}
