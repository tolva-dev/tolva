/** The license fields of a distribution's core metadata, as `pip inspect` writes them. */
export interface Metadata {
  /** PEP 639 SPDX expression. */
  license_expression?: string;
  /** Free text: an SPDX id, a name, or the whole license. */
  license?: string;
  classifier?: string[];
}

/**
 * The PEP 639 expression, else a `License` field shaped as SPDX, else the license classifiers
 * (several mean any of them), else a short `License` field as a name.
 */
export function licensesOf(metadata: Metadata): string[] {
  if (metadata.license_expression) return [metadata.license_expression];
  const text = shortText(metadata.license);
  if (text && spdxShaped(text)) return [text];
  const classifiers = (metadata.classifier ?? []).flatMap(classifierLicense);
  if (classifiers.length > 0) return classifiers;
  return text ? [text] : [];
}

const classifierPrefix = /^License :: (OSI Approved :: )?/;

/** Classifiers whose license has one SPDX id; others, as `BSD License`, keep their name. */
const spdxOfClassifier: Record<string, string> = {
  'MIT License': 'MIT',
  'MIT No Attribution License (MIT-0)': 'MIT-0',
  'Apache Software License': 'Apache-2.0',
  'ISC License (ISCL)': 'ISC',
  'Mozilla Public License 2.0 (MPL 2.0)': 'MPL-2.0',
  'Python Software Foundation License': 'PSF-2.0',
  'The Unlicense (Unlicense)': 'Unlicense',
  'zlib/libpng License': 'Zlib',
  'Boost Software License 1.0 (BSL-1.0)': 'BSL-1.0',
  'CC0 1.0 Universal (CC0 1.0) Public Domain Dedication': 'CC0-1.0',
  'GNU General Public License v2 (GPLv2)': 'GPL-2.0-only',
  'GNU General Public License v3 (GPLv3)': 'GPL-3.0-only',
  'GNU Lesser General Public License v3 (LGPLv3)': 'LGPL-3.0-only',
  'GNU Affero General Public License v3': 'AGPL-3.0-only',
};

function classifierLicense(classifier: string): string[] {
  if (!classifierPrefix.test(classifier)) return [];
  const name = classifier.replace(classifierPrefix, '');
  return name === 'OSI Approved' ? [] : [spdxOfClassifier[name] ?? name];
}

/** One line of up to 100 characters; old setuptools wrote `UNKNOWN` for none. */
function shortText(license: string | undefined): string | undefined {
  const text = license?.trim();
  if (!text || text === 'UNKNOWN' || text.includes('\n')) return undefined;
  return text.length <= 100 ? text : undefined;
}

function spdxShaped(text: string): boolean {
  const id = '[A-Za-z0-9.+-]+';
  return new RegExp(`^${id}( (OR|AND|WITH) ${id})*$`).test(text.replaceAll(/[()]/g, ''));
}
