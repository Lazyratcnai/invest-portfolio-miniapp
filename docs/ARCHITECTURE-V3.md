# 投资管家 V3 — 生产级架构设计

> 基于 V2 架构审查反馈 + 快速上线目标，设计可直接落地的生产级架构

---

## 一、现有项目诊断

### 1.1 已完成 ✅

| 层级 | 文件 | 状态 |
|------|------|------|
| 工具层 utils/ | format.js / date.js / constants.js / validators.js / throttle.js | ✅ 已实现 |
| 服务层 services/ | cloud.js / portfolio.js / transaction.js / holding.js / import.js / export.js / index-data.js | ✅ 已实现 |
| 状态管理 store/ | userStore.js / portfolioStore.js | ✅ 已实现 |
| 组件层 components/ | empty-state / transaction-item / loading | ✅ 已实现 |
| 首页 + 组合列表页 | Store 绑定 + Service 替换 | ✅ 已完成 |
| 组合详情页 | Service 替换 + Promise.all 并行请求 | ✅ 已完成 |
| 云函数 | user / portfolio / transaction / holding / index / data | ✅ 6 个已部署 |

### 1.2 待修复 🔴

| # | 问题 | 严重度 | 来源 |
|---|------|--------|------|
| 1 | transaction-item 模板内 `.toFixed()` 跨基础库不稳定 | 🔴 P0 | ARCHITECTURE-REVIEW #2 |
| 2 | loading 组件缺旋转动画 | 🔴 P0 | ARCHITECTURE-REVIEW #3 |
| 3 | parseChineseDate 跨年日期错误 | 🟡 P1 | ARCHITECTURE-REVIEW #6 |
| 4 | validators 不支持估值类型 amount=0 | 🟡 P1 | ARCHITECTURE-REVIEW #7 |
| 5 | CLOUD_ENV 硬编码，无环境切换能力 | 🔵 P2 | ARCHITECTURE-REVIEW #8 |
| 6 | constants.js TRADE_TYPE_MAP 与 format.js 重复映射 | 🔵 P2 | ARCHITECTURE-REVIEW #9 |
| 7 | profile.js 全量拉流水只取 `.length` | 🔴 P0 | ARCHITECTURE-REVIEW #1 |
| 8 | trade.js 无防重复提交 | 🟡 P1 | ARCHITECTURE-REVIEW #7 |
| 9 | trade.js 市值输入无法清空 | 🟡 P1 | ARCHITECTURE-REVIEW #3 |
| 10 | 首页累计收益计算语义错误 | 🟡 P1 | ARCHITECTURE-REVIEW #8 |

### 1.3 待建设 🔲

| 模块 | 优先级 | 说明 |
|------|--------|------|
| 净值走势图 (chartPackage) | P1 | 核心可视化能力，影响用户感知 |
| 分享功能 (onShareAppMessage) | P0 | 增长杠杆，审核要求 |
| 隐私协议页面 | P0 | 审核必须，否则 100% 被拒 |
| 数据统计/上报 | P2 | 上线后迭代 |
| 订阅消息 | P1 | 用户留存（估值提醒、收益变动） |

---

## 二、V3 架构总览

