# 投资管家 v2 架构审查报告

> 审查范围：新架构层代码质量 + 新架构与现有页面的对接差距 + 现有页面已知 Bug

---

## 一、总体评价

架构方向正确——分层解耦、服务抽象、状态共享是解决当前"页面孤岛"问题的正确路径。但**新架构层目前是"悬浮"状态**：代码写好了，但没有与任何页面建立真正的连接。Store 没有绑定，Service 没有替换，组件没有被引用。这不是可选项，是必须完成的第二步。

**评分：架构设计 8/10 | 落地完整度 3/10**

---

## 二、新代码质量问题（按严重度排序）

### 🔴 P0 — 必须修复

#### 1. Store 绑定机制缺失

**问题**：`userStore` 和 `portfolioStore` 用 MobX `observable()` 创建了，但没有任何页面使用 `mobx-miniprogram-bindings` 进行绑定。MobX 的响应式更新不会魔法般地触发 `setData`。

**现状**：
- `app.js` 挂了 `stores: { user, portfolio }` 到全局
- 没有一个页面调用 `createStoreBindings()` 或使用 `storeBindingsBehavior`
- `portfolioStore.refresh()` 执行后 `this.portfolios` 确实更新了，但页面的 `data.portfolios` 不会变

**修复**：每个需要 Store 数据的页面必须在 `onLoad` 中建立绑定：
```javascript
const { createStoreBindings } = require('mobx-miniprogram-bindings')
const portfolioStore = require('../../store/portfolioStore')

Page({
  onLoad() {
    this.storeBindings = createStoreBindings(this, {
      store: portfolioStore,
      fields: ['portfolios', 'totalAssets', 'loaded'],
      actions: ['refresh'],
    })
  },
  onUnload() {
    this.storeBindings.destroyStoreBindings()
  },
})
```

#### 2. transaction-item 组件模板内 .toFixed() 调用

**问题**：新组件 `transaction-item.wxml` 仍然在模板中直接调用 `.toFixed(4)` / `.toFixed(2)`：
```xml
<!-- 第 9 行 -->
<text class="txn-nav" wx:if="{{ item.nav }}">净值 {{ item.nav.toFixed(4) }}</text>
<!-- 第 12 行 -->
<view class="txn-date">... ¥{{ item.marketValue ? item.marketValue.toFixed(2) : '0.00' }}</view>
<!-- 第 17 行 -->
{{ item.amount ? item.amount.toFixed(2) : '0.00' }}
<!-- 第 21 行 -->
{{ item.sharesChange.toFixed(4) }}
```

这是小程序的经典坑——`toFixed()` 在 WXML 模板中部分基础库版本下不工作，且每次渲染都跨桥调用 JS 方法。

**修复**：使用 WXS 或在组件 JS 的 `observers` 中预格式化：
```javascript
Component({
  properties: { item: { type: Object, value: {} } },
  observers: {
    'item.*'(item) {
      if (!item || !item._id) return
      this.setData({
        displayNav: item.nav ? item.nav.toFixed(4) : '',
        displayAmount: item.amount ? item.amount.toFixed(2) : '0.00',
        displayMarketValue: item.marketValue ? item.marketValue.toFixed(2) : '0.00',
        displaySharesChange: item.sharesChange ? item.sharesChange.toFixed(4) : '',
        typeLabel: { deposit: '转入', withdrawal: '转出', valuation: '估值' }[item.type] || '',
        typeIcon: { deposit: '↑', withdrawal: '↓', valuation: '●' }[item.type] || '●',
      })
    },
  },
})
```

#### 3. loading 组件缺少 CSS 动画

**问题**：`loading.wxml` 引用了 `.loading-spinner` 类，但 `loading.wxss` 中没有定义旋转动画：
```css
/* 当前 wxss */
.loading-wrap { display: flex; ... }
.loading-spinner { width: 40rpx; height: 40rpx; ... }
/* 缺少 @keyframes rotate 和 animation 属性 */
```

没有动画的 spinner 就是个静态圆圈。

**修复**：
```css
.loading-spinner {
  width: 40rpx; height: 40rpx;
  border: 4rpx solid #E0E0E0;
  border-top-color: #00C9A7;
  border-radius: 50%;
  animation: spin 0.8s linear infinite;
}
@keyframes spin { to { transform: rotate(360deg); } }
```

---

### 🟡 P1 — 应当修复

#### 4. portfolioStore 的 getter 在 observable 中不可靠

