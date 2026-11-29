import {
  signalOf,
  type Aspect,
  type Module,
  type Provider,
  type Rule,
  type Signal,
} from '@tolva/core';

/** A repository's own pattern rule from `rules:` in .tolva/config.yml. */
export interface LocalRule {
  id: string;
  summary: string;
  files: string;
  pattern: string;
  message?: string | undefined;
  aspect?: Aspect | undefined;
  severity?: Signal['severity'] | undefined;
  /** Makes the rule's signals agent-fixable with these instructions. */
  brief?: string | undefined;
}

/** Builds the `local` module: one rule per configured pattern, matched line by line. */
export function localModule(rules: LocalRule[]): Module {
  const providers = rules.map(filesFor);
  return {
    id: 'local',
    summary: 'Pattern rules this repository defines in .tolva/config.yml',
    appliesTo: () => rules.length > 0,
    providers,
    rules: rules.map((rule, index) => ruleFor(rule, providers[index] as Provider<MatchedLine[]>)),
  };
}

interface MatchedLine {
  path: string;
  line: number;
  text: string;
}

function filesFor(rule: LocalRule): Provider<MatchedLine[]> {
  const pattern = new RegExp(rule.pattern);
  return {
    id: `local-files:${rule.id}`,
    async run({ fs }) {
      const paths = await fs.glob(rule.files);
      const texts = await Promise.all(paths.map((path) => fs.read(path)));
      return paths.flatMap((path, index) =>
        (texts[index] ?? '')
          .split('\n')
          .flatMap((text, line) =>
            pattern.test(text) ? [{ path, line: line + 1, text: text.trim() }] : [],
          ),
      );
    },
  };
}

function ruleFor(local: LocalRule, provider: Provider<MatchedLine[]>): Rule {
  const rule: Rule = {
    id: `local/${local.id}`,
    summary: local.summary,
    aspect: local.aspect ?? 'maintainability',
    severity: local.severity ?? 'low',
    uses: [provider.id],
    ...(local.brief && { brief: local.brief }),
    detect: (input) =>
      (input.outputs.get(provider.id) as MatchedLine[]).map((match) =>
        signalOf(rule, 'local', {
          target: { kind: 'file', id: match.path },
          location: { path: match.path, startLine: match.line },
          message: local.message ?? `${local.summary}: ${match.text.slice(0, 120)}`,
          key: [match.path, match.text],
          fixable: local.brief ? 'agent' : 'none',
        }),
      ),
  };
  return rule;
}
