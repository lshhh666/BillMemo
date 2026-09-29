import type { Transaction, Category, Budget, QuickTemplate, RecurringBill } from '../types';

export interface BackupFile {
  app: 'PureCash';
  /** v2 起携带一键记账模板；v3 起携带固定账单；旧备份解析后缺失项为空数组 */
  version: number;
  exportedAt: string;
  categories: Category[];
  transactions: Transaction[];
  budgets: Budget[];
  settings: { key: string; value: string }[];
  quickTemplates: QuickTemplate[];
  recurringBills: RecurringBill[];
}

/** 解析并校验备份文件内容；不合法时抛出带中文说明的错误 */
export function parseBackup(text: string): BackupFile {
  let data: any;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error('文件内容不是有效的 JSON');
  }
  if (
    !data ||
    data.app !== 'PureCash' ||
    !Array.isArray(data.transactions) ||
    !Array.isArray(data.categories)
  ) {
    throw new Error('这不是 PureCash 的备份文件');
  }
  for (const t of data.transactions) {
    if (
      typeof t.amount !== 'number' ||
      typeof t.date !== 'string' ||
      typeof t.category_name !== 'string' ||
      (t.type !== 'expense' && t.type !== 'income')
    ) {
      throw new Error('备份文件中的账单数据格式不正确');
    }
  }
  return {
    ...data,
    budgets: Array.isArray(data.budgets) ? data.budgets : [],
    settings: Array.isArray(data.settings) ? data.settings : [],
    quickTemplates: Array.isArray(data.quickTemplates) ? parseQuickTemplates(data.quickTemplates) : [],
    recurringBills: Array.isArray(data.recurringBills) ? parseRecurringBills(data.recurringBills) : [],
  };
}

/** 旧版本导出的 amount 缺失或非法时按「金额自填」处理 */
function parseQuickTemplates(list: any[]): QuickTemplate[] {
  return list
    .filter((q) => (q.type === 'expense' || q.type === 'income') && typeof q.category_name === 'string')
    .map((q) => ({
      id: typeof q.id === 'number' ? q.id : 0,
      type: q.type,
      amount: typeof q.amount === 'number' ? q.amount : null,
      category_name: q.category_name,
      note: typeof q.note === 'string' ? q.note : '',
      sort_order: typeof q.sort_order === 'number' ? q.sort_order : 0,
      created_at: typeof q.created_at === 'string' ? q.created_at : '',
      updated_at: typeof q.updated_at === 'string' ? q.updated_at : '',
    }));
}

/** 固定账单的字段收敛：日期越界按 1 处理 */
function parseRecurringBills(list: any[]): RecurringBill[] {
  return list
    .filter(
      (b) =>
        (b.type === 'expense' || b.type === 'income') &&
        typeof b.category_name === 'string' &&
        typeof b.amount === 'number',
    )
    .map((b) => ({
      id: typeof b.id === 'number' ? b.id : 0,
      title: typeof b.title === 'string' ? b.title : '',
      type: b.type,
      amount: b.amount,
      category_name: b.category_name,
      note: typeof b.note === 'string' ? b.note : '',
      day_of_month:
        typeof b.day_of_month === 'number' && b.day_of_month >= 1 && b.day_of_month <= 31
          ? Math.floor(b.day_of_month)
          : 1,
      enabled: b.enabled === 0 ? 0 : 1,
      last_handled: typeof b.last_handled === 'string' ? b.last_handled : null,
      created_at: typeof b.created_at === 'string' ? b.created_at : '',
      updated_at: typeof b.updated_at === 'string' ? b.updated_at : '',
    }));
}