**问题**：`portfolioStore.js` 使用 ES6 getter：
```javascript
const portfolioStore = observable({
  portfolios: [],
  get count() { return this.portfolios.length },
  get cumulativeReturn() { ... },
})
```

`mobx-miniprogram` 的 `observable()` 对 getter 的支持取决于版本和配置。在 v4.13.0 中，getter 能工作但 `this` 指向可能不是 observable proxy 本身，导致响应式追踪断裂。

**修复**：改用 MobX 的 `computed`：
```javascript
const { observable, action, computed } = require('mobx-miniprogram')

const portfolioStore = observable({
  portfolios: [],
  // ...
})

Object.defineProperty(portfolioStore, 'count', {
  get: computed(() => portfolioStore.portfolios.length),
})
```

或者更简单地，在 `refresh()` 里直接计算赋值：
```javascript
this.count = portfolios.length
this.cumulativeReturn = this.totalInvest === 0 ? 0 : ((this.totalAssets - this.totalInvest) / this.totalInvest * 100)
```

#### 5. cloud.js 的 extractData 假设了返回结构

**问题**：
```javascript
const extractData = (result) => result?.data ?? null
```

假设所有云函数返回 `{ data: ... }` 结构。但实际云函数返回可能是：
- `{ success: true, data: [...] }` — 当前代码走 `extractData` 后返回 `[...]` ✅
- `{ errMsg: 'xxx', errCode: -1 }` — 已经被 `call()` 的 errCode 检查拦截 ✅
- `{ list: [...], total: 10 }` — 非 `data` 字段名，`extractData` 返回 `null` ❌

**风险**：如果任何云函数返回的字段不叫 `data`，Service 层会静默返回 null。

**修复**：在 `call()` 中统一返回 `result`，让各 Service 方法自行提取：
```javascript
const call = (name, data = {}) => {
  return new Promise((resolve, reject) => {
    wx.cloud.callFunction({
      name, data,
      success: (res) => {
        const result = res.result || {}
        if (result.errCode && result.errCode !== 0) {
          reject(new Error(result.errMsg || '操作失败'))
        } else {
          resolve(result) // 返回完整 result，由调用方决定取哪个字段
        }
      },
      fail: (err) => reject(new Error(err.errMsg || '网络错误')),
    })
  })
}
```

#### 6. parseChineseDate 跨年日期错误

**问题**：
```javascript
function parseChineseDate(str) {
  const year = new Date().getFullYear() // 永远用当前年份
  const m = str.match(/(\d+)月(\d+)日/)
  ...
}
```

如果现在是 2026年1月，解析"12月25日"会变成 `2026-12-25`（未来日期），实际应该是 `2025-12-25`。

**修复**：解析后判断是否为未来日期，如果是则减一年：
```javascript
function parseChineseDate(str) {
  const m = str.match(/(\d+)月(\d+)日/)
  if (!m) return str
  const now = new Date()
  let year = now.getFullYear()
  const month = parseInt(m[1])
  const day = parseInt(m[2])
  // 如果月份大于当前月份，说明是去年
  const parsed = new Date(year, month - 1, day)
  if (parsed > now) {
    parsed.setFullYear(year - 1)
  }
  return formatDate(parsed)
}
```

#### 7. validators 不支持估值类型 amount=0

**问题**：
```javascript
function validateAmount(value) {
  ...
  if (num <= 0) return { valid: false, message: '金额必须大于0' }
}
```

估值类型的 amount 就是 0，但验证器会拒绝。虽然 trade.js 里估值类型跳过了金额校验，但 validators 作为通用工具不应该有这个盲区。

**修复**：添加 `allowZero` 参数：
```javascript
function validateAmount(value, options = {}) {
  const { allowZero = false } = options
  if (!value && value !== 0) return { valid: false, message: '请输入金额' }
  const num = Number(value)
  if (isNaN(num)) return { valid: false, message: '请输入有效数字' }
  if (!allowZero && num <= 0) return { valid: false, message: '金额必须大于0' }
  if (allowZero && num < 0) return { valid: false, message: '金额不能为负' }
  return { valid: true, message: '' }
}
```

---

### 🔵 P2 — 建议优化

#### 8. CLOUD_ENV 硬编码

`constants.js` 里 `CLOUD_ENV = 'cloud1-d3gp3dmve2eaa94f3'` 写死了。多环境（开发/预发/生产）切换时需要改代码。

**建议**：改为从 `envVersion` 动态读取，或至少支持配置文件覆盖。

