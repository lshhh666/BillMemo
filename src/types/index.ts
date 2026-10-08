export type TransactionType = 'expense' | 'income';

export interface Transaction {
  id: number;
  type: TransactionType;
  amount: number;
  category_name: string;
  note: string;
  date: string;
  created_at: string;
  updated_at: string;
  /** 报销标记：0 普通 / 1 待报销（垫付中）/ 2 已报销（不计入支出统计，列表里保留） */
  reimbursable: number;
}

export interface Category {
  id: number;
  name: string;
  type: TransactionType;
  icon: string;
  is_preset: number;
  sort_order: number;
  created_at?: string;
  /** 自定义分类选用的线条图标（取值为预设分类名，如 '餐饮'）；预设分类为 null，按名字映射 */
  icon_key?: string | null;
}

export interface Budget {
  id: number;
  month: string;
  amount: number;
  created_at: string;
  updated_at: string;
}

/** 一键记账的手动模板；amount 为 null 表示「金额自填」型，点按后只预填表单 */
export interface QuickTemplate {
  id: number;
  type: TransactionType;
  amount: number | null;
  category_name: string;
  note: string;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

/** 固定账单：每月固定日期到期，打开 App 时提醒确认入账 */
export interface RecurringBill {
  id: number;
  title: string;
  type: TransactionType;
  amount: number;
  category_name: string;
  note: string;
  /** 1~31；29~31 超出当月天数时按当月最后一天处理 */
  day_of_month: number;
  enabled: number;
  /** 最近已处理（确认或跳过）的月份 'YYYY-MM'，防止同月重复提醒 */
  last_handled: string | null;
  /** 最近一次处理方式：'recorded' 已确认入账 / 'skipped' 已跳过；旧数据为 null 视为 recorded */
  last_action?: string | null;
  created_at: string;
  updated_at: string;
}

export interface MonthlySummary {
  totalExpense: number;
  totalIncome: number;
  balance: number;
}
