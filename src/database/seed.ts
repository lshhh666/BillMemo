import type { SQLiteDatabase } from 'expo-sqlite';
import { PRESET_EXPENSE_CATEGORIES, PRESET_INCOME_CATEGORIES } from '../constants/categories';

export function seedDatabase(db: SQLiteDatabase) {
  db.execSync(`
    CREATE TABLE IF NOT EXISTS categories (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      type TEXT NOT NULL CHECK(type IN ('expense', 'income')),
      icon TEXT NOT NULL,
      is_preset INTEGER NOT NULL DEFAULT 1,
      sort_order INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
      icon_key TEXT
    );

    CREATE TABLE IF NOT EXISTS transactions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      type TEXT NOT NULL CHECK(type IN ('expense', 'income')),
      amount REAL NOT NULL,
      category_name TEXT NOT NULL,
      note TEXT DEFAULT '',
      date TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
      reimbursable INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS budgets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      month TEXT NOT NULL UNIQUE,
      amount REAL NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
    );

    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS quick_templates (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      type TEXT NOT NULL CHECK(type IN ('expense', 'income')),
      amount REAL,
      category_name TEXT NOT NULL,
      note TEXT DEFAULT '',
      sort_order INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
    );

    CREATE TABLE IF NOT EXISTS recurring_bills (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      type TEXT NOT NULL CHECK(type IN ('expense', 'income')),
      amount REAL NOT NULL,
      category_name TEXT NOT NULL,
      note TEXT DEFAULT '',
      day_of_month INTEGER NOT NULL CHECK(day_of_month BETWEEN 1 AND 31),
      enabled INTEGER NOT NULL DEFAULT 1,
      last_handled TEXT,
      last_action TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
    );

    CREATE INDEX IF NOT EXISTS idx_transactions_date ON transactions(date);
  `);

  // 旧版本升级：给已存在的 categories 表补 icon_key 列（自定义分类用），建新库时上面的建表语句已包含
  const columns = db.getAllSync<{ name: string }>('PRAGMA table_info(categories)');
  if (!columns.some((col) => col.name === 'icon_key')) {
    db.execSync('ALTER TABLE categories ADD COLUMN icon_key TEXT');
  }

  // 旧版本升级：给已存在的 transactions 表补 reimbursable 列（报销标记用）
  const txColumns = db.getAllSync<{ name: string }>('PRAGMA table_info(transactions)');
  if (!txColumns.some((col) => col.name === 'reimbursable')) {
    db.execSync('ALTER TABLE transactions ADD COLUMN reimbursable INTEGER NOT NULL DEFAULT 0');
  }

  // 旧版本升级：给已存在的 recurring_bills 表补 last_action 列（区分已记账/已跳过）
  const billColumns = db.getAllSync<{ name: string }>('PRAGMA table_info(recurring_bills)');
  if (billColumns.some((col) => col.name === 'last_handled') && !billColumns.some((col) => col.name === 'last_action')) {
    db.execSync("ALTER TABLE recurring_bills ADD COLUMN last_action TEXT");
  }

  const existing = db.getFirstSync<{ cnt: number }>(
    'SELECT COUNT(*) as cnt FROM categories WHERE is_preset = 1',
  );

  if (existing && existing.cnt === 0) {
    const insert = db.prepareSync(
      'INSERT INTO categories (name, type, icon, is_preset, sort_order) VALUES (?, ?, ?, 1, ?)',
    );

    const all = [...PRESET_EXPENSE_CATEGORIES, ...PRESET_INCOME_CATEGORIES];
    all.forEach((cat, index) => {
      insert.executeSync(cat.name, cat.type, cat.icon, index);
    });

    insert.finalizeSync();
  }
}
