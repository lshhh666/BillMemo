import dayjs from 'dayjs';
import { getDatabase } from './index';
import type { BackupFile } from './backupFormat';
import type { Transaction, Category, Budget, QuickTemplate, RecurringBill } from '../types';

export { parseBackup } from './backupFormat';
export type { BackupFile } from './backupFormat';

export function createBackup(): BackupFile {
  const db = getDatabase();
  return {
    app: 'PureCash',
    version: 3,
    exportedAt: dayjs().format('YYYY-MM-DD HH:mm:ss'),
    categories: db.getAllSync<Category>('SELECT * FROM categories ORDER BY id'),
    transactions: db.getAllSync<Transaction>('SELECT * FROM transactions ORDER BY id'),
    budgets: db.getAllSync<Budget>('SELECT * FROM budgets ORDER BY id'),
    settings: db.getAllSync<{ key: string; value: string }>('SELECT key, value FROM settings'),
    quickTemplates: db.getAllSync<QuickTemplate>('SELECT * FROM quick_templates ORDER BY id'),
    recurringBills: db.getAllSync<RecurringBill>('SELECT * FROM recurring_bills ORDER BY id'),
  };
}

/** 用备份内容整体替换当前数据库，返回恢复的账单条数 */
export function restoreBackup(backup: BackupFile): number {
  const db = getDatabase();
  const now = dayjs().format('YYYY-MM-DD HH:mm:ss');

  db.withTransactionSync(() => {
    db.runSync('DELETE FROM transactions');
    db.runSync('DELETE FROM budgets');
    db.runSync('DELETE FROM categories');
    db.runSync('DELETE FROM settings');
    db.runSync('DELETE FROM quick_templates');
    db.runSync('DELETE FROM recurring_bills');

    for (const c of backup.categories) {
      db.runSync(
        'INSERT INTO categories (id, name, type, icon, is_preset, sort_order, created_at, icon_key) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
        c.id,
        c.name,
        c.type,
        c.icon,
        c.is_preset ?? 1,
        c.sort_order ?? 0,
        c.created_at ?? now,
        (c as { icon_key?: string | null }).icon_key ?? null,
      );
    }
    for (const t of backup.transactions) {
      db.runSync(
        'INSERT INTO transactions (id, type, amount, category_name, note, date, created_at, updated_at, reimbursable) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
        t.id,
        t.type,
        t.amount,
        t.category_name,
        t.note ?? '',
        t.date,
        t.created_at ?? now,
        t.updated_at ?? now,
        t.reimbursable ?? 0,
      );
    }
    for (const b of backup.budgets) {
      db.runSync(
        'INSERT INTO budgets (id, month, amount, created_at, updated_at) VALUES (?, ?, ?, ?, ?)',
        b.id,
        b.month,
        b.amount,
        b.created_at ?? now,
        b.updated_at ?? now,
      );
    }
    for (const s of backup.settings) {
      db.runSync('INSERT INTO settings (key, value) VALUES (?, ?)', s.key, s.value);
    }
    for (const q of backup.quickTemplates) {
      db.runSync(
        'INSERT INTO quick_templates (id, type, amount, category_name, note, sort_order, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
        q.id,
        q.type,
        q.amount ?? null,
        q.category_name,
        q.note ?? '',
        q.sort_order ?? 0,
        q.created_at ?? now,
        q.updated_at ?? now,
      );
    }
    for (const b of backup.recurringBills) {
      db.runSync(
        'INSERT INTO recurring_bills (id, title, type, amount, category_name, note, day_of_month, enabled, last_handled, last_action, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        b.id,
        b.title ?? '',
        b.type,
        b.amount,
        b.category_name,
        b.note ?? '',
        b.day_of_month ?? 1,
        b.enabled ?? 1,
        b.last_handled ?? null,
        (b as { last_action?: string | null }).last_action ?? null,
        b.created_at ?? now,
        b.updated_at ?? now,
      );
    }
  });

  return backup.transactions.length;
}
