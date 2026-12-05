import { Request, Response, NextFunction } from 'express';
import { PartyService } from '../services/PartyService';
import { TransactionService } from '../services/TransactionService';
import { PdfReportService, ReportFilterOptions } from '../services/PdfReportService';
import { ExcelReportService } from '../services/ExcelReportService';
import { assertValidDateRange } from '../utils/dateRange';
import { Transaction } from '../models/Transaction.model';

export class ReportController {
  /**
   * Parses and validates report query filter parameters.
   */
  public static parseReportFilters(req: Request): ReportFilterOptions {
    const rawStartDate = (req.query.startDate as string) || '';
    const rawEndDate = (req.query.endDate as string) || '';
    const type = ((req.query.type as string) || '').trim();
    const search = ((req.query.search as string) || '').trim();

    const { startDate, endDate } = assertValidDateRange(rawStartDate, rawEndDate);

    return {
      startDate: startDate || undefined,
      endDate: endDate || undefined,
      type: type || undefined,
      search: search || undefined
    };
  }

  /**
   * Handles AJAX pre-checks (?check=1) and blocks exporting empty 0-transaction reports.
   * Returns true if the response has already been handled.
   */
  public static handleEmptyOrCheckReport(
    req: Request,
    res: Response,
    transactions: Transaction[],
    filters: ReportFilterOptions
  ): boolean {
    const hasFilters = Boolean(
      filters.startDate || filters.endDate || filters.type || filters.search
    );
    const emptyMessage = hasFilters
      ? 'No transactions found for the selected filter. Nothing to download.'
      : 'No transactions recorded yet. Add an entry before downloading a report.';

    if (req.query.check === '1') {
      res
        .status(200)
        .json(
          transactions.length > 0
            ? { hasData: true, count: transactions.length }
            : { hasData: false, count: 0, message: emptyMessage }
        );
      return true;
    }

    if (transactions.length === 0) {
      if (req.xhr || req.headers.accept?.includes('application/json')) {
        res.status(200).json({ hasData: false, count: 0, message: emptyMessage });
        return true;
      }
      if (req.flash) req.flash('errors', [emptyMessage]);
      res.redirect('back');
      return true;
    }

    return false;
  }

  /**
   * Parses, validates, and fetches filtered ledger data for PDF/Excel exports.
   */
  private static async getFilteredReportData(req: Request) {
    const userId = req.user!.id;
    const partyId = req.params.partyId as string;
    const filters = ReportController.parseReportFilters(req);

    const [party, ledgerData] = await Promise.all([
      PartyService.getPartyById(partyId, userId),
      TransactionService.getLedger({
        partyId,
        userId,
        ...filters
        // No limit passed -> exports complete filtered statement
      })
    ]);

    return { party, transactions: ledgerData.transactions, filters };
  }

  /**
   * Export Ledger as Branded PDF
   */
  public static async downloadPdf(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { party, transactions, filters } = await ReportController.getFilteredReportData(req);
      if (ReportController.handleEmptyOrCheckReport(req, res, transactions, filters)) return;
      await PdfReportService.generateLedgerPdf(party, transactions, res, filters);
    } catch (err) {
      next(err);
    }
  }

  /**
   * Export Ledger as Branded Excel (.xlsx)
   */
  public static async downloadExcel(
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> {
    try {
      const { party, transactions, filters } = await ReportController.getFilteredReportData(req);
      if (ReportController.handleEmptyOrCheckReport(req, res, transactions, filters)) return;
      await ExcelReportService.generateLedgerExcel(party, transactions, res, filters);
    } catch (err) {
      next(err);
    }
  }
}