```
┌─────────────────────────────────────────────────────────┐
│                      页面层 Pages                        │
│  index ── portfolio ── profile ── detail ── trade ── ... │
├─────────────────────────────────────────────────────────┤
│                     组件层 Components                     │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐   │
│  │ empty-state  │  │transaction-  │  │   loading    │   │
│  │              │  │    item      │  │              │   │
│  └──────────────┘  └──────────────┘  └──────────────┘   │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐   │
│  │ metric-card  │  │ index-picker │  │  nav-line    │   │
│  │ (V3 新增)    │  │  (V3 新增)   │  │  (图表分包)   │   │
│  └──────────────┘  └──────────────┘  └──────────────┘   │
├─────────────────────────────────────────────────────────┤
│                    状态管理层 Store                       │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐   │
│  │  userStore   │  │ portfolioStore│  │ marketStore  │   │
│  │  (登录/设置)  │  │  (组合/汇总)  │  │ (V3 新增)    │   │
│  └──────────────┘  └──────────────┘  └──────────────┘   │
├─────────────────────────────────────────────────────────┤
│                    服务层 Services                        │
│  cloud ── portfolio ── transaction ── holding            │
│  import ── export ── index-data ── analytics (V3 新增)   │
├─────────────────────────────────────────────────────────┤
│                    工具层 Utils                           │
│  format ── date ── constants ── validators ── throttle   │
│  ── env (V3 新增，环境管理) ── format.wxs (V3 新增)      │
└─────────────────────────────────────────────────────────┘
              ↕ wx.cloud.callFunction
┌─────────────────────────────────────────────────────────┐
│                  云函数层 CloudFunctions                   │
│  user / portfolio / transaction / holding / index / data  │
│  + analytics (V3 新增，事件上报)                          │
└─────────────────────────────────────────────────────────┘
              ↕ 外部 API
┌─────────────────────────────────────────────────────────┐
│                   第三方数据源                             │
│  腾讯行情 API ── Tushare Pro ── 东方财富 API              │
└─────────────────────────────────────────────────────────┘
```

---

## 三、V3 核心设计变更

### 3.1 WXS 模板格式化层（解决 `.toFixed()` 问题）

**问题**：WXML 模板中直接调用 `.toFixed()` 在部分基础库版本下不工作。

**方案**：新增 `utils/format.wxs`，WXML 通过 `<wxs>` 模块调用格式化函数。

```javascript
// utils/format.wxs
function formatMoney(value, decimals) {
  decimals = decimals || 2
  if (value === null || value === undefined) return '0.00'
  var num = parseFloat(value)
  if (isNaN(num)) return '0.00'
  var fixed = num.toFixed(decimals)
  // 简单千分位（WXS 不支持正则反向引用）
  var parts = fixed.split('.')
  var intPart = parts[0]
  var result = ''
  var count = 0
  for (var i = intPart.length - 1; i >= 0; i--) {
    if (count > 0 && count % 3 === 0) result = ',' + result
    result = intPart[i] + result
    count++
  }
  return result + (parts[1] ? '.' + parts[1] : '')
}

function formatPercent(value) {
  if (value === null || value === undefined) return '0.00%'
  var num = parseFloat(value)
  if (isNaN(num)) return '0.00%'
  var sign = num > 0 ? '+' : ''
  return sign + num.toFixed(2) + '%'
}

function formatNav(value) {
  if (value === null || value === undefined) return '1.0000'
  return parseFloat(value).toFixed(4)
}

function getProfitClass(value) {
  if (value > 0) return 'up'
  if (value < 0) return 'down'
  return 'neutral'
}

function formatTradeType(type) {
  var map = { deposit: '转入', withdrawal: '转出', valuation: '估值' }
  return map[type] || type
}

function formatTradeIcon(type) {
  var map = { deposit: '↑', withdrawal: '↓', valuation: '●' }
  return map[type] || '●'
}

module.exports = {
  formatMoney: formatMoney,
  formatPercent: formatPercent,
  formatNav: formatNav,
  getProfitClass: getProfitClass,
  formatTradeType: formatTradeType,
  formatTradeIcon: formatTradeIcon,
}
```

**使用方式**：
```xml
<!-- transaction-item.wxml -->
<wxs src="../../utils/format.wxs" module="fmt" />
<text class="txn-nav">净值 {{ fmt.formatNav(item.nav) }}</text>
<text class="txn-amount">{{ fmt.formatMoney(item.amount) }}</text>
```

**收益**：彻底消除模板 `.toFixed()` 兼容性问题，同时减少 `observers` 中的预格式化代码。

### 3.2 环境管理（解决 CLOUD_ENV 硬编码）

