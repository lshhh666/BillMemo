import dayjs from 'dayjs';
import { getDatabase } from './index';
import type { RecurringBill, TransactionType } from '../types';

export interface RecurringBillInput {
  title: string;
  type: TransactionType;
  amount: number;
  category_name: string;
  note: string;
  day_of_month: number;
}

export function listRecurringBills(): RecurringBill[] {
  return getDatabase().getAllSync<RecurringBill>(
    'SELECT * FROM recurring_bills ORDER BY day_of_month, id',
  );
}

export function insertRecurringBill(input: RecurringBillInput, now: string): number {
  const result = getDatabase().runSync(
    'INSERT INTO recurring_bills (title, type, amount, category_name, note, day_of_month) VALUES (?, ?, ?, ?, ?, ?)',
    input.title,
    input.type,
    input.amount,
    input.category_name,
    input.note,
    input.day_of_month,
  );
  // created_at / updated_at 由表默认值提供
  return Number(result.lastInsertRowId);
}

/** 返回受影响行数；为 0 说明账单已不存在 */
export function updateRecurringBill(id: number, input: RecurringBillInput, now: string): number {
  const result = getDatabase().runSync(
    'UPDATE recurring_bills SET title = ?, type = ?, amount = ?, category_name = ?, note = ?, day_of_month = ?, updated_at = ? WHERE id = ?',
    input.title,
    input.type,
    input.amount,
    input.category_name,
    input.note,
    input.day_of_month,
    now,
    id,
  );
  return result.changes;
}

export function deleteRecurringBill(id: number): void {
  getDatabase().runSync('DELETE FROM recurring_bills WHERE id = ?', id);
}

export function setRecurringBillEnabled(id: number, enabled: boolean, now: string): void {
  getDatabase().runSync('UPDATE recurring_bills SET enabled = ?, updated_at = ? WHERE id = ?', enabled ? 1 : 0, now, id);
}

/** 记录某月已处理；action 区分「已确认入账」和「本月跳过」，同月不再提醒 */
export function markRecurringBillHandled(
  id: number,
  month: string,
  action: 'recorded' | 'skipped',
  now: string,
): void {
  getDatabase().runSync(
    'UPDATE recurring_bills SET last_handled = ?, last_action = ?, updated_at = ? WHERE id = ?',
    month,
    action,
    now,
    id,
  );
}

/** 账单在某个月（'YYYY-MM'）的实际到期日：月末日期自动收敛到当月最后一天 */
export function billDueDateOfMonth(dayOfMonth: number, month: string): string {
  const daysInMonth = dayjs(`${month}-01`).daysInMonth();
  const day = Math.min(dayOfMonth, daysInMonth);
  return `${month}-${String(day).padStart(2, '0')}`;
}

/** 今天已到期待确认的账单：已启用、本月尚未处理、且本月到期日 <= 今天 */
export function getDueBills(today: string): RecurringBill[] {
  const month = today.slice(0, 7);
  return listRecurringBills().filter(
    (bill) =>
      bill.enabled === 1 &&
      bill.last_handled !== month &&
      billDueDateOfMonth(bill.day_of_month, month) <= today,
  );
}

/** 账单本月的状态，管理页据此显示徽章 */
export type BillMonthStatus = 'recorded' | 'skipped' | 'due' | 'upcoming';

export function billStatusThisMonth(bill: RecurringBill, today: string): BillMonthStatus {
  const month = today.slice(0, 7);
  if (bill.last_handled === month) {
    return bill.last_action === 'skipped' ? 'skipped' : 'recorded';
  }
  return billDueDateOfMonth(bill.day_of_month, month) <= today ? 'due' : 'upcoming';
}
