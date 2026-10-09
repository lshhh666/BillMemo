import dayjs from 'dayjs';
import { getDatabase } from './index';
import { escapeLike } from '../utils/sql';
import type { DateRange } from '../utils/dateRange';
import type { Transaction, TransactionType } from '../types';

export interface TransactionInput {
  type: TransactionType;
  amount: number;
  category_name: string;
  note: string;
  date: string;
  /** 报销标记：0 普通 / 1 待报销 / 2 已报销；缺省按 0 处理 */
  reimbursable?: number;
}

const ORDER = 'ORDER BY date DESC, created_at DESC';

export function listTransactionsBetween(range: DateRange, type?: TransactionType): Transaction[] {
  const db = getDatabase();
  if (type) {
    return db.getAllSync<Transaction>(
      `SELECT * FROM transactions WHERE date >= ? AND date <= ? AND type = ? ${ORDER}`,
      range.start,
      range.end,
      type,
    );
  }
  return db.getAllSync<Transaction>(
    `SELECT * FROM transactions WHERE date >= ? AND date <= ? ${ORDER}`,
    range.start,
    range.end,
  );
}

export function listAllTransactions(): Transaction[] {
  return getDatabase().getAllSync<Transaction>(`SELECT * FROM transactions ${ORDER}`);
}

/** 按备注、分类名、金额模糊搜索，关键词按字面匹配（% 和 _ 不作通配符） */
export function searchTransactions(keyword: string): Transaction[] {
  const pattern = `%${escapeLike(keyword.toLowerCase())}%`;
  return getDatabase().getAllSync<Transaction>(
    `SELECT * FROM transactions WHERE LOWER(note) LIKE ? ESCAPE '\\' OR LOWER(category_name) LIKE ? ESCAPE '\\' OR CAST(amount AS TEXT) LIKE ? ESCAPE '\\' ${ORDER}`,
    pattern,
    pattern,
    pattern,
  );
}

/** 已报销的支出不计入任何支出统计（列表里保留展示） */
const NOT_REIMBURSED = 'AND reimbursable != 2';

export function sumExpenseBetween(range: DateRange): number {
  const row = getDatabase().getFirstSync<{ total: number }>(
    `SELECT COALESCE(SUM(amount), 0) AS total FROM transactions WHERE type = 'expense' AND date >= ? AND date <= ? ${NOT_REIMBURSED}`,
    range.start,
    range.end,
  );
  return row?.total ?? 0;
}

export function sumTotalsBetween(range: DateRange): { expense: number; income: number } {
  const row = getDatabase().getFirstSync<{ expense: number; income: number }>(
    `SELECT COALESCE(SUM(CASE WHEN type = 'expense' AND reimbursable != 2 THEN amount END), 0) AS expense, COALESCE(SUM(CASE WHEN type = 'income' THEN amount END), 0) AS income FROM transactions WHERE date >= ? AND date <= ?`,
    range.start,
    range.end,
  );
  return row ?? { expense: 0, income: 0 };
}

export interface CategoryExpense {
  category_name: string;
  total: number;
  /** 该分类的笔数，本月总结展示用 */
  cnt: number;
}

/** 自某日起各分类的记账次数（按类型），用于"常用分类排前" */
export function countCategoryUsageSince(
  type: TransactionType,
  since: string,
): Record<string, number> {
  const rows = getDatabase().getAllSync<{ category_name: string; cnt: number }>(
    'SELECT category_name, COUNT(*) AS cnt FROM transactions WHERE type = ? AND date >= ? GROUP BY category_name',
    type,
    since,
  );
  const usage: Record<string, number> = {};
  rows.forEach((row) => (usage[row.category_name] = row.cnt));
  return usage;
}

/** 按分类汇总区间内支出；聚合在库里完成，耗时与记录数量基本无关 */
export function sumExpenseByCategoryBetween(range: DateRange): CategoryExpense[] {
  return getDatabase().getAllSync<CategoryExpense>(
    `SELECT category_name, SUM(amount) AS total, COUNT(*) AS cnt FROM transactions WHERE type = 'expense' AND date >= ? AND date <= ? ${NOT_REIMBURSED} GROUP BY category_name`,
    range.start,
    range.end,
  );
}

export interface QuickCandidate {
  type: TransactionType;
  category_name: string;
  amount: number;
  cnt: number;
  /** 该组合下出现最多的非空备注，一键入账时直接带上 */
  note: string;
}

/** 自动推荐要求窗口内至少出现的次数 */
export const QUICK_MIN_COUNT = 3;

/**
 * 一键记账的自动推荐来源：窗口内出现至少 QUICK_MIN_COUNT 次的「类型+分类+金额」组合，
 * 按频次排前（同频次时最近记过的排前）。多取一倍条数，交给上层做模板去重后再截断。
 */
