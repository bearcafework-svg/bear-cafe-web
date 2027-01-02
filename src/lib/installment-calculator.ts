/**
 * Installment Schedule & FIFO Overpayment Calculator (ระบบคำนวณสัญญาผ่อนชำระ)
 *
 * Rules:
 * 1. Standard monthly_amount NEVER changes when overpayments occur.
 * 2. Payments are allocated sequentially across installments 1..N (FIFO waterfall).
 *    Overpayment flows into subsequent installments; if an installment is fully paid,
 *    the current due date automatically advances to the next unpaid installment.
 * 3. Subsequent due dates keep the same day-of-month as first_due_date, clamping
 *    to the last day of shorter months (e.g. Jan 31 -> Feb 28/29 -> Mar 31).
 * 4. Grace period defaults to 7 days after due date:
 *    - overdueDays <= 0: active (กำลังผ่อน)
 *    - 1 <= overdueDays <= gracePeriodDays: grace_period (ระยะผ่อนผัน)
 *    - overdueDays > gracePeriodDays: overdue (เกินกำหนด / ผิดนัด)
 */

export type DbContractStatus = 'active' | 'completed' | 'cancelled';
export type ComputedContractStatus = 'active' | 'grace_period' | 'overdue' | 'completed' | 'cancelled';
export type InstallmentRowStatus = 'paid' | 'partial' | 'upcoming' | 'grace_period' | 'overdue';
export type NotifyTier = 'day_1' | 'day_4' | 'day_7';

export interface InstallmentNotificationLogEntry {
  key: string; // e.g. "inst_2_day_4"
  installment_no: number;
  tier: NotifyTier | 'manual';
  sent_at: string;
  mode: 'auto' | 'manual';
  sent_by?: string | null;
  note?: string | null;
}

export interface InstallmentPaymentRecord {
  id: string;
  contract_id: string;
  bill_source: 'orders' | 'trading_history' | 'manual';
  bill_id: string | null;
  amount: number;
  paid_date: string; // YYYY-MM-DD
  slip_url: string | null;
  type_bill: string | null;
  note: string | null;
  recorded_by: string | null;
  recorded_by_name: string | null;
  created_at: string;
  updated_at: string;
}

export interface InstallmentContractRecord {
  id: string;
  member_id: string;
  member_profile_id: string | null;
  product_id: string | null;
  product_name: string;
  total_price: number;
  total_installments: number;
  monthly_amount: number;
  first_due_date: string; // YYYY-MM-DD
  grace_period_days: number;
  status: DbContractStatus;
  notes: string | null;
  notification_log: InstallmentNotificationLogEntry[];
  operator_id: string | null;
  operator_name: string | null;
  created_at: string;
  updated_at: string;
}

export interface InstallmentRow {
  index: number; // 1-based
  dueDate: string; // YYYY-MM-DD
  graceEndDate: string; // YYYY-MM-DD
  scheduledAmount: number;
  paidAmount: number;
  remainingAmount: number;
  status: InstallmentRowStatus;
  overdueDays: number;
}

export interface ComputedContractSummary {
  computedStatus: ComputedContractStatus;
  totalPaid: number;
  remainingTotal: number;
  overpaidExcess: number; // > 0 if customer paid more than total_price
  paidInstallmentsCount: number;
  progressPercent: number;
  schedule: InstallmentRow[];
  currentInstallment: InstallmentRow | null; // First unpaid/partial installment
  overdueDays: number; // Overdue days of currentInstallment (0 if not overdue)
  graceDaysRemaining: number; // Remaining days in grace period (0 if not in grace)
  recommendedNotifyTier: NotifyTier;
}

/** Round currency to 2 decimal places safely */
export function roundMoney(val: number): number {
  return Math.round((val + Number.EPSILON) * 100) / 100;
}

