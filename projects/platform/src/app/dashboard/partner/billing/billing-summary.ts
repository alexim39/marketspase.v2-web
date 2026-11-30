import { TransactionInterface } from './paystack.service';

export interface BillingActivitySummary {
  count: number;
  moneyIn: number;
  moneyOut: number;
  pending: number;
}

const PENDING_STATUS = /pending|processing|queued|scheduled/i;

/**
 * Read-only summary of the wallet ledger for the billing page.
 *
 * Rows come from the legacy transaction endpoint, so type/status casing varies.
 * Everything is normalised here and never allowed to throw on a malformed row.
 */
export function summarizeTransactions(
  transactions: TransactionInterface | null | undefined,
): BillingActivitySummary {
  const rows = (transactions?.data ?? []) as Array<Record<string, unknown>>;
  let moneyIn = 0;
  let moneyOut = 0;
  let pending = 0;

  for (const row of rows) {
    const amount = Number(row['amount'] ?? 0);
    const safeAmount = Number.isFinite(amount) ? Math.abs(amount) : 0;
    const type = String(row['transactionType'] ?? row['type'] ?? '').toLowerCase();
    const status = String(row['status'] ?? '');

    if (type === 'credit') moneyIn += safeAmount;
    else if (type === 'debit') moneyOut += safeAmount;

    if (PENDING_STATUS.test(status)) pending += 1;
  }

  return { count: rows.length, moneyIn, moneyOut, pending };
}
