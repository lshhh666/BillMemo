# PureCash（BillMemo）

<p>
  <img src="docs/screenshots/home-light.png" width="260" alt="首页（浅色，含预算余量）" />
  <img src="docs/screenshots/home-dark.png" width="260" alt="首页（深色，超支状态）" />
  <img src="docs/screenshots/statistics.png" width="260" alt="统计页" />
</p>

极简的个人记账应用：记一笔、按月看账单、分类统计、月度预算、深色模式，数据完全存在本地。

当前主题改版的界面变化、功能保留范围和验证记录见 [主题改版说明](docs/theme-refresh.md)。Web 预览使用 `http://localhost:8082`；额外功能回归可运行 `node scripts/e2e/theme-parity.mjs`。

- 技术栈：Expo SDK 54 · React Native 0.81 · expo-router · expo-sqlite · TypeScript
- 平台：iOS / Android 为主；Web 仅作开发预览

## 目录

```
app/                 expo-router 页面
  _layout.tsx        根布局：dayjs 中文、数据库预热（仅 Web）、OTA 更新提示、桌面限宽
  recurring-bills.tsx  固定账单管理页（列表 / 新建 / 编辑 / 暂停）
  (tabs)/            首页(index) / 统计(statistics) / 我的(profile)
src/
  components/        金额键盘、分类格子、日期选择、饼图、滑动行、更新弹窗、一键记账推荐条、固定账单到期确认
  database/          index.ts（打开库）、seed.ts（建表与预设分类）、
                     transactions / categories / budgets / settings / quickTemplates / recurringBills（数据访问层）、
                     backup.ts（备份/恢复）、backupFormat.ts（备份文件解析校验，纯函数）
  context/           主题（持久化到 settings 表）
  state/             首页 → 记账页的"编辑请求"传递
  utils/             showAlert、saveTextFile、金额键盘规则、按天分组、日期区间、LIKE 转义（均配单元测试）、
                     quickAdd（一键记账推荐与入账）、appShortcuts（桌面图标快捷菜单同步）
scripts/
  web-preview.js     Web 预览代理（见下文）
  patch-expo-sqlite-web.js   postinstall 补丁（见下文）
  e2e/               Web 端端到端测试
```

## 开发

```bash
npm install                 # 会自动执行 postinstall 补丁
npm run typecheck           # tsc --noEmit
npm test                    # 纯逻辑单元测试（jest-expo）
npx expo start              # 手机装 Expo Go 扫码，或按提示打开
```

### Web 预览

浏览器里预览需要两个进程：

```bash
npx expo start --port 8081  # 终端 1
npm run web:preview         # 终端 2，然后用 Chrome / Edge 打开 http://localhost:8082
```

为什么不能直接开 8081：expo-sqlite 在浏览器里用的是同步 API，依赖 `SharedArrayBuffer`，而浏览器只在页面带
`Cross-Origin-Opener-Policy` / `Cross-Origin-Embedder-Policy` 响应头（跨域隔离）时才开放它。Expo CLI 返回的首页 HTML
加不上这两个头，所以 `scripts/web-preview.js` 起了一个零依赖的本地代理统一补头，并透传 WebSocket 保留热更新。

注意：
- 必须用真正的 Chrome / Edge / Firefox。某些内嵌浏览器（例如 Electron 套壳的工具内置浏览器）不开放
  `SharedArrayBuffer`，应用会显示一段提示而不是启动。
- 浏览器里同一时间只能有一个标签页打开本应用（OPFS 文件句柄独占），开第二个会初始化失败。
- 每个浏览器各自存一份数据，和手机上的数据互不相通。

### Web 端为什么有这些特殊处理

1. **expo-sqlite 补丁**（`scripts/patch-expo-sqlite-web.js`，随 `postinstall` 执行，只改 Web 端文件，原生不受影响）：
   - 结果长度前缀只写了 1 字节，超过 255 字节的查询结果会被截断；
   - Chrome 152+ 上同步等待预算只有约 50ms，首次打开数据库必然超时；
   - 错误对象序列化后丢失消息，只剩 `[object Object]`。
   升级 expo-sqlite 后若脚本提示"未找到目标代码"，说明上游已改动，需要重新核对这三处。
2. **数据库预热**（`app/_layout.tsx` 的 `DatabaseGate`）：Chrome 里 worker 的启动依赖主线程，而同步查询会把主线程自旋锁死，
   所以 Web 端首屏前先用异步 API 把 worker 和 wasm 拉起来。原生端直接放行。
3. **showAlert**（`src/utils/alert.ts`）：React Native Web 的 `Alert.alert` 是空实现，Web 端退化为浏览器原生对话框。

### 端到端测试（Web）

```bash
npm run e2e:web             # 需要上面两个进程已在运行；自动启停无头 Chrome
npm run e2e:web smoke       # 只跑基础流程
npm run e2e:web features    # 只跑编辑 / 备份 / 恢复
```

截图和下载产物在 `scripts/e2e/reports/`（已忽略提交）。找不到浏览器时可用环境变量 `CHROME_PATH` 指定。

## 自定义分类

预设分类不够用时，在记账的分类格子里点最后一个「＋ 新增」，自己输入分类名（最多 8 个字），
并从现有的 10 个线条图标里挑一个（比如建「咖啡」用餐饮图标）。支出和收入各自维护。