#### 9. constants.js 中 TRADE_TYPE_MAP 与 format.js 功能重叠

`constants.js` 定义了 `TRADE_TYPE_MAP`，`format.js` 定义了 `formatTradeType()` / `formatTradeIcon()`，两处维护同一映射关系。

**建议**：format.js 引用 constants 的 TRADE_TYPE_MAP，不要重复定义。

#### 10. empty-state 组件用 emoji 做 icon

emoji 在不同系统渲染不一致，且微信审核对 emoji 使用有时会挑刺。

**建议**：后续替换为 SVG icon 或 iconfont。

---

## 三、现有页面 Bug 清单（新架构必须一并修复）

| # | 严重度 | 文件 | 问题 | 修复方式 |
|---|--------|------|------|----------|
| 1 | **🔴 高** | profile.js L17 | `transaction/getList(limit:500)` 全量拉数据只取 `.length` | 云函数加 `getCount` action，或 Service 层加 `getCount()` |
| 2 | **🔴 高** | portfolio.js L9-15 | `onLoad` + `onShow` 双重加载 | 删掉 onLoad 中的 loadPortfolios，只在 onShow 调用 |
| 3 | **🔴 高** | trade.js L81 | 空字符串判断导致用户无法清空市值输入 | 改用标志位 `userEditedMarketValue` 追踪用户手动输入 |
| 4 | **🟡 中** | index.js L34+59 | 两个云函数串行调用 | 改用 `Promise.all`，Service 层天然支持 |
| 5 | **🟡 中** | detail.js L82-86 | 年化收益依赖流水排序顺序 | 云函数返回时显式 `sort({ date: 1 })`，或前端排序 |
| 6 | **🟡 中** | detail.js L91 | `nav: t.nav \|\| portfolio.currentNav` 用当前净值替代历史缺失值 | 改为 `nav: t.nav || null`，图表层处理 null |
| 7 | **🟡 中** | trade.js / create.js | `submit()` 无防重复提交 | 加 `submitting` 标志位，请求中禁用按钮 |
| 8 | **🟡 中** | index.js L74 | 用最新更新的组合的累计收益代表首页"累计收益"，语义错误 | 应汇总所有组合的总收益/总投入来计算 |
| 9 | **🔵 低** | detail.js L1, trade.js L2 | `const app = getApp()` 声明但未使用 | 删除 |
| 10 | **🔵 低** | detail.wxml L103/120 | 内联 `style="margin-top: 48rpx"` 硬编码 | 抽到 wxss class |

---

## 四、架构对接 Gap 分析

### 4.1 页面 → Service 替换矩阵

| 页面 | 当前 wx.cloud.callFunction 调用 | 应替换为 | 优先级 |
|------|------|------|------|
| index.js | portfolio/getList, transaction/getList | portfolioService.getList() + transactionService.getList() | P0 |
| portfolio.js | portfolio/getList | portfolioService.getList() | P0 |
| profile.js | portfolio/getList, transaction/getList, holding/getList | portfolioService.getList() + transactionService.getList() + holdingService.getList() | P0 |
| detail.js | index/getIndexList, portfolio/getDetail, transaction/getList, index/getIndexReturn, portfolio/update | indexService.getList() + portfolioService.getDetail() + transactionService.getList() + indexService.getReturn() + portfolioService.update() | P0 |
| trade.js | portfolio/getDetail, transaction/add | portfolioService.getDetail() + transactionService.add() | P0 |
| create.js | portfolio/create | portfolioService.create() | P0 |

**共 14 处** `wx.cloud.callFunction` 需要替换。

### 4.2 页面 → Store 绑定矩阵

| 页面 | 需绑定的 Store 字段 | 触发 Action |
|------|------|------|
| index.js | portfolios, totalAssets, totalReturn, recentTransactions, loaded | refresh(), refreshRecentTx(), fetchAll() |
| portfolio.js | portfolios, loaded | refresh() |
| profile.js | count (from portfolioStore) | refresh() |

### 4.3 组件替换矩阵

| 页面 | 替换目标 | 新组件 |
|------|------|------|
| index.wxml L67-84 | 流水列表手动渲染 | `<transaction-item>` |
| index.wxml L85-94 | 空状态 tips-card | `<empty-state>` |
| portfolio.wxml L44-55 | 空状态手动渲染 | `<empty-state>` |
| detail.wxml L125-129 | 空状态卡片 | `<empty-state>` |
| detail.wxml L132-155 | 流水列表手动渲染 | `<transaction-item>` |

