/**
 * golangci-lint 2.15.0 `run --no-config --output.json.path=stdout ... ./...` started in a checkout of
 * recordedGo, with `Report.Linters` (the list of every linter and whether it ran) left out.
 */
export const golangciOutput = JSON.stringify({
  Issues: [
    {
      FromLinter: 'errcheck',
      Text: 'Error return value of `f.Close` is not checked',
      Severity: '',
      SourceLines: ['\tdefer f.Close()'],
      Pos: {
        Filename: 'main.go',
        Offset: 96,
        Line: 10,
        Column: 15,
      },
      ExpectNoLint: false,
      ExpectedNoLintLinter: '',
    },
    {
      FromLinter: 'errcheck',
      Text: 'Error return value of `os.Remove` is not checked',
      Severity: '',
      SourceLines: ['\tos.Remove("tmp.txt")'],
      Pos: {
        Filename: 'main.go',
        Offset: 109,
        Line: 11,
        Column: 11,
      },
      ExpectNoLint: false,
      ExpectedNoLintLinter: '',
    },
    {
      FromLinter: 'ineffassign',
      Text: 'ineffectual assignment to x',
      Severity: '',
      SourceLines: ['\tx := 1'],
      Pos: {
        Filename: 'internal/calc/calc.go',
        Offset: 165,
        Line: 11,
        Column: 2,
      },
      ExpectNoLint: false,
      ExpectedNoLintLinter: '',
    },
    {
      FromLinter: 'staticcheck',
      Text: 'S1003: should use strings.Contains(s, "a") instead',
      Severity: '',
      SourceLines: ['\treturn strings.Index(s, "a") != -1'],
      Pos: {
        Filename: 'internal/calc/calc.go',
        Offset: 290,
        Line: 18,
        Column: 9,
      },
      SuggestedFixes: [
        {
          Message: 'Simplify use of strings.Index',
          TextEdits: [
            {
              Pos: 290,
              End: 317,
              NewText: 'c3RyaW5ncy5Db250YWlucyhzLCAiYSIp',
            },
          ],
        },
      ],
      ExpectNoLint: false,
      ExpectedNoLintLinter: '',
    },
  ],
  Report: {},
});

/** The files the output above was recorded over. */
export const recordedGo: Record<string, string> = {
  'go.mod': 'module example.com/demo\n\ngo 1.24\n',
  'main.go':
    'package main\n\nimport (\n\t"fmt"\n\t"os"\n)\n\nfunc main() {\n\tf, _ := os.Open("data.txt")\n\tdefer f.Close()\n\tos.Remove("tmp.txt")\n\tfmt.Println("done")\n}\n',
  'internal/calc/calc.go':
    'package calc\n\nimport "strings"\n\n// Sum adds the values.\nfunc Sum(values []int) int {\n\ttotal := 0\n\tfor i := 0; i < len(values); i++ {\n\t\ttotal = total + values[i]\n\t}\n\tx := 1\n\tx = 2\n\treturn total + x\n}\n\n// HasA reports whether s contains an a (as in café).\nfunc HasA(s string) bool {\n\treturn strings.Index(s, "a") != -1\n}\n',
};
