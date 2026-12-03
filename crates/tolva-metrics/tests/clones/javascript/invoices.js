// Invoices are summarized the way orders are.
export function invoiceTotals(orders) {
  const paid = orders.filter((order) => order.status === 'paid');
  const total = paid.reduce((sum, order) => sum + order.amount, 0);
  // An empty list has no average.
  const average = paid.length === 0 ? 0 : total / paid.length;
  const largest = Math.max(0, ...paid.map((order) => order.amount));
  return { count: paid.length, total, average, largest };
}

export const overdue = (invoices, today) => invoices.filter((invoice) => invoice.due < today);
