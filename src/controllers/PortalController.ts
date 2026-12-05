import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/environment';
import { Party } from '../models/Party.model';
import { User } from '../models/User.model';
import { TransactionService } from '../services/TransactionService';
import { PdfReportService } from '../services/PdfReportService';
import { ExcelReportService } from '../services/ExcelReportService';
import { ReportController } from './ReportController';
import { AppError } from '../utils/AppError';
import { validateDateRange } from '../utils/dateRange';

export class PortalController {
  /**
   * Show Customer Portal Login Page
   */
  public static showLogin(req: Request, res: Response): void {
    res.render('pages/portal/login', {
      title: `Customer Passbook Login - ${env.server.appShortName}`
    });
  }

  /**
   * Process Customer Portal Login
   */
  public static async login(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { mobile_no, password } = req.body;

      if (!mobile_no || !password) {
        if (req.flash) req.flash('errors', ['Please enter your mobile number and password.']);
        res.redirect('/portal/login');
        return;
      }

      const cleanMobile = mobile_no
        .toString()
        .trim()
        .replace(/[^0-9]/g, '');

      // Look up parties by registered mobile with portal access enabled
      const parties = await Party.findAll({
        where: {
          mobile_no: cleanMobile,
          portal_access_enabled: true
        }
      });

      if (!parties || parties.length === 0) {
        if (req.flash) {
          req.flash('errors', [
            'No active passbook found for this mobile number. Please contact the shop owner to enable your digital passbook.'
          ]);
        }
        res.redirect('/portal/login');
        return;
      }

      // Verify password
      let authenticatedParty: Party | null = null;
      for (const p of parties) {
        const isMatch = await p.verifyPassword(password);
        if (isMatch) {
          authenticatedParty = p;
          break;
        }
      }

      if (!authenticatedParty) {
        if (req.flash) {
          req.flash('errors', [
            'Incorrect password. Please verify the password provided by the shop.'
          ]);
        }
        res.redirect('/portal/login');
        return;
      }

      // Create JWT token for party session
      const token = jwt.sign(
        {
          id: authenticatedParty.id,
          mobile_no: authenticatedParty.mobile_no,
          role: 'party'
        },
        env.security.jwtSecret,
        { expiresIn: '15d' }
      );

      res.cookie('party_auth_token', token, {
        httpOnly: true,
        sameSite: 'lax',
        secure: env.server.nodeEnv === 'production',
        maxAge: 15 * 24 * 60 * 60 * 1000 // 15 days
      });

      if (req.flash) {
        req.flash('success', [
          `Welcome ${authenticatedParty.name}! Here is your digital passbook.`
        ]);
      }
      res.redirect('/portal/passbook');
    } catch (err) {
      next(err);
    }
  }

  /**
   * Log out from Customer Portal
   */
  public static logout(req: Request, res: Response): void {
    res.clearCookie('party_auth_token', {
      httpOnly: true,
      sameSite: 'lax',
      secure: env.server.nodeEnv === 'production'
    });

    if (req.flash) req.flash('success', ['You have successfully logged out of your passbook.']);
    res.redirect('/portal/login');
  }

  /**
   * Shared helper to render customer passbook or admin preview with date-range validation.
   */
  private static async renderPassbookView(
    req: Request,
    res: Response,
    options: {
      party: Party;
      shopOwner: User | null | undefined;
      title: string;
      isPreview: boolean;
    }
  ): Promise<void> {
    const page = Math.max(1, req.query.page ? parseInt(req.query.page as string, 10) || 1 : 1);
    const limit = Math.max(
      1,
      Math.min(100, req.query.limit ? parseInt(req.query.limit as string, 10) || 10 : 10)
    );
    const search = (req.query.search as string) || '';
    const type = (req.query.type as string) || '';
    const rawStartDate = (req.query.startDate as string) || '';
    const rawEndDate = (req.query.endDate as string) || '';

    const dateCheck = validateDateRange(rawStartDate, rawEndDate);
    const { startDate, endDate } = dateCheck;

    if (!dateCheck.isValid) {
      const existingErrors = Array.isArray(res.locals.errors)
        ? (res.locals.errors as string[])
        : [];
      res.render('pages/portal/passbook', {
        title: options.title,
        party: options.party,
        shopOwner: options.shopOwner,
        transactions: [],
        totalCount: 0,
        currentPage: 1,
        totalPages: 1,
        limit,
        search,
        type,
        startDate,
        endDate,
        dateError: dateCheck.error,
        filterProgress: null,
        errors: [...existingErrors, dateCheck.error!],
        isPreview: options.isPreview
      });
      return;
    }

    const ledgerData = await TransactionService.getLedger({
      partyId: options.party.id,
      userId: options.party.user_id,
      page,
      limit,
      search,
      type,
      startDate,
      endDate
    });

    res.render('pages/portal/passbook', {
      title: options.title,
      party: options.party,
      shopOwner: options.shopOwner,
      transactions: ledgerData.transactions,
      totalCount: ledgerData.totalCount,
      currentPage: ledgerData.currentPage,
      totalPages: ledgerData.totalPages,
      limit: ledgerData.limit,
      search,
      type,
      startDate,
      endDate,
      dateError: undefined,
      filterProgress: ledgerData.progress || null,
      isPreview: options.isPreview
    });
  }

  /**
   * Customer Passbook Dashboard (Read-Only)
   */
  public static async passbook(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const party = req.party!;
      // Fetch shop owner details for business header
      const shopOwner = await User.findByPk(party.user_id, {
        attributes: ['id', 'name', 'email']
      });

      await PortalController.renderPassbookView(req, res, {
        party,
        shopOwner,
        title: `${party.name} - Digital Passbook | ${env.server.appShortName}`,
        isPreview: false
      });
    } catch (err) {
      next(err);
    }
  }

  /**
   * 1-Click Admin Passbook Preview (Admin impersonation to view party passbook)
   */
  public static async preview(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const adminId = req.user!.id;
      const partyId = req.params.partyId as string;

      const party = await Party.findOne({
        where: { id: partyId, user_id: adminId }
      });

      if (!party) {
        throw AppError.notFound('Party not found in your Khatabook.');
      }

      await PortalController.renderPassbookView(req, res, {
        party,
        shopOwner: req.user,
        title: `[Preview] ${party.name} - Digital Passbook`,
        isPreview: true
      });
    } catch (err) {
      next(err);
    }
  }

  /**
   * Shared helper to fetch validated, filtered portal transactions for PDF/Excel exports.
   */
  private static async getFilteredPortalReportData(req: Request) {
    const party = req.party!;
    const filters = ReportController.parseReportFilters(req);

    const ledgerData = await TransactionService.getLedger({
      partyId: party.id,
      userId: party.user_id,
      ...filters
    });

    return { party, transactions: ledgerData.transactions, filters };
  }

  /**
   * Download PDF Statement from Customer Portal
   */
  public static async downloadPdf(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { party, transactions, filters } =
        await PortalController.getFilteredPortalReportData(req);
      if (ReportController.handleEmptyOrCheckReport(req, res, transactions, filters)) return;
      await PdfReportService.generateLedgerPdf(party, transactions, res, filters);
    } catch (err) {
      next(err);
    }
  }

  /**
   * Download Excel Statement from Customer Portal
   */
  public static async downloadXlsx(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { party, transactions, filters } =
        await PortalController.getFilteredPortalReportData(req);
      if (ReportController.handleEmptyOrCheckReport(req, res, transactions, filters)) return;
      await ExcelReportService.generateLedgerExcel(party, transactions, res, filters);
    } catch (err) {
      next(err);
    }
  }
}
