import ExcelJS from 'exceljs';
import { Response } from 'express';
import { Party } from '../models/Party.model';
import { Transaction } from '../models/Transaction.model';
import { env } from '../config/environment';
import { TransactionType } from '../constants/transaction-types';
import { buildReportDateTag, formatReportPeriod } from '../utils/dateRange';
import { computeLedgerProgress, sortTransactionsChronological } from '../utils/ledgerProgress';
import { ReportFilterOptions } from './PdfReportService';

export class ExcelReportService {
  /**
   * Generate branded Ledger Excel (.xlsx) spreadsheet and stream to Express response
   */
  public static async generateLedgerExcel(
    party: Party,
    transactions: Transaction[],
    res: Response,
    filters?: ReportFilterOptions
  ): Promise<void> {
    const periodLabel = formatReportPeriod(filters?.startDate, filters?.endDate);
    const hasFilters = Boolean(
      filters?.startDate || filters?.endDate || filters?.type || filters?.search
    );

    const progress = computeLedgerProgress(transactions, hasFilters);
    const reportNetBalance = hasFilters ? progress.netBalance : Number(party.current_balance) || 0;

    const workbook = new ExcelJS.Workbook();
    workbook.creator = env.company.name;
    workbook.created = new Date();

    const sheet = workbook.addWorksheet('Ledger Statement');

    // Set column definitions
    sheet.columns = [
      { key: 'date', width: 14 },
      { key: 'details', width: 35 },
      { key: 'bill_ref', width: 18 },
      { key: 'debit', width: 20 },
      { key: 'credit', width: 20 },
      { key: 'balance', width: 22 }
    ];

    // 1. Company Header Rows
    sheet.addRow([env.company.name]);
    sheet.addRow([`Phone: ${env.company.phone || 'N/A'}`]);
    sheet.addRow([env.company.address || '']);
    sheet.addRow([]);

    // 2. Party Details (Merged across A:C and D:F so long values never clip)
    sheet.addRow([
      `Party Name: ${party.name}`,
      null,
      null,
      `Statement Date: ${new Date().toLocaleDateString('en-IN')}`,
      null,
      null
    ]);
    sheet.addRow([
      `Mobile: ${party.mobile_no || 'N/A'}`,
      null,
      null,
      `${hasFilters ? 'Filtered Balance' : 'Current Balance'}: ₹${reportNetBalance.toLocaleString(
        'en-IN',
        {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2
        }
      )}`,
      null,
      null
    ]);
    sheet.addRow([
      `Statement Period: ${periodLabel}`,
      null,
      null,
      filters?.type ? `Entry Type: ${filters.type}` : `Total Records: ${transactions.length}`,
      null,
      null
    ]);
    sheet.mergeCells('A5:C5');
    sheet.mergeCells('D5:F5');
    sheet.mergeCells('A6:C6');
    sheet.mergeCells('D6:F6');
    sheet.mergeCells('A7:C7');
    sheet.mergeCells('D7:F7');
    sheet.addRow([]);

    // Style top title
    sheet.getRow(1).font = { bold: true, size: 16, color: { argb: 'FF1E293B' } };
    sheet.getRow(2).font = { italic: true, size: 10, color: { argb: 'FF64748B' } };
    sheet.getRow(3).font = { size: 10, color: { argb: 'FF64748B' } };
    sheet.getRow(5).font = { bold: true };
    sheet.getRow(6).font = { bold: true };
    sheet.getRow(7).font = { bold: true, color: { argb: 'FF1E40AF' } };

    // 3. Table Header Row
    const headerRow = sheet.addRow([
      'Date',
      'Description / Note',
      'Bill Reference',
      'You Gave (Debit)',
      'You Got (Credit)',
      'Balance After'
    ]);
    headerRow.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    headerRow.eachCell((cell) => {
      cell.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: 'FF1E40AF' } // Deep Blue
      };
      cell.alignment = { vertical: 'middle', horizontal: 'center' };
      cell.border = {
        top: { style: 'thin' },
        left: { style: 'thin' },
        bottom: { style: 'thin' },
        right: { style: 'thin' }
      };
    });

    // 4. Data Rows (Chronological order: oldest entry first -> latest entry last)
    const orderedTransactions = sortTransactionsChronological(transactions);
    const startRow = sheet.rowCount + 1;
    orderedTransactions.forEach((tx) => {
      const isDebit = tx.type === TransactionType.DEBIT;
      const rowBalance = hasFilters
        ? (progress.runningBalanceById[String(tx.id)] ?? 0)
        : Number(tx.balance_after) || 0;
      const row = sheet.addRow([
        tx.transaction_date,
        tx.notes || '-',
        tx.bill_reference || '-',
        isDebit ? Number(tx.amount) : null,
        !isDebit ? Number(tx.amount) : null,
        rowBalance
      ]);

      row.getCell(4).numFmt = '₹#,##0.00';
      row.getCell(5).numFmt = '₹#,##0.00';
      row.getCell(6).numFmt = '₹#,##0.00';

      row.getCell(4).font = { color: { argb: 'FFDC2626' } }; // Red for debit
      row.getCell(5).font = { color: { argb: 'FF059669' } }; // Green for credit

      row.eachCell((cell) => {
        cell.border = {
          top: { style: 'thin', color: { argb: 'FFE2E8F0' } },
          bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } },
          left: { style: 'thin', color: { argb: 'FFE2E8F0' } },
          right: { style: 'thin', color: { argb: 'FFE2E8F0' } }
        };
      });
    });

    // 5. Total Row
    sheet.addRow([]);
    const endRow = startRow + transactions.length - 1;

    const totalRow = sheet.addRow([
      'TOTAL',
      `${transactions.length} Transactions Recorded`,
      '',
      transactions.length > 0 ? { formula: `SUM(D${startRow}:D${endRow})` } : 0,
      transactions.length > 0 ? { formula: `SUM(E${startRow}:E${endRow})` } : 0,
      reportNetBalance
    ]);

    totalRow.font = { bold: true };
    totalRow.getCell(4).numFmt = '₹#,##0.00';
    totalRow.getCell(5).numFmt = '₹#,##0.00';
    totalRow.getCell(6).numFmt = '₹#,##0.00';

    // Set Response Headers
    const sanitizedPartyName = party.name.replace(/[^a-zA-Z0-9_-]/g, '_');
    const dateTag = buildReportDateTag(filters?.startDate, filters?.endDate);
    const filename = `Ledger_${sanitizedPartyName}_${dateTag}.xlsx`;

    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);

    await workbook.xlsx.write(res);
    res.end();
  }
}
