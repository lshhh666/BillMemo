import dayjs from 'dayjs';
import type { Transaction } from '../types';

export interface DailyGroup {
  date: string;
  dayLabel: string;
  /** 当日净支出：支出为正、收入为负 */
  dayTotal: number;
  /** 当日支出合计 */
  dayExpense: number;
  /** 当日收入合计 */
  dayIncome: number;
  transactions: Transaction[];
}

/** 按日期分组，日期倒序；组内保持传入顺序 */
export function groupByDate(transactions: Transaction[]): DailyGroup[] {
  const grouped: Record<string, Transaction[]> = {};
  transactions.forEach((t) => {
    if (!grouped[t.date]) grouped[t.date] = [];
    grouped[t.date].push(t);
  });

  return Object.entries(grouped)
    .map(([date, items]) => {
      let dayExpense = 0;
      let dayIncome = 0;
      items.forEach((t) => {
        if (t.type === 'expense') {
          // 已报销的垫付不计入当日支出（列表里仍展示）
          if (t.reimbursable !== 2) dayExpense += t.amount;
        } else {
          dayIncome += t.amount;
        }
      });
      return {
        date,
        dayLabel: dayjs(date).format('M月D日 dddd'),
        dayTotal: dayExpense - dayIncome,
        dayExpense,
        dayIncome,
        transactions: items,
      };
    })
    .sort((a, b) => b.date.localeCompare(a.date));
}