```javascript
// utils/env.js
const ENV_MAP = {
  develop: 'cloud1-d3gp3dmve2eaa94f3',  // 开发环境
  trial: 'cloud1-d3gp3dmve2eaa94f3',    // 体验版（可换为独立环境）
  release: 'cloud1-d3gp3dmve2eaa94f3',  // 正式环境（可换为独立环境）
}

function getCloudEnv() {
  const accountInfo = wx.getAccountInfoSync()
  const envVersion = accountInfo.miniProgram.envVersion || 'develop'
  return ENV_MAP[envVersion] || ENV_MAP.develop
}

function isDev() {
  const accountInfo = wx.getAccountInfoSync()
  return accountInfo.miniProgram.envVersion === 'develop'
}

module.exports = { getCloudEnv, isDev }
```

**app.js 改动**：
```javascript
const { getCloudEnv } = require('./utils/env')
// wx.cloud.init({ env: CLOUD_ENV }) →
wx.cloud.init({ env: getCloudEnv(), traceUser: true })
```

### 3.3 marketStore（新增行情缓存 Store）

```javascript
// store/marketStore.js
const { observable, action } = require('mobx-miniprogram')
const indexService = require('../services/index-data')

const marketStore = observable({
  // 指数行情缓存 { ts_code: { name, close, change, pct_chg, updatedAt } }
  indexQuotes: {},
  lastRefreshTime: 0,
  refreshInterval: 5 * 60 * 1000, // 5分钟缓存

  refreshQuotes: action(async function (codes) {
    const now = Date.now()
    if (now - this.lastRefreshTime < this.refreshInterval) return

    try {
      const results = await Promise.allSettled(
        codes.map(code => indexService.getQuote(code))
      )
      const quotes = {}
      results.forEach((r, i) => {
        if (r.status === 'fulfilled' && r.value) {
          quotes[codes[i]] = { ...r.value, updatedAt: now }
        }
      })
      this.indexQuotes = { ...this.indexQuotes, ...quotes }
      this.lastRefreshTime = now
    } catch (e) {
      console.error('[marketStore] 刷新行情失败:', e)
    }
  }),

  getQuote(code) {
    return this.indexQuotes[code] || null
  },
})

module.exports = marketStore
```

### 3.4 analytics Service（数据上报基础）

```javascript
// services/analytics.js
const { call } = require('./cloud')

/**
 * 上报自定义事件
 * @param {string} event - 事件名
 * @param {object} params - 事件参数
 */
const report = (event, params = {}) => {
  // 优先用微信官方分析
  wx.reportAnalytics(event, params)

  // 补充自定义上报到云数据库（异步，不阻塞）
  call('analytics', {
    action: 'report',
    event,
    params,
    timestamp: Date.now(),
  }).catch(() => {
    // 上报失败静默处理，不影响业务
  })
}

/**
 * 页面访问追踪
 */
const trackPage = (pageName, params = {}) => {
  report('page_view', { page: pageName, ...params })
}

/**
 * 关键行为追踪
 */
const trackAction = (actionName, params = {}) => {
  report('user_action', { action: actionName, ...params })
}

module.exports = { report, trackPage, trackAction }
```

---

## 四、完整分包策略（面向审核和体积）

```
主包 (目标 < 1.5MB，当前 ~0.8MB)
├── pages/
│   ├── index/              # 首页仪表盘
│   ├── portfolio/          # 组合列表
│   ├── profile/            # 我的
│   └── privacy/            # 隐私协议（V3 新增）
├── components/
│   ├── empty-state/        # 空状态
│   ├── transaction-item/   # 流水项
│   └── loading/            # 加载态
├── store/
│   ├── userStore.js
│   ├── portfolioStore.js
│   └── marketStore.js
├── services/               # 全部 8 个 service（体积小，必须主包）
├── utils/                  # 全部工具函数 + format.wxs
├── assets/icons/           # TabBar 图标（6个 PNG）
├── app.js / app.json / app.wxss / sitemap.json
└── package.json

分包A: portfolioPackage (目标 < 1MB)
├── pages/
│   ├── detail/             # 组合详情
│   ├── create/             # 创建组合
│   ├── trade/              # 记一笔交易
│   ├── holding/            # 拍照持仓
│   ├── holdingList/        # 快照历史
│   └── analysis/           # 收益分析
└── components/
    ├── metric-card/        # 指标卡片（V3 新增）
    └── index-picker/       # 指数选择器（V3 新增）

分包B: dataPackage (目标 < 0.5MB)
├── pages/
│   ├── import/             # CSV 导入
│   ├── export/             # 数据导出
│   ├── backup/             # 云端备份
│   └── templates/          # 导入模板
└── components/
    └── import-report/      # 导入报告（V3 新增）

分包C: chartPackage (目标 < 0.5MB，按需加载)
└── components/
    └── nav-line/           # 净值走势图（Canvas 手绘）
```

