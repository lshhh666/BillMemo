import { getDatabase } from './index';
import type { QuickTemplate, TransactionType } from '../types';

export interface QuickTemplateInput {
  type: TransactionType;
  /** null = 金额自填型模板 */
  amount: number | null;
  category_name: string;
  note: string;
}

export function listQuickTemplates(): QuickTemplate[] {
  return getDatabase().getAllSync<QuickTemplate>(
    'SELECT * FROM quick_templates ORDER BY sort_order, id',
  );
}

export function insertQuickTemplate(input: QuickTemplateInput, now: string): number {
  const row = getDatabase().getFirstSync<{ max: number | null }>(
    'SELECT MAX(sort_order) AS max FROM quick_templates',
  );
  const sortOrder = (row?.max ?? -1) + 1;
  const result = getDatabase().runSync(
    'INSERT INTO quick_templates (type, amount, category_name, note, sort_order, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
    input.type,
    input.amount,
    input.category_name,
    input.note,
    sortOrder,
    now,
    now,
  );
  return Number(result.lastInsertRowId);
}

/** 返回受影响行数；为 0 说明模板已不存在 */
export function updateQuickTemplate(id: number, input: QuickTemplateInput, now: string): number {
  const result = getDatabase().runSync(
    'UPDATE quick_templates SET type = ?, amount = ?, category_name = ?, note = ?, updated_at = ? WHERE id = ?',
    input.type,
    input.amount,
    input.category_name,
    input.note,
    now,
    id,
  );
  return result.changes;
}

export function deleteQuickTemplate(id: number): void {
  getDatabase().runSync('DELETE FROM quick_templates WHERE id = ?', id);
}

/** 查找同「类型+分类+金额」的已有固定金额模板；设置重复时调用方可以改为更新 */
export function findFixedTemplate(
  type: TransactionType,
  category_name: string,
  amount: number,
): QuickTemplate | null {
  return (
    getDatabase().getFirstSync<QuickTemplate>(
      'SELECT * FROM quick_templates WHERE type = ? AND category_name = ? AND amount = ? LIMIT 1',
      type,
      category_name,
      amount,
    ) ?? null
  );
}