- 新建后自动选中，直接继续记账；也出现在固定账单表单里。
- **长按自定义分类可删除**；预设分类不可删。删除不影响已记的账单（名称金额都保留，图标回退）。
- 自定义分类与预设一样参与「常用分类排前」和一键记账的自动推荐。

## 报销标记（垫付）

公司报销的支出不该算进真实消费。记支出时打开「🧾 待报销」开关（仅支出可用），这笔钱就进入垫付状态：

- 首页账单带橙色「待报销」徽章，仍计入支出（钱确实出了）；
- 统计页「🧾 报销与垫付」卡片分两组：**待报销**（跨月累计，点「已到账」即冲销——这笔账自动从
  **所有支出统计**里剔除）和**已报销历史**（默认收起，展开可查、显示本月已报销合计，误标可「恢复」为待报销）；
- 编辑已报销的账单不会丢失状态；旧数据不受影响，备份自动兼容。

## 月度报告

统计页新增「月度报告」卡片（跟随月份切换）：

- **环比**：所选月份支出/收入较上月的涨跌百分比；
- **近 6 个月结余**：柱状图，收入大于支出在基线上方（绿）、反之在下方（红），一眼看攒钱趋势；
- **近 12 个月累计**：支出 / 收入 / 结余总账。

## 固定账单

每月固定日期、固定金额的账（房租、话费、会员、工资），到期后打开 App 会提醒确认，不用重复手记。

- **入口**：「我的 → 固定账单」，可新建 / 编辑 / 暂停（开关）/ 删除；支出收入都支持；每张账单显示本月状态徽章（待记账 / 已记账 / 本月跳过）。
- **到期确认**：到期日之后打开 App，首页弹出确认卡片——「确认入账」（记在到期日当天，备注默认带账单名，Toast 可撤销）/「本月跳过」（下月再提醒）/「稍后」（下次进首页再问）。同月只提醒一次，不会重复入账。
- **月末日期**：每月 29~31 日自动收敛到当月最后一天（2 月也正确处理）。
- **设计取舍**：不做系统通知栏推送（那需要原生模块和重新打安装包），提醒完全在 App 内发生——打开 App 才提醒。

## 一键记账

针对"经常记、金额固定"的开销（通勤、出勤补贴等）省去选分类、敲金额的重复操作。

- **入口**：记一笔弹窗顶部一排推荐卡片；桌面图标长按菜单（iOS / Android，最多 3 个快捷入账 + 1 个记一笔）。
- **自动推荐**：最近 90 天内「类型+分类+金额」出现 ≥3 次的组合，按频次排前，最多 6 个；
  一键入账会带上该组合下最常出现的备注。新用户或没有高频记录时整行自动隐藏。
- **手动模板**：长按首页任意账单 →「设为一键记账」，可选固定金额或金额自填两种；
  长按弹窗里的模板卡片可编辑（金额清零保存即变为金额自填）或删除。模板排推荐条最前（带 📌），并覆盖同组合的自动推荐。
- **移除不想要的推荐**：长按自动推荐卡片 →「不再推荐」；移除后长按「⚡ 一键记账」标题可全部恢复。
- **防误触**：一键入账后的 Toast 带「撤销」按钮（约 5 秒内可点），点了直接删掉刚插入的记录。
- 首次出现自动推荐时会显示一行小字说明（展示一次后写入 settings 不再出现）。

## 数据

SQLite 文件 `billmemo.db`，六张表：`transactions`（账单）、`categories`（分类；1.6.0 起支持自定义，icon_key 存线条图标键）、`budgets`（月度预算，按月唯一）、
`settings`（键值对，目前存主题、一键记账引导标记）、`quick_templates`（一键记账手动模板，amount 为 NULL 表示金额自填型）、
`recurring_bills`（固定账单，last_handled 记录最近处理的月份）。

- 「备份全部数据」导出 JSON（含六张表，备份格式 v3），「从备份恢复」校验后整体覆盖，在一个事务里完成；
  v1/v2 旧备份导入时缺失的表按空处理，完全兼容。
- 「导出账单 CSV」只用于在表格软件里查看，不是恢复格式。
- 账单表存的是分类**名称**而不是 id。以后若做分类重命名，必须同步更新历史记录。

## 发布

```bash
eas build -p android --profile preview      # 内测 APK（channel: preview）
eas update --channel preview -m "说明"      # 向该渠道推送 OTA 更新
eas build -p android --profile production   # 正式包（channel: production）
```

- 发新版本前改 `app.json` 和 `package.json` 里的 `version`，「我的」页显示的就是它。
- 1.4.0 起新增原生依赖 `expo-quick-actions`（桌面图标快捷菜单），**必须重新出原生包**（EAS build 或新开发构建），
  纯 OTA 推送不会包含新的原生模块；本地开发需先 `npx expo prebuild` 或用新的开发构建。
- 1.5.0（固定账单）无新原生模块，纯 OTA 即可发布；日常发版记得 preview 和 production 两个通道都推。
- 「检查更新」只在 EAS 构建的独立安装包里有效；Expo Go、开发构建和 Web 会给出提示。

## 已知限制

- 使用的 `Swipeable` 已被 react-native-gesture-handler 标记废弃，升级该库前需换成 `ReanimatedSwipeable`。
- 桌面图标快捷菜单：Android 上快捷项不显示小图标（需配置 adaptive icon 资源）；
  iOS 18+ 部分系统上点击快捷项无响应是 expo-quick-actions 的上游未修复问题（应用内一键记账不受影响）。
