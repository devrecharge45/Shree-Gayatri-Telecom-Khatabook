import { TransactionType } from '../constants/transaction-types';

export interface LedgerProgressItem {
  id: string;
  type: string;
  amount: number | string;
  transaction_date?: string | Date;
  created_at?: Date | string;
}

export interface LedgerProgressSummary {
  hasFilters: boolean;
  totalDebit: number;
  totalCredit: number;
  netBalance: number;
  runningBalanceById: Record<string, number>;
}

/**
 * Returns a new array of transactions sorted chronologically (oldest first -> newest last)
 * using transaction_date ASC, created_at ASC, id ASC.
 */
export function sortTransactionsChronological<T extends LedgerProgressItem>(
  transactions: T[]
): T[] {
  return [...transactions].sort((a, b) => {
    const dateA = a.transaction_date ? String(a.transaction_date).slice(0, 10) : '';
    const dateB = b.transaction_date ? String(b.transaction_date).slice(0, 10) : '';
    if (dateA !== dateB) return dateA.localeCompare(dateB);

    const timeA = a.created_at ? new Date(a.created_at).getTime() : 0;
    const timeB = b.created_at ? new Date(b.created_at).getTime() : 0;
    if (timeA !== timeB) return timeA - timeB;

    return String(a.id).localeCompare(String(b.id));
  });
}

/**
 * Computes debit total, credit total, net balance, and chronological per-entry
 * running balances across a transaction set (e.g. a date-filtered statement).
 */
export function computeLedgerProgress(
  transactions: LedgerProgressItem[],
  hasFilters: boolean
): LedgerProgressSummary {
  const sortedAsc = sortTransactionsChronological(transactions);

  let totalDebit = 0;
  let totalCredit = 0;
  let running = 0;
  const runningBalanceById: Record<string, number> = {};

  for (const tx of sortedAsc) {
    const amount = Number(tx.amount) || 0;
    if (tx.type === TransactionType.DEBIT) {
      totalDebit += amount;
      running += amount;
    } else if (tx.type === TransactionType.CREDIT) {
      totalCredit += amount;
      running -= amount;
    }
    running = Math.round(running * 100) / 100;
    runningBalanceById[String(tx.id)] = running;
  }

  totalDebit = Math.round(totalDebit * 100) / 100;
  totalCredit = Math.round(totalCredit * 100) / 100;
  const netBalance = Math.round((totalDebit - totalCredit) * 100) / 100;

  return {
    hasFilters,
    totalDebit,
    totalCredit,
    netBalance,
    runningBalanceById
  };
}
