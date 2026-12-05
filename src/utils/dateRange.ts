import { AppError } from './AppError';
import { Formatters } from './formatters';

export interface DateRangeValidationResult {
  isValid: boolean;
  startDate: string;
  endDate: string;
  error?: string;
}

const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Checks whether a string is a valid YYYY-MM-DD calendar date.
 */
function isValidCalendarDate(dateStr: string): boolean {
  if (!ISO_DATE_REGEX.test(dateStr)) return false;
  const [year, month, day] = dateStr.split('-').map(Number);
  const utcDate = new Date(Date.UTC(year, month - 1, day));
  return (
    utcDate.getUTCFullYear() === year &&
    utcDate.getUTCMonth() === month - 1 &&
    utcDate.getUTCDate() === day
  );
}

/**
 * Validates optional From Date (startDate) and To Date (endDate) filter inputs.
 * Ensures valid YYYY-MM-DD format and that To Date is never earlier than From Date.
 */
export function validateDateRange(
  rawStartDate?: string,
  rawEndDate?: string
): DateRangeValidationResult {
  const startDate = (rawStartDate || '').trim();
  const endDate = (rawEndDate || '').trim();

  if (startDate && !isValidCalendarDate(startDate)) {
    return {
      isValid: false,
      startDate,
      endDate,
      error: 'From Date must be a valid date (YYYY-MM-DD).'
    };
  }

  if (endDate && !isValidCalendarDate(endDate)) {
    return {
      isValid: false,
      startDate,
      endDate,
      error: 'To Date must be a valid date (YYYY-MM-DD).'
    };
  }

  if (startDate && endDate && endDate < startDate) {
    return {
      isValid: false,
      startDate,
      endDate,
      error: 'To Date cannot be less than From Date.'
    };
  }

  return {
    isValid: true,
    startDate,
    endDate
  };
}

/**
 * Throws a 400 Bad Request AppError when a date range is invalid.
 */
export function assertValidDateRange(
  rawStartDate?: string,
  rawEndDate?: string
): { startDate: string; endDate: string } {
  const result = validateDateRange(rawStartDate, rawEndDate);
  if (!result.isValid) {
    throw AppError.badRequest(result.error || 'Invalid date range.');
  }
  return { startDate: result.startDate, endDate: result.endDate };
}

/**
 * Formats a human-readable period label for PDF and Excel statement headers.
 */
export function formatReportPeriod(startDate?: string, endDate?: string): string {
  const start = (startDate || '').trim();
  const end = (endDate || '').trim();

  if (start && end) {
    return `${Formatters.date(start)} - ${Formatters.date(end)}`;
  }
  if (start) {
    return `From ${Formatters.date(start)}`;
  }
  if (end) {
    return `Up to ${Formatters.date(end)}`;
  }
  return 'All Time';
}

/**
 * Builds a filename-safe date tag for downloaded ledger reports.
 */
export function buildReportDateTag(startDate?: string, endDate?: string): string {
  const start = (startDate || '').trim();
  const end = (endDate || '').trim();

  if (start && end) {
    return `${start}_to_${end}`;
  }
  if (start) {
    return `from_${start}`;
  }
  if (end) {
    return `upto_${end}`;
  }
  return new Date().toISOString().slice(0, 10);
}