**分包加载优化**：
```json
// app.json 新增
{
  "preloadRule": {
    "pages/index/index": {
      "network": "all",
      "packages": ["portfolio"]
    },
    "pages/portfolio/portfolio": {
      "network": "all",
      "packages": ["portfolio"]
    }
  }
}
```

---

## 五、数据流设计

### 5.1 首页数据流

```
用户打开小程序
       │
       ▼
  app.onLaunch()
  ├── wx.cloud.init()
  └── userStore.login()  ──→ 获取 openid
       │
       ▼
  index.onShow()
  └── portfolioStore.fetchAll()
      ├── portfolioService.getList()  ──→ 组合列表 + 汇总
      └── transactionService.getList({ limit: 5 })  ──→ 最近流水
       │
       ▼
  MobX 自动绑定更新 → setData → 页面渲染
       │
       ▼
  observers 格式化
  └── formatMoney / formatPercent / formatNav
```

### 5.2 交易操作数据流

```
用户点击"记一笔"
       │
       ▼
  trade.onLoad()
  └── portfolioService.getDetail(id)  ──→ 获取当前持仓信息
       │
       ▼
  用户填写表单
  ├── validators.js 校验
  └── throttle.js 防重复提交
       │
       ▼
  transactionService.add(data)  ──→ 云函数写入
       │
       ▼
  portfolioStore.refresh()  ──→ 刷新汇总数据
       │
       ▼
  wx.navigateBack()  ──→ 返回详情页
  detail.onShow()  ──→ 自动重新加载
```

### 5.3 CSV 导入数据流

```
用户选择 CSV 文件 (wx.chooseMessageFile)
       │
       ▼
  前端 PapaParse 解析 → 预览前 10 行
       │
       ▼
  格式识别
  ├── 自动匹配券商模板（天天基金/雪球/蚂蚁）
  └── 手动列映射
       │
       ▼
  前端校验（validators.js）
       │
       ▼
  importService.batchImport(data)  ──→ 云函数批量写入
  ├── 事务写入 transactions
  ├── 重新计算 holdings
  └── 写入 data_imports 记录
       │
       ▼
  返回导入报告 → import-report 组件展示
       │
       ▼
  portfolioStore.refresh()  ──→ 刷新首页汇总
```

---

## 六、页面清单与功能矩阵

| 页面 | 分包 | 核心功能 | Store 绑定 | 分享 |
|------|------|----------|------------|------|
| index | 主包 | 总资产/累计收益/最近流水 | portfolioStore | ✅ |
| portfolio | 主包 | 组合列表/创建入口 | portfolioStore | ✅ |
| profile | 主包 | 设置/关于/反馈 | userStore | ❌ |
| privacy | 主包 | 隐私协议 | 无 | ❌ |
| detail | portfolio | 组合详情/指标/流水/对比 | 无（页面私有） | ✅ |
| create | portfolio | 创建新组合 | 无 | ❌ |
| trade | portfolio | 记一笔交易 | 无 | ❌ |
| holding | portfolio | 拍照持仓快照 | 无 | ❌ |
| holdingList | portfolio | 快照历史 | 无 | ❌ |
| analysis | portfolio | 收益分析图表 | 无 | ✅ |
| import | data | CSV 文件导入 | 无 | ❌ |
| export | data | 数据导出 | 无 | ❌ |
| backup | data | 云端备份/恢复 | 无 | ❌ |
| templates | data | 导入模板管理 | 无 | ❌ |

