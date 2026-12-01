import { jsonField, jsonReleaseRegistry } from '@tolva/plugin';

/** crates.io, which refuses requests without a user agent naming a contact. */
export const cratesReleases = jsonReleaseRegistry({
  id: 'crates',
  url: (name) => `https://crates.io/api/v1/crates/${name}`,
  version: (body) => jsonField(jsonField(body, 'crate'), 'max_stable_version'),
  headers: () => ({ 'user-agent': 'tolva-tool-pins (https://github.com/tolva-dev/tolva)' }),
});
