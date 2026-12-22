import type { RunEvent } from '../events/run-event.ts';

type ReportPayload = Extract<RunEvent, { kind: 'agent/report' }>['payload'];

export type ReportBilling = NonNullable<ReportPayload['billing']>;

export type BillingMode = ReportBilling['mode'];

/** The billing a report recorded, on itself or on its last contract report; unknown for older ones. */
export function reportBilling(payload: ReportPayload): ReportBilling | undefined {
  return payload.billing ?? payload.reports?.findLast((report) => report.run.billing)?.run.billing;
}

/** A report without a billing mode was priced per call, as before modes were recorded. */
export function billingModeOf(payload: ReportPayload): BillingMode {
  return reportBilling(payload)?.mode ?? 'metered';
}

/** The USD a report counts against money budgets and costs: a subscription call is paid flat. */
export function meteredCostUsd(payload: ReportPayload): number {
  return billingModeOf(payload) === 'subscription' ? 0 : (payload.usage?.costUsd ?? 0);
}