### 4.4 工具函数替换矩阵

| 页面 | 重复的函数 | 应替换为 |
|------|------|------|
| index.js L81-89 | formatDate() | utils/date.formatDate |
| portfolio.js L48-56 | formatDate() | utils/date.formatDateFriendly |
| detail.js L243-258 | formatDate() + formatDate8() | utils/date.formatDate + formatDate8 |
| trade.js L46-51 | formatDate() | utils/date.formatDate |
| index.js L63-67 | typeLabel 映射 | utils/format.formatTradeType |
| portfolio.js L25-38 | 格式化收益率/净值/金额 | utils/format.* |

---

## 五、缺失的基础设施

### 5.1 公共样式表

颜色和卡片样式散落在各页面 wxss 中：

| 色值 | 使用位置 |
|------|------|
| `#FF6B6B` (红/涨) | index.wxss, detail.wxss, transaction-item.wxss |
| `#5EEA9E` (绿/跌) | index.wxss, detail.wxss, transaction-item.wxss |
| `#00A3FF` (蓝/中性) | index.wxss, detail.wxss, empty-state.wxss |
| `#1A1A2E` (标题色) | 所有页面 |
| `#A8ABB3` (灰色文字) | 所有页面 |
| `#F7F8FA` (背景色) | 所有页面 |

**建议**：创建 `miniprogram/app.wxss` 中定义 CSS 变量（如果基础库 >= 2.11.0）或统一的 class 命名：
```css
/* 颜色系统 */
.color-up { color: #FF6B6B; }
.color-down { color: #5EEA9E; }
.color-neutral { color: #00A3FF; }
.bg-up { background: rgba(255,107,107,0.12); }
.bg-down { background: rgba(94,234,158,0.12); }
.bg-neutral { background: rgba(0,163,255,0.12); }
```

### 5.2 提交防抖工具

trade.js 和 create.js 都需要提交防抖，但 utils/ 中没有提供。

**建议**：在 `utils/` 中加一个 `throttle.js`：
```javascript
function throttle(fn, delay = 1000) {
  let timer = null
  return function (...args) {
    if (timer) return
    timer = setTimeout(() => { timer = null }, delay)
    fn.apply(this, args)
  }
}
```

### 5.3 错误上报

当前所有错误只是 `console.error`，生产环境没有用户侧反馈。

**建议**：在 `cloud.js` 的 `call()` 中统一上报：
```javascript
fail: (err) => {
  // TODO: 接入微信云开发的日志或自定义上报
  wx.reportAnalytics('cloud_error', { function_name: name, error: err.errMsg })
  reject(new Error(err.errMsg || '网络错误'))
}
```

---

## 六、重构优先级路线图

### 阶段 1：修复新代码自身问题（0.5天）

- [ ] Store 绑定：页面接入 createStoreBindings
- [ ] transaction-item：WXS/observer 替换模板 .toFixed()
- [ ] loading 组件：补全旋转动画
- [ ] portfolioStore：getter 改为直接赋值
- [ ] cloud.js：extractData 策略调整

### 阶段 2：页面接入新架构（1天）

- [ ] 6 个页面的 wx.cloud.callFunction 全部替换为 Service
- [ ] index + portfolio 页面绑定 portfolioStore
- [ ] 3 个页面的空状态替换为 empty-state 组件
- [ ] 2 个页面的流水列表替换为 transaction-item 组件
- [ ] 4 个页面的 formatDate 替换为 utils/date

### 阶段 3：修 Bug + 体验优化（0.5天）

- [ ] profile.js 数据量优化
- [ ] portfolio.js 双重加载
- [ ] trade.js 市值清空 + 提交防抖
- [ ] index.js 并行请求 + 累计收益计算
- [ ] detail.js 年化收益排序 + nav fallback
- [ ] 公共样式提取

### 阶段 4：提审准备（0.5天）

- [ ] 主包体积检查
- [ ] 隐私协议合规
- [ ] 分享配置（onShareAppMessage）
- [ ] 真机测试（iOS + Android）

---

## 七、结论

架构方向完全正确，但当前处于**"造好了零件，车还没组装"**的状态。最大的风险不是架构设计，而是：

1. **Store 绑定缺失**导致新写的状态管理形同虚设
2. **14 处 wx.cloud.callFunction** 如果不替换，Service 层就是死代码
3. **现有 Bug** 如果不修，重构后它们还在

建议按阶段 1→2→3→4 严格执行，每个阶段有明确的验收标准，不要跳阶段。
