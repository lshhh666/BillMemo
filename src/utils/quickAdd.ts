import dayjs from 'dayjs';
import { findQuickCandidates, insertTransaction } from '../database/transactions';
import { listQuickTemplates } from '../database/quickTemplates';
import type { QuickTemplate, TransactionType } from '../types';

/** 一键记账条目：手动模板在前，自动推荐在后 */
export type QuickItem =
  | { source: 'template'; template: QuickTemplate }
  | {
      source: 'auto';
      type: TransactionType;
      category_name: string;
      amount: number;
      note: string;
    };

/** 自动推荐回看的天数窗口 */
export const QUICK_WINDOW_DAYS = 90;
/** 自动推荐最多展示的条数（手动模板不限） */
export const QUICK_AUTO_LIMIT = 6;

function quickKey(type: TransactionType, category: string, amount: number | null): string {
  return `${type}|${category}|${amount ?? ''}`;
}

export function quickItemType(item: QuickItem): TransactionType {
  return item.source === 'template' ? item.template.type : item.type;
}

export function quickItemCategory(item: QuickItem): string {
  return item.source === 'template' ? item.template.category_name : item.category_name;
}

export function quickItemAmount(item: QuickItem): number | null {
  return item.source === 'template' ? item.template.amount : item.amount;
}

export function quickItemNote(item: QuickItem): string {
  return item.source === 'template' ? item.template.note : item.note;
}

/** 固定金额才能一键直记；金额自填模板点按后只是预填表单 */
export function isOneShot(item: QuickItem): boolean {
  return item.source === 'auto' || item.template.amount != null;
}

/** 汇总当前的一键记账条目：手动模板 + 自动推荐（去掉已被模板覆盖的组合） */
export function buildQuickItems(): QuickItem[] {
  const templates = listQuickTemplates();
  const candidates = findQuickCandidates(
    dayjs().subtract(QUICK_WINDOW_DAYS - 1, 'day').format('YYYY-MM-DD'),
    QUICK_AUTO_LIMIT,
  );

  const covered = new Set(
    templates
      .filter((t) => t.amount != null)
      .map((t) => quickKey(t.type, t.category_name, t.amount)),
  );

  const items: QuickItem[] = templates.map((template) => ({ source: 'template', template }));
  for (const c of candidates) {
    if (items.length >= templates.length + QUICK_AUTO_LIMIT) break;
    if (covered.has(quickKey(c.type, c.category_name, c.amount))) continue;
    items.push({
      source: 'auto',
      type: c.type,
      category_name: c.category_name,
      amount: c.amount,
      note: c.note,
    });
  }
  return items;
}

/** 一键入账：以今天的日期直接落库，返回新记录 id 供「撤销」使用 */
export function recordQuickItem(item: QuickItem): { id: number; message: string } {
  const amount = quickItemAmount(item);
  if (amount == null) {
    throw new Error('金额自填模板需要先填金额，不能直接入账');
  }
  const type = quickItemType(item);
  const now = dayjs().format('YYYY-MM-DD HH:mm:ss');
  const note = quickItemNote(item);
  const id = insertTransaction(
    {
      type,
      amount,
      category_name: quickItemCategory(item),
      note,
      date: dayjs().format('YYYY-MM-DD'),
    },
    now,
  );
  const label = type === 'expense' ? '支出' : '收入';
  return { id, message: `已记${label} ¥${amount.toFixed(2)}${note ? ` · ${note}` : ''}` };
}
