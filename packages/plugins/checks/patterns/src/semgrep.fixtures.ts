/**
 * semgrep 1.187.0 `scan --json` with each rule file of recordedRepository as `--config`, its paths
 * made relative as the tool runner does; the scratch directory in the rule ids is renamed to the
 * runner's shape and the `time` profile left out.
 */
export const semgrepOutput = String.raw`{"version":"1.187.0","results":[{"check_id":"tmp.tolva-tool-a1b2c3.tree.strict-equality","path":"src/app.js","start":{"line":2,"col":5,"offset":35},"end":{"line":2,"col":19,"offset":49},"extra":{"message":"Use === instead of ==","fix":"(input === 'run')","metadata":{},"severity":"WARNING","fingerprint":"requires login","lines":"requires login","validation_state":"NO_VALIDATOR","engine_kind":"OSS"}},{"check_id":"tmp.tolva-tool-a1b2c3.tree.no-eval","path":"src/app.js","start":{"line":3,"col":3,"offset":55},"end":{"line":3,"col":14,"offset":66},"extra":{"message":"Do not call eval","metadata":{"category":"security"},"severity":"ERROR","fingerprint":"requires login","lines":"requires login","validation_state":"NO_VALIDATOR","engine_kind":"OSS"}},{"check_id":"tmp.tolva-tool-a1b2c3.tree.strict-equality","path":"src/app.js","start":{"line":5,"col":25,"offset":94},"end":{"line":5,"col":39,"offset":108},"extra":{"message":"Use === instead of ==","fix":"(café === input)","metadata":{},"severity":"WARNING","fingerprint":"requires login","lines":"requires login","validation_state":"NO_VALIDATOR","engine_kind":"OSS"}},{"check_id":"tmp.tolva-tool-a1b2c3.tree..semgrep.print-call","path":"src/main.py","start":{"line":2,"col":5,"offset":16},"end":{"line":2,"col":16,"offset":27},"extra":{"message":"Use logging instead of print","metadata":{},"severity":"INFO","fingerprint":"requires login","lines":"requires login","validation_state":"NO_VALIDATOR","engine_kind":"OSS"}}],"errors":[],"paths":{"scanned":["src/app.js","src/main.py"]},"engine_requested":"OSS","skipped_rules":[],"profiling_results":[]}`;

/** The repository semgrepOutput was recorded over. */
export const recordedRepository: Record<string, string> = {
  '.semgrep.yml': [
    'rules:',
    '  - id: no-eval',
    '    languages: [javascript]',
    '    severity: ERROR',
    '    message: Do not call eval',
    '    metadata:',
    '      category: security',
    '    pattern: eval(...)',
    '  - id: strict-equality',
    '    languages: [javascript]',
    '    severity: WARNING',
    '    message: Use === instead of ==',
    '    pattern: $A == $B',
    '    fix: $A === $B',
    '',
  ].join('\n'),
  '.semgrep/python.yaml': [
    'rules:',
    '  - id: print-call',
    '    languages: [python]',
    '    severity: INFO',
    '    message: Use logging instead of print',
    '    pattern: print(...)',
    '',
  ].join('\n'),
  'src/app.js': [
    'const input = process.argv[2];',
    "if (input == 'run') {",
    '  eval(input);',
    '}',
    "const café = 'é'; if (café == input) console.log(café);",
    '',
  ].join('\n'),
  'src/main.py': ['def main():', '    print("hi")', ''].join('\n'),
};
