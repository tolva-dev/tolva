import { fingerprint, type Location, type Rule, type Signal } from '@tolva/core';

export interface SignalSpec {
  target: Signal['target'];
  location: Location | null;
  message: string;
  value?: Record<string, unknown>;
  key: string[];
  fixable: Signal['fixable'];
}

export function signalOf(rule: Rule, module: string, spec: SignalSpec): Signal {
  return {
    rule: rule.id,
    module,
    severity: rule.severity,
    target: spec.target,
    location: spec.location,
    message: spec.message,
    value: spec.value ?? {},
    fingerprint: fingerprint(rule.id, ...spec.key),
    fixable: spec.fixable,
  };
}