---

## 七、组件设计

### 7.1 现有组件修复

| 组件 | 修复项 | 方案 |
|------|--------|------|
| transaction-item | 模板 `.toFixed()` 不稳定 | 引入 format.wxs，删除 observers 预格式化 |
| loading | 缺旋转动画 | wxss 补全 `@keyframes spin` |
| empty-state | emoji 做 icon | 替换为 SVG icon（V3 允许用 emoji 过渡，提审前替换） |

### 7.2 V3 新增组件

#### metric-card（指标卡片）

```
┌─────────────────┐
│ 累计收益率       │  ← label
│ +12.34%         │  ← value（颜色随正负变化）
│ ─────────       │  ← 分隔线
│ 年化 5.67%      │  ← subtitle（可选）
└─────────────────┘
```

**属性**：
- `label` String — 指标名称
- `value` String — 格式化后的值
- `type` String — 'up' | 'down' | 'neutral'（决定颜色）
- `subtitle` String — 副标题

#### index-picker（指数选择器）

```
┌─────────────────────────────┐
│ 选择对比指数（最多3个）       │
├─────────────────────────────┤
│ ✅ 沪深300                   │
│ ○  上证指数                   │
│ ✅ 创业板指                   │
│ ○  恒生指数                   │
│ ✅ 恒生科技                   │
├─────────────────────────────┤
│           [确定]              │
└─────────────────────────────┘
```

**事件**：`confirm` → 返回选中的指数数组

#### nav-line（净值走势图）

Canvas 手绘折线图，不引入 F2/ECharts（包体积考虑）。

```
1.20 ┤          ╭──╮
1.15 ┤     ╭──╯  │
1.10 ┤  ╭─╯      │
1.05 ┤╭╯         ╰──
1.00 ┼────────────────
     近1月  近3月  近1年  全部
```

**属性**：
- `data` Array — `[{ date, nav, marketValue }]`
- `timeRange` String — '1m' | '3m' | '1y' | 'all'

---

## 八、微信审核合规清单（100% 过审必须项）

### 8.1 隐私合规 🔴 必须

```json
// app.json 必须声明
{
  "permission": {
    "scope.userLocation": {
      "desc": "用于获取您的位置信息"
    }
  },
  "requiredPrivateInfos": []
}
```

**隐私协议页面**（新建 `pages/privacy/privacy`）：
- 必须在首次使用前弹出隐私协议
- 列明：收集的数据（openid、组合数据）、用途、存储方式、用户权利
- 支持"同意"和"拒绝"（拒绝后不能使用核心功能）

### 8.2 用户信息获取 ⚠️ 注意

- `wx.getUserProfile` 已废弃，不再调用
- `wx.getUserInfo` 只能获取匿名化数据
- 不依赖用户头像/昵称功能，组合数据用 openid 关联即可

### 8.3 内容合规

- 用户不生成公开内容 → 无需 `msgSecCheck`
- 导入的 CSV 是私人文档 → 无需 `imgSecCheck`
- 但如果后续加"组合分享"功能，需对分享描述做安全检查

### 8.4 分享配置（审核要求 + 增长杠杆）

```javascript
// 每个需要分享的页面
onShareAppMessage() {
  return {
    title: '我在用投资管家管理组合，累计收益+12.34%',
    path: '/pages/index/index',
    imageUrl: '/assets/images/share-cover.png',
  }
}

onShareTimeline() {
  return {
    title: '投资管家 — 你的投资组合追踪工具',
    query: '',
    imageUrl: '/assets/images/share-cover.png',
  }
}
```

### 8.5 审核常见被拒原因预防

