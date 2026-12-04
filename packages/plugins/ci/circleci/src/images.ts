/**
 * CircleCI convenience images by runtime, pinned by digest so a job runs the image init saw; tolva's
 * own jobs run in `node`, which `npx` needs.
 */
export const images: Readonly<Record<string, string>> = {
  node: 'cimg/node:24.23.0@sha256:b1f0dd3dd37dc137be1503e26b1aacf5100921ffedfd4263a82e04fc0a951d5f',
  go: 'cimg/go:1.27.4@sha256:2d2d629e6e5a8f18924e1b6cd9d44312a9d3bc1a6cdb71dfec6927b6bb5db0fb',
  python:
    'cimg/python:3.13.18@sha256:9f006263378fea9e9aca04cbcc05f343ccf589a53127e07ad40fb55e50144329',
};

/** The `docker` executor lines of a job running in the image. */
export function docker(image: string): string[] {
  return ['    docker:', `      - image: ${image}`];
}