/** Auto-calculate standard monthly installment amount */
export function computeMonthlyAmount(totalPrice: number, totalInstallments: number): number {
  if (!Number.isFinite(totalPrice) || totalPrice <= 0) return 0;
  const count = Math.max(1, Math.floor(totalInstallments || 1));
  // If evenly divisible by whole baht, return integer; otherwise round up to nearest baht
  // so final installment absorbs any small remainder cleanly
  const exact = totalPrice / count;
  if (Math.abs(exact - Math.round(exact)) < 0.001) {
    return Math.round(exact);
  }
  return Math.ceil(exact);
}

/** Parse YYYY-MM-DD into { year, month (1..12), day } */
function parseIsoDate(dateStr: string): { year: number; month: number; day: number } {
  const clean = String(dateStr || '').slice(0, 10);
  const [y, m, d] = clean.split('-').map(Number);
  if (!y || !m || !d) {
    const now = new Date();
    return { year: now.getFullYear(), month: now.getMonth() + 1, day: now.getDate() };
  }
  return { year: y, month: m, day: d };
}

function formatIsoDate(year: number, month: number, day: number): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${year}-${pad(month)}-${pad(day)}`;
}

/** Get today's date in Bangkok timezone (UTC+7) as YYYY-MM-DD */
export function getBangkokTodayIso(): string {
  const now = new Date();
  const bkk = new Date(now.getTime() + 7 * 60 * 60 * 1000);
  return bkk.toISOString().slice(0, 10);
}

/** Add months keeping the same day-of-month, clamping to last day of month */
export function addMonthsClamped(firstDueDateStr: string, monthOffset: number): string {
  const { year, month, day } = parseIsoDate(firstDueDateStr);
  const totalMonths = (year * 12 + (month - 1)) + monthOffset;
  const targetYear = Math.floor(totalMonths / 12);
  const targetMonth = (totalMonths % 12) + 1;
  const daysInTargetMonth = new Date(Date.UTC(targetYear, targetMonth, 0)).getUTCDate();
  const clampedDay = Math.min(day, daysInTargetMonth);
  return formatIsoDate(targetYear, targetMonth, clampedDay);
}

/** Add days to YYYY-MM-DD */
export function addDaysIso(dateStr: string, days: number): string {
  const { year, month, day } = parseIsoDate(dateStr);
  const dt = new Date(Date.UTC(year, month - 1, day + days));
  return formatIsoDate(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
}

/** Difference in whole calendar days: (dateA - dateB) */
export function diffCalendarDays(dateA: string, dateB: string): number {
  const a = parseIsoDate(dateA);
  const b = parseIsoDate(dateB);
  const msA = Date.UTC(a.year, a.month - 1, a.day);
  const msB = Date.UTC(b.year, b.month - 1, b.day);
  return Math.floor((msA - msB) / 86400000);
}

/** Convert YYYY-MM-DD (Bangkok 00:00) to Unix timestamp (seconds) for Discord <t:...:D> */
export function bkkDateToUnix(dateStr: string): number {
  const { year, month, day } = parseIsoDate(dateStr);
  // 00:00:00 UTC+7 = previous day 17:00:00 UTC
  const utcMs = Date.UTC(year, month - 1, day, 0, 0, 0) - 7 * 60 * 60 * 1000;
  return Math.floor(utcMs / 1000);
}

/** Format YYYY-MM-DD to Thai short date (e.g. 15 ม.ค. 2570) */
export function formatThaiShortDate(dateStr: string | null | undefined): string {
  if (!dateStr) return '-';
  const { year, month, day } = parseIsoDate(dateStr);
  const d = new Date(year, month - 1, day);
  return d.toLocaleDateString('th-TH', { day: 'numeric', month: 'short', year: 'numeric' });
}

/**
 * Compute full installment schedule & runtime status using FIFO waterfall allocation.
 * Monthly amount NEVER changes; overpayments cascade into subsequent installments.
 */
export function computeInstallmentSchedule(
  contract: Pick<
    InstallmentContractRecord,
    'total_price' | 'total_installments' | 'monthly_amount' | 'first_due_date' | 'grace_period_days' | 'status'
  >,
  totalPaidInput: number,
  todayIso: string = getBangkokTodayIso(),
): ComputedContractSummary {
  const totalPrice = roundMoney(Number(contract.total_price) || 0);
  const totalInstallments = Math.max(1, Number(contract.total_installments) || 1);
  const monthlyAmount = roundMoney(Number(contract.monthly_amount) || computeMonthlyAmount(totalPrice, totalInstallments));
  const graceDays = Math.max(0, Number(contract.grace_period_days ?? 7));
  const totalPaid = roundMoney(Math.max(0, Number(totalPaidInput) || 0));

  let remainingPoolToAllocate = totalPaid;
  let remainingContractPrice = totalPrice;
  const schedule: InstallmentRow[] = [];

  for (let i = 1; i <= totalInstallments; i++) {
    const dueDate = addMonthsClamped(contract.first_due_date, i - 1);
    const graceEndDate = addDaysIso(dueDate, graceDays);

    // Last installment absorbs remaining contract price so sum(scheduledAmount) === totalPrice
    const isLast = i === totalInstallments;
    const scheduledAmount = isLast
      ? roundMoney(Math.max(0, remainingContractPrice))
      : roundMoney(Math.min(monthlyAmount, Math.max(0, remainingContractPrice)));
    remainingContractPrice = roundMoney(Math.max(0, remainingContractPrice - scheduledAmount));

    const paidAmount = roundMoney(Math.min(scheduledAmount, Math.max(0, remainingPoolToAllocate)));
    remainingPoolToAllocate = roundMoney(Math.max(0, remainingPoolToAllocate - paidAmount));
    const remainingAmount = roundMoney(Math.max(0, scheduledAmount - paidAmount));

    const overdueDays = remainingAmount > 0 ? Math.max(0, diffCalendarDays(todayIso, dueDate)) : 0;

    let rowStatus: InstallmentRowStatus;
    if (remainingAmount <= 0) {
      rowStatus = 'paid';
    } else if (overdueDays > graceDays) {
      rowStatus = 'overdue';
    } else if (overdueDays >= 1) {
      rowStatus = 'grace_period';
    } else if (paidAmount > 0) {
      rowStatus = 'partial';
    } else {
      rowStatus = 'upcoming';
    }

    schedule.push({
      index: i,
      dueDate,
      graceEndDate,
      scheduledAmount,
      paidAmount,
      remainingAmount,
      status: rowStatus,
      overdueDays,
    });
  }

  const paidInstallmentsCount = schedule.filter((r) => r.status === 'paid').length;
  const currentInstallment = schedule.find((r) => r.remainingAmount > 0) ?? null;
  const remainingTotal = roundMoney(Math.max(0, totalPrice - totalPaid));
  const overpaidExcess = roundMoney(Math.max(0, totalPaid - totalPrice));
  const progressPercent = totalPrice > 0 ? Math.min(100, roundMoney((totalPaid / totalPrice) * 100)) : 0;

  let computedStatus: ComputedContractStatus;
  let overdueDays = 0;
  let graceDaysRemaining = 0;

  if (contract.status === 'cancelled') {
    computedStatus = 'cancelled';
  } else if (remainingTotal <= 0 || !currentInstallment) {
    computedStatus = 'completed';
  } else {
    overdueDays = currentInstallment.overdueDays;
    if (overdueDays > graceDays) {
      computedStatus = 'overdue';
    } else if (overdueDays >= 1) {
      computedStatus = 'grace_period';
      graceDaysRemaining = Math.max(0, graceDays - overdueDays);
    } else {
      computedStatus = 'active';
    }
  }

  let recommendedNotifyTier: NotifyTier = 'day_1';
  if (overdueDays >= 7) {
    recommendedNotifyTier = 'day_7';
  } else if (overdueDays >= 4) {
    recommendedNotifyTier = 'day_4';
  } else {
    recommendedNotifyTier = 'day_1';
  }

  return {
    computedStatus,
    totalPaid,
    remainingTotal,
    overpaidExcess,
    paidInstallmentsCount,
    progressPercent,
    schedule,
    currentInstallment,
    overdueDays,
    graceDaysRemaining,
    recommendedNotifyTier,
  };
}