| 原因 | 预防 |
|------|------|
| 虚拟支付（iOS） | 本小程序不涉及购买虚拟商品，仅做数据记录 |
| 诱导分享 | 不做"分享解锁功能"等强制分享 |
| 未注册域名 | 云函数调用不需要域名白名单（微信云开发天然免除） |
| 隐私政策缺失 | 首次使用弹窗 + 独立隐私页 |
| 个人信息收集未告知 | `requiredPrivateInfos` 声明 + 隐私协议 |
| 无实际功能 | MVP 确保有完整的核心闭环：创建组合→记交易→看收益 |

---

## 九、性能预算

| 指标 | 目标 | 当前 | 措施 |
|------|------|------|------|
| 主包大小 | < 1.5MB | ~0.8MB | ✅ 安全，预留 0.7MB |
| 首屏渲染 | < 1.5s | ~1.8s | Store 缓存 + 并行请求 + 骨架屏 |
| setData 频率 | < 5次/交互 | ~3次 | ✅ 达标 |
| 云函数调用量 | Store 缓存减少 50% | 每次 onShow 都调 | ✅ 已有缓存机制 |
| 页面层级 | < 10 层 | 当前最深 5 层 | ✅ 安全 |

**首屏优化额外措施**：
1. 首页加 `wx-if` 骨架屏，loaded=true 前显示占位
2. `app.onLaunch` 中预调用 `portfolioStore.refresh()`（不等待）
3. TabBar 页面使用 `lazyCodeLoading: "requiredComponents"`

---

## 十、上线里程碑

### Sprint 1：修复 + 合规（1天）✅ 已完成

- [x] transaction-item：WXS 替换模板 `.toFixed()`
- [x] loading 组件：补全旋转动画
- [x] validators.js：支持 `allowZero`
- [x] date.js：修复 parseChineseDate 跨年错误
- [x] 新增 utils/env.js：环境管理
- [x] constants.js 的 TRADE_TYPE_MAP 引用统一
- [x] **新建隐私协议页面** `pages/privacy/privacy`
- [x] **app.json 添加 permission / requiredPrivateInfos**
- [x] profile.js：加 `getCount` action 替代全量拉取
- [x] trade.js：加 throttle 防重复提交 + 市值清空修复

### Sprint 2：分享 + 图表（1天）✅ 已完成

- [x] 所有核心页面加 `onShareAppMessage` + `onShareTimeline`
- [x] 新增 share-cover.png 分享封面图（渐变占位）
- [x] 新增 portfolioPackage/components/nav-line/ 净值走势图（Canvas 2D 手绘）
- [x] detail 页面接入 nav-line 图表 + 时间范围切换
- [x] 新增 metric-card 组件
- [x] 新增 index-picker 组件（重构 detail 页内联代码）
- [x] detail 页面使用新组件重构指标区

### Sprint 3：体验打磨 + 提审（0.5天）✅ 已完成

- [x] 首页骨架屏（CSS 骨架动画替换 loading 组件）
- [x] 全局样式提取（颜色变量、卡片样式）
- [x] 主包体积检查（0.82MB < 2MB ✅）
- [x] 文件完整性验证（全部通过）
- [x] 补充 .gitignore

### Sprint 4：增长迭代（上线后持续）

- [ ] 订阅消息（估值提醒、周报推送）
- [ ] 组合分享海报（Canvas 生成图）
- [ ] 数据统计接入（analytics Service）
- [ ] 行情实时刷新（marketStore）
- [ ] ECharts 图表升级（替换手绘 Canvas）
- [ ] 多设备同步

---

## 十一、关键文件变更清单

### 新增文件

```
miniprogram/
├── utils/
│   ├── format.wxs              # WXS 模板格式化
│   └── env.js                  # 环境管理
├── store/
│   └── marketStore.js           # 行情缓存 Store
├── services/
│   └── analytics.js            # 数据上报 Service
├── pages/
│   └── privacy/                # 隐私协议页面
│       ├── privacy.js
│       ├── privacy.json
│       ├── privacy.wxml
│       └── privacy.wxss
├── portfolioPackage/
│   └── components/
│       ├── metric-card/         # 指标卡片
│       └── index-picker/        # 指数选择器
├── chartPackage/
│   └── components/
│       └── nav-line/            # 净值走势图
└── assets/
    └── images/
        └── share-cover.png      # 分享封面图
```

