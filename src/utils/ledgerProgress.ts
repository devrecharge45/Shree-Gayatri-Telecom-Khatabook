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
 * Computes debit total, credit total, and net difference across a filtered transaction set.
 */
export function computeLedgerProgress(
  transactions: LedgerProgressItem[],
  hasFilters: boolean
): LedgerProgressSummary {
  let totalDebit = 0;
  let totalCredit = 0;

  for (const tx of transactions) {
    const amount = Number(tx.amount) || 0;
    if (tx.type === TransactionType.DEBIT) {
      totalDebit += amount;
    } else if (tx.type === TransactionType.CREDIT) {
      totalCredit += amount;
    }
  }

  totalDebit = Math.round(totalDebit * 100) / 100;
  totalCredit = Math.round(totalCredit * 100) / 100;
  const netBalance = Math.round((totalDebit - totalCredit) * 100) / 100;

  return {
    hasFilters,
    totalDebit,
    totalCredit,
    netBalance
  };
}
