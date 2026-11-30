/** shellcheck 0.11.0 -f json1 over recordedScripts, with checkout paths made relative as the tool runner does. */
export const shellcheckOutput = String.raw`{"comments":[{"file":"scripts/deploy.sh","line":3,"endLine":3,"column":1,"endColumn":8,"level":"warning","code":2164,"message":"Use 'cd ... || exit' or 'cd ... || return' in case cd fails.","fix":{"replacements":[{"column":8,"endColumn":8,"endLine":3,"insertionPoint":"beforeStart","line":3,"precedence":5,"replacement":" || exit"}]}},{"file":"scripts/deploy.sh","line":3,"endLine":3,"column":4,"endColumn":8,"level":"info","code":2086,"message":"Double quote to prevent globbing and word splitting.","fix":{"replacements":[{"column":4,"endColumn":4,"endLine":3,"insertionPoint":"afterEnd","line":3,"precedence":7,"replacement":"\""},{"column":8,"endColumn":8,"endLine":3,"insertionPoint":"beforeStart","line":3,"precedence":7,"replacement":"\""}]}},{"file":"scripts/deploy.sh","line":4,"endLine":4,"column":10,"endColumn":21,"level":"error","code":2045,"message":"Iterating over ls output is fragile. Use globs.","fix":null},{"file":"scripts/deploy.sh","line":4,"endLine":4,"column":15,"endColumn":16,"level":"info","code":2035,"message":"Use ./*glob* or -- *glob* so names with dashes won't become options.","fix":null},{"file":"scripts/deploy.sh","line":5,"endLine":5,"column":8,"endColumn":10,"level":"info","code":2086,"message":"Double quote to prevent globbing and word splitting.","fix":{"replacements":[{"column":8,"endColumn":8,"endLine":5,"insertionPoint":"afterEnd","line":5,"precedence":10,"replacement":"\""},{"column":10,"endColumn":10,"endLine":5,"insertionPoint":"beforeStart","line":5,"precedence":10,"replacement":"\""}]}},{"file":"scripts/deploy.sh","line":7,"endLine":7,"column":3,"endColumn":7,"level":"info","code":2086,"message":"Double quote to prevent globbing and word splitting.","fix":{"replacements":[{"column":3,"endColumn":3,"endLine":7,"insertionPoint":"afterEnd","line":7,"precedence":9,"replacement":"\""},{"column":7,"endColumn":7,"endLine":7,"insertionPoint":"beforeStart","line":7,"precedence":9,"replacement":"\""}]}},{"file":"scripts/deploy.sh","line":7,"endLine":7,"column":8,"endColumn":10,"level":"warning","code":3014,"message":"In POSIX sh, == in place of = is undefined.","fix":null}]}
`;

/** The scripts shellcheckOutput was recorded over. */
export const recordedScripts: Record<string, string> = {
  'scripts/deploy.sh': [
    '#!/bin/sh',
    'dir=$1',
    'cd $dir',
    'for f in $(ls *.txt); do',
    '  echo $f',
    'done',
    '[ $dir == "x" ] && echo same',
    '',
  ].join('\n'),
  'scripts/ok.sh': '#!/bin/bash\nset -euo pipefail\necho "fine"\n',
};
