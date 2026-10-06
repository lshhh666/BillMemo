import dayjs from 'dayjs';
import { getDatabase } from './index';
import type { Category, TransactionType } from '../types';

export function listCategories(): Category[] {
  return getDatabase().getAllSync<Category>('SELECT * FROM categories ORDER BY sort_order');
}

export function listCategoriesByType(type: TransactionType): Category[] {
  return getDatabase().getAllSync<Category>(
    'SELECT * FROM categories WHERE type = ? ORDER BY sort_order',
    type,
  );
}

/** 新建自定义分类，追加在末尾；icon_key 取预设分类名（如 '餐饮'），渲染时映射到线条图标 */
export function insertCustomCategory(
  name: string,
  type: TransactionType,
  iconKey: string,
): number {
  const row = getDatabase().getFirstSync<{ max: number | null }>(
    'SELECT MAX(sort_order) AS max FROM categories',
  );
  const sortOrder = (row?.max ?? -1) + 1;
  const result = getDatabase().runSync(
    'INSERT INTO categories (name, type, icon, is_preset, sort_order, created_at, icon_key) VALUES (?, ?, ?, 0, ?, ?, ?)',
    name,
    type,
    '📦',
    sortOrder,
    dayjs().format('YYYY-MM-DD HH:mm:ss'),
    iconKey,
  );
  return Number(result.lastInsertRowId);
}

/** 删除自定义分类（预设分类不可删）；已记的账单不受影响，仅名称保留 */
export function deleteCustomCategory(id: number): void {
  getDatabase().runSync('DELETE FROM categories WHERE id = ? AND is_preset = 0', id);
}
