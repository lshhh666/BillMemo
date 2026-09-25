import { Platform } from 'react-native';
import * as QuickActions from 'expo-quick-actions';
import {
  isOneShot,
  quickItemAmount,
  quickItemCategory,
  quickItemNote,
  quickItemType,
  type QuickItem,
} from './quickAdd';

/** 分类 → iOS SF Symbol；长按图标菜单里给快捷项配个小图标 */
const CATEGORY_SYMBOLS: Record<string, string> = {
  餐饮: 'symbol:fork.knife',
  交通: 'symbol:tram.fill',
  购物: 'symbol:bag.fill',
  娱乐: 'symbol:gamecontroller.fill',
  居住: 'symbol:house.fill',
  医疗: 'symbol:cross.case.fill',
  其他: 'symbol:shippingbox.fill',
  工资: 'symbol:yensign.circle.fill',
  兼职: 'symbol:bolt.fill',
  理财: 'symbol:chart.line.uptrend.xyline',
};

/** 图标菜单里最多放几个快捷入账项（系统一般限制 4 个，留 1 个给「记一笔」） */
const SHORTCUT_QUICK_LIMIT = 3;

let lastSignature = '';

/**
 * 把最常用的一键记账条目同步到桌面图标的长按快捷菜单（3 个快捷入账 + 1 个记一笔）。
 * 内容没变化时跳过原生调用；web 端没有此能力，直接返回。
 * 快捷项按当前推荐顺序传下标（params.index），点按时由首页按同一顺序定位并直接入账。
 */
export function syncAppShortcuts(items: QuickItem[]): void {
  if (Platform.OS === 'web') return;

  const usable = items.filter(isOneShot).slice(0, SHORTCUT_QUICK_LIMIT);
  const actions: QuickActions.Action[] = usable.map((item, index) => {
    const category = quickItemCategory(item);
    const amount = quickItemAmount(item);
    const note = quickItemNote(item);
    return {
      id: `quick-item-${index}`,
      title: amount != null ? `${category} ¥${String(Number(amount.toFixed(2)))}` : category,
      subtitle: note || (quickItemType(item) === 'income' ? '记一笔收入' : '记一笔支出'),
      icon: CATEGORY_SYMBOLS[category] ?? 'symbol:plus.circle.fill',
      params: { purecashQuick: 'item', index },
    };
  });
  actions.push({
    id: 'quick-new',
    title: '记一笔',
    subtitle: '打开记账面板',
    icon: 'compose',
    params: { purecashQuick: 'new' },
  });

  const signature = actions.map((a) => `${a.title}|${a.subtitle ?? ''}`).join('~');
  if (signature === lastSignature) return;
  lastSignature = signature;
  QuickActions.setItems(actions).catch(() => {
    // 快捷菜单同步失败不影响应用本身，静默跳过
  });
}
