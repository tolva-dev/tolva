export function orderTotals(orders) {
  const paid = orders.filter((order) => order.status === 'paid');
  const total = paid.reduce((sum, order) => sum + order.amount, 0);
  const average = paid.length === 0 ? 0 : total / paid.length;
  const largest = Math.max(0, ...paid.map((order) => order.amount));
  return { count: paid.length, total, average, largest };
}

export function label(order) {
  return `${order.id}: ${order.status}`;
}
