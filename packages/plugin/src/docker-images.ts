/**
 * Docker official images by runtime, pinned by digest so a CI job runs the image init saw; tolva's
 * own jobs run in `node`, which `npx` needs. They run as root, so setup commands drop `sudo`.
 */
export const dockerImages: Readonly<Record<string, string>> = {
  node: 'node:24.23.0@sha256:cc20f01f0ea153efb1ec65804424f45637920784bba93874171d228c386fcb5f',
  go: 'golang:1.27.4@sha256:6c84d962396dfb090cedb41e7ec9e9f979888641bb159a317a2bcb11c4f99bd5',
  python: 'python:3.13.18@sha256:0bb0e853c470a5226d6c32322c4acf37db1d13ec430f053b1967fa1b29e8210c',
};

/** What an image lacks that the recipes' commands use, installed before the runtime's setup. */
export const dockerImageSetup: Readonly<Record<string, string[]>> = {
  go: ['apt-get update -qq && apt-get install -y -qq jq'],
};