### 修改文件

```
miniprogram/
├── app.js                      # env 管理替换硬编码
├── app.json                    # 隐私声明 + preloadRule + 隐私页
├── app.wxss                    # 全局颜色变量 + 卡片样式
├── components/
│   ├── transaction-item/
│   │   ├── transaction-item.wxml  # WXS 替换 .toFixed()
│   │   └── transaction-item.js    # 删除 observers 预格式化
│   ├── loading/
│   │   └── loading.wxss           # 补全旋转动画
│   └── empty-state/
│       └── empty-state.wxml       # emoji → icon（可选）
├── utils/
│   ├── constants.js               # 删除 TRADE_TYPE_MAP（统一到 format.js）
│   ├── validators.js              # allowZero 参数
│   └── date.js                    # 修复 parseChineseDate
├── pages/
│   ├── index/index.js             # 加分享 + 骨架屏
│   ├── portfolio/portfolio.js     # 加分享
│   └── profile/profile.js         # getCount 替代全量拉取
└── portfolioPackage/pages/
    ├── detail/detail.js           # 接入 nav-line + 新组件 + 分享
    └── trade/trade.js             # throttle + 市值清空修复
```

---

## 十二、云函数设计（保持现有，补充 analytics）

### 现有 6 个云函数不变

| 云函数 | Actions | 说明 |
|--------|---------|------|
| user | login, updateSettings | 用户管理 |
| portfolio | getList, getDetail, create, update, delete | 组合 CRUD |
| transaction | getList, add, batchAdd, getCount | 流水管理 |
| holding | getList, add, delete | 持仓快照 |
| index | getList, getReturn, getQuote | 指数数据 |
| data | importCsv, exportData, createBackup, restoreBackup | 导入导出 |

### V3 新增

| 云函数 | Actions | 说明 |
|--------|---------|------|
| analytics | report | 事件上报（写入 analytics 集合） |

**transaction 云函数补充**：新增 `getCount` action
```javascript
// cloudfunctions/transaction/index.js 新增
case 'getCount':
  const countResult = await db.collection('transactions')
    .where({ _openid: '{openid}' })
    .count()
  return { success: true, count: countResult.total }
```

---

## 十三、安全设计

### 13.1 数据隔离

所有云函数内强制使用 `_openid` 过滤：
```javascript
const wxContext = cloud.getWXContext()
const OPENID = wxContext.OPENID
// 所有查询必须加 _openid 条件
db.collection('portfolios').where({ _openid: OPENID })
```

### 13.2 输入安全

- CSV 导入限制单文件 5MB
- 金额字段 `validators.js` 校验 NaN / 负数 / 超限
- 组合名称防 XSS：云函数中对字符串做 sanitize

### 13.3 数据导出安全

- `.backup` 格式使用 AES 加密（Phase 2 实现）
- 导出文件通过云存储临时链接分发，有效期 10 分钟

### 13.4 审核合规要点

- 不涉及交易下单 → 不需要基金销售牌照
- 不收集用户身份证/银行卡 → 金融合规风险低
- 用户数据完全自主 → 符合《个人信息保护法》

---

## 十四、技术债务清理路线

| 债务 | 计划清理时间 | 方式 |
|------|-------------|------|
| TypeScript 未落地 | Sprint 4 后 | 新文件用 TS，旧文件逐步迁移 |
| ECharts 替换手绘 Canvas | Sprint 4 | 引入 echarts-for-weixin |
| F2 图表库 | Sprint 5 | 资产配置饼图用 F2 |
| API 自动化测试 | Sprint 5 | miniprogram-simulate + Jest |
| CI/CD 上传 | Sprint 5 | miniprogram-ci + GitHub Actions |
| 订阅消息 | Sprint 4 | 估值提醒 + 周报 |
| 多语言 | 远期 | i18n 方案（如有海外需求） |

---

_此文档替代 ARCHITECTURE-V2.md，作为 V3 开发的唯一架构参考。_
