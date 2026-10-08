import 'dayjs/locale/zh-cn.js';
import dayjs from 'dayjs';
import { groupByDate } from '../grouping';
import type { Transaction } from '../../types';

dayjs.locale('zh-cn');

function tx(partial: Partial<Transaction> & Pick<Transaction, 'id' | 'date' | 'amount' | 'type'>): Transaction {
  return {
    category_name: '餐饮',
    note: '',
    created_at: `${partial.date} 12:00:00`,
    updated_at: `${partial.date} 12:00:00`,
    reimbursable: 0,
    ...partial,
  };
}

describe('groupByDate', () => {
  test('空列表返回空数组', () => {
    expect(groupByDate([])).toEqual([]);
  });

  test('按日期分组并倒序排列', () => {
    const groups = groupByDate([
      tx({ id: 1, date: '2026-09-09', amount: 10, type: 'expense' }),
      tx({ id: 2, date: '2026-09-10', amount: 20, type: 'expense' }),
      tx({ id: 3, date: '2026-09-09', amount: 5, type: 'expense' }),
    ]);
    expect(groups.map((g) => g.date)).toEqual(['2026-09-10', '2026-09-09']);
    expect(groups[1].transactions.map((t) => t.id)).toEqual([1, 3]);
  });

  test('日合计：支出与收入分开统计，净额为支出减收入', () => {
    const [group] = groupByDate([
      tx({ id: 1, date: '2026-09-10', amount: 30, type: 'expense' }),
      tx({ id: 2, date: '2026-09-10', amount: 100, type: 'income' }),
      tx({ id: 3, date: '2026-09-10', amount: 20, type: 'expense' }),
    ]);
    expect(group.dayExpense).toBe(50);
    expect(group.dayIncome).toBe(100);
    expect(group.dayTotal).toBe(-50);
  });

  test('只有收入时支出合计为 0', () => {
    const [group] = groupByDate([tx({ id: 1, date: '2026-09-10', amount: 88, type: 'income' })]);
    expect(group.dayExpense).toBe(0);
    expect(group.dayIncome).toBe(88);
  });

  test('已报销的支出不计入日支出，待报销正常计入', () => {
    const [group] = groupByDate([
      tx({ id: 1, date: '2026-09-10', amount: 30, type: 'expense', reimbursable: 2 }),
      tx({ id: 2, date: '2026-09-10', amount: 50, type: 'expense', reimbursable: 1 }),
    ]);
    expect(group.dayExpense).toBe(50);
    expect(group.transactions).toHaveLength(2);
  });

  test('日期标签使用中文星期', () => {
    const [group] = groupByDate([tx({ id: 1, date: '2026-09-10', amount: 1, type: 'expense' })]);
    expect(group.dayLabel).toBe('9月10日 星期四');
  });
});
