import { execFileSync } from 'node:child_process';

const bumps = ['patch', 'minor', 'major'] as const;
type Bump = (typeof bumps)[number];

const bump = process.argv[2] as Bump;
if (!bumps.includes(bump)) throw new Error(`bump must be one of ${bumps.join(', ')}`);

const tags = execFileSync('git', ['tag', '--list', 'v*', '--sort=-v:refname'], {
  encoding: 'utf8',
});
const latest = tags.split('\n').find((tag) => /^v\d+\.\d+\.\d+$/.test(tag)) ?? 'v0.0.1';
const [major = 0, minor = 0, patch = 0] = latest.slice(1).split('.').map(Number);
const next = {
  patch: [major, minor, patch + 1],
  minor: [major, minor + 1, 0],
  major: [major + 1, 0, 0],
}[bump].join('.');

process.stdout.write(`version=${next}\n`);