export function findQuickCandidates(since: string, limit: number): QuickCandidate[] {
  const db = getDatabase();
  const rows = db.getAllSync<Omit<QuickCandidate, 'note'>>(
    `SELECT type, category_name, amount, COUNT(*) AS cnt
     FROM transactions
     WHERE date >= ?
     GROUP BY type, category_name, amount
     HAVING cnt >= ?
     ORDER BY cnt DESC, MAX(date) DESC
     LIMIT ?`,
    since,
    QUICK_MIN_COUNT,
    limit * 2,
  );
  return rows.map((row) => ({
    ...row,
    note:
      db.getFirstSync<{ note: string }>(
        `SELECT note FROM transactions
         WHERE type = ? AND category_name = ? AND amount = ? AND note != ''
         GROUP BY note ORDER BY COUNT(*) DESC LIMIT 1`,
        row.type,
        row.category_name,
        row.amount,
      )?.note ?? '',
  }));
}

export function insertTransaction(input: TransactionInput, now: string): number {
  const result = getDatabase().runSync(
    'INSERT INTO transactions (type, amount, category_name, note, date, created_at, updated_at, reimbursable) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    input.type,
    input.amount,
    input.category_name,
    input.note,
    input.date,
    now,
    now,
    input.reimbursable ?? 0,
  );
  return Number(result.lastInsertRowId);
}

/** 返回受影响行数；为 0 说明记录已不存在 */
export function updateTransaction(id: number, input: TransactionInput, now: string): number {
  const result = getDatabase().runSync(
    'UPDATE transactions SET type = ?, amount = ?, category_name = ?, note = ?, date = ?, reimbursable = ?, updated_at = ? WHERE id = ?',
    input.type,
    input.amount,
    input.category_name,
    input.note,
    input.date,
    input.reimbursable ?? 0,
    now,
    id,
  );
  return result.changes;
}

export function deleteTransaction(id: number): void {
  getDatabase().runSync('DELETE FROM transactions WHERE id = ?', id);
}

/** 全部待报销（垫付中）的支出，跨月份累计 */
export function listPendingReimbursements(): Transaction[] {
  return getDatabase().getAllSync<Transaction>(
    "SELECT * FROM transactions WHERE type = 'expense' AND reimbursable = 1 ORDER BY date DESC, id DESC",
  );
}

/** 标记某笔垫付已报销到账（冲销：不再计入支出统计，列表里保留并带「已报销」标记） */
export function markReimbursed(id: number, now: string): void {
  getDatabase().runSync(
    'UPDATE transactions SET reimbursable = 2, updated_at = ? WHERE id = ?',
    now,
    id,
  );
}

/** 已报销（冲销）的历史记录，最近在前，默认最多 50 条 */
export function listReimbursed(limit = 50): Transaction[] {
  return getDatabase().getAllSync<Transaction>(
    "SELECT * FROM transactions WHERE type = 'expense' AND reimbursable = 2 ORDER BY updated_at DESC, id DESC LIMIT ?",
    limit,
  );
}

/** 误标「已到账」时恢复为待报销 */
export function revertReimbursement(id: number, now: string): void {
  getDatabase().runSync(
    'UPDATE transactions SET reimbursable = 1, updated_at = ? WHERE id = ?',
    now,
    id,
  );
}

export interface MonthlyTotals {
  /** 'YYYY-MM' */
  month: string;
  expense: number;
  income: number;
}

/**
 * 以 anchor 月为最新一个月，取最近 count 个月（旧→新排列）的收支合计；
 * 没有账单的月份补 0，保证图表月份连续；已报销支出不计入。
 */
export function sumTotalsByRecentMonths(
  count: number,
  anchor: dayjs.Dayjs = dayjs(),
): MonthlyTotals[] {
  const start = anchor.subtract(count - 1, 'month').startOf('month').format('YYYY-MM-DD');
  const end = anchor.endOf('month').format('YYYY-MM-DD');
  const rows = getDatabase().getAllSync<{ month: string; expense: number; income: number }>(
    `SELECT substr(date, 1, 7) AS month,
            COALESCE(SUM(CASE WHEN type = 'expense' AND reimbursable != 2 THEN amount END), 0) AS expense,
            COALESCE(SUM(CASE WHEN type = 'income' THEN amount END), 0) AS income
     FROM transactions
     WHERE date >= ? AND date <= ?
     GROUP BY month`,
    start,
    end,
  );
  const byMonth = new Map(rows.map((row) => [row.month, row]));

  const result: MonthlyTotals[] = [];
  for (let i = count - 1; i >= 0; i--) {
    const month = anchor.subtract(i, 'month').format('YYYY-MM');
    const row = byMonth.get(month);
    result.push({ month, expense: row?.expense ?? 0, income: row?.income ?? 0 });
  }
  return result;
}
