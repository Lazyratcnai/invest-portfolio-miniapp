# 投资管家 v2 架构重构方案

> 基于 v1 脚手架现状，补全缺失架构层，保持业务逻辑不变

---

## 一、现状诊断

| 层级 | 设计状态 | 实际状态 | 影响 |
|------|----------|----------|------|
| 工具层 utils/ | ✅ 设计 | ❌ 空目录 | formatDate 在 5+ 页面重复实现 |
| 服务层 services/ | ✅ 设计 | ❌ 空目录 | 云函数调用散落在 12+ 页面 |
| 状态管理 store/ | ✅ 设计 | ❌ 空目录 | 跨页面数据无法共享，每次重请求 |
| 组件库 components/ | ✅ 设计 | ❌ 不存在 | 空状态/流水项/加载态重复代码 |
| 图表分包 chartPackage/ | ✅ 设计 | ❌ 空目录 | 净值曲线/资产饼图缺失 |
| TypeScript | ✅ 配置 | ❌ 全 JS | tsconfig 形同虚设 |

**核心问题**：业务跑通了，但代码没有分层——每个页面都是"自我服务"的独立孤岛。

---

## 二、架构总览

```
┌──────────────────────────────────────────────┐
│                 页面层 Pages                   │
│  index / portfolio / profile / detail / ...   │
├──────────────────────────────────────────────┤
│               组件层 Components                │
│  empty-state / loading / transaction-item /   │
│  nav-card / metric-card / index-picker        │
├──────────────────────────────────────────────┤
│              状态管理层 Store                   │
│  userStore / portfolioStore (MobX)            │
├──────────────────────────────────────────────┤
│              服务层 Services                   │
│  cloud / portfolio / transaction / holding /   │
│  import / export / index-data                  │
├──────────────────────────────────────────────┤
│              工具层 Utils                      │
│  format / date / constants / validators        │
└──────────────────────────────────────────────┘
           ↕ wx.cloud.callFunction
┌──────────────────────────────────────────────┐
│             云函数层 CloudFunctions             │
│  user / portfolio / transaction / holding /    │
│  data / index  (保持不变)                       │
└──────────────────────────────────────────────┘
```

---

## 三、各层详细设计

### 3.1 工具层 `utils/`

| 文件 | 职责 | 关键函数 |
|------|------|----------|
| `format.js` | 数值/金额/百分比格式化 | `formatMoney`, `formatPercent`, `formatNav` |
| `date.js` | 日期处理 | `formatDate`, `formatDate8`, `parseChineseDate`, `getGreeting` |
| `constants.js` | 全局常量 | `TRADE_TYPES`, `INDEX_LIST`, `CURRENCY` |
| `validators.js` | 输入校验 | `validateAmount`, `validateDate` |

**原则**：从现有页面中抽提重复代码，不做过度抽象。

### 3.2 服务层 `services/`

统一封装所有云函数调用，页面不再直接使用 `wx.cloud.callFunction`。

```javascript
// services/cloud.js — 底层调用封装
const call = (name, data) => wx.cloud.callFunction({ name, data })

// services/portfolio.js — 组合服务
const portfolioService = {
  getList: () => call('portfolio', { action: 'getList' }),
  getDetail: (id) => call('portfolio', { action: 'getDetail', portfolioId: id }),
  create: (name, description) => call('portfolio', { action: 'create', name, description }),
  // ...
}
```

**收益**：
- 改一处接口，不用搜遍所有页面
- 统一错误处理和 loading 状态
- 便于后续 mock 和单元测试

### 3.3 状态管理层 `store/`

使用已安装的 MobX-miniprogram，聚焦两个核心 Store：

| Store | 管理的数据 | 更新时机 |
|-------|-----------|----------|
| `userStore` | openid, userInfo, settings | 登录后 |
| `portfolioStore` | portfolios[], totalAssets, recentTx | onShow / 操作后 |

**关键设计**：
- Store 只存"首页需要的共享数据"，不存页面私有状态
- 页面 onShow 时通过 `store.fetchList()` 刷新，MobX 自动触发 UI 更新
- 详情页数据仍在页面 data 内管理（避免 Store 过度膨胀）

### 3.4 组件层 `components/`

| 组件 | 使用场景 | 替代的重复代码 |
|------|----------|---------------|
| `empty-state` | 无数据时展示 | 首页/组合/快照/流水的空状态 |
| `transaction-item` | 流水列表项 | 首页和详情页的流水项 |
| `metric-card` | 指标展示 | 详情页7项指标 |
| `loading` | 加载中状态 | 各页面的 wx.showLoading |

### 3.5 图表分包 `chartPackage/`

暂不引入 F2（体积大），用 Canvas API 手绘简易折线图：
- `nav-line` — 净值走势折线（核心图表）
- 先 MVP 手绘，后续可替换为 ECharts/F2

---

## 四、分包策略调整

```
主包 (< 1.5MB)
├── pages/index/          # 首页
├── pages/portfolio/      # 组合列表
├── pages/profile/        # 我的
├── components/           # 通用组件 (empty-state, loading, transaction-item)
├── store/                # Store (user + portfolio)
├── services/             # 服务层
├── utils/                # 工具层
└── assets/               # 图标

分包A: portfolioPackage (< 1MB)
├── pages/detail/         # 组合详情
├── pages/create/         # 创建组合
├── pages/trade/          # 记一笔
├── pages/holding/        # 拍照持仓
├── pages/holdingList/    # 快照历史
├── pages/analysis/       # 收益分析
└── components/           # 分包组件 (metric-card, index-picker)

分包B: dataPackage (< 0.5MB)
├── pages/import/         # 数据导入
├── pages/export/         # 数据导出
├── pages/backup/         # 云端备份
└── pages/templates/      # 导入模板

分包C: chartPackage (< 0.5MB, 按需加载)
└── components/
    └── nav-line/         # 净值走势图
```

---

## 五、数据流重构

### Before（当前）
```
Page.onShow → wx.cloud.callFunction → setData
              ↑ 每个页面独立调用，无缓存，无共享
```

### After（重构后）
```
Page.onShow → store.refresh() → MobX 自动更新绑定页面
              ↑ 首页/组合页共享 portfolioStore，减少重复请求
              
Page 操作 → service.xxx() → store.refresh()
            ↑ 统一入口，自动刷新
```

---

## 六、重构优先级

### P0 — 立即落地（消除代码坏味道）
1. ✅ `utils/format.js` — 抽提 formatDate/formatMoney
2. ✅ `utils/date.js` — 抽提日期工具
3. ✅ `utils/constants.js` — 统一常量
4. ✅ `services/cloud.js` — 云函数调用封装
5. ✅ `services/portfolio.js` — 组合服务
6. ✅ `services/transaction.js` — 流水服务
7. ✅ `services/holding.js` — 持仓服务
8. ✅ `services/import.js` + `services/export.js` — 导入导出

### P1 — 本周完成（状态管理 + 组件化）
9. ✅ `store/userStore.js` — 用户状态
10. ✅ `store/portfolioStore.js` — 组合列表缓存
11. ✅ `components/empty-state/` — 空状态组件
12. ✅ `components/transaction-item/` — 流水项组件
13. ✅ `components/loading/` — 加载态组件

### P2 — 后续迭代
14. `chartPackage/components/nav-line/` — 净值走势图
15. `components/metric-card/` — 指标卡片
16. `components/index-picker/` — 指数选择器
17. 页面层重构接入 Store

---

## 七、关键文件清单

### 新增文件
```
miniprogram/
├── utils/
│   ├── format.js
│   ├── date.js
│   ├── constants.js
│   └── validators.js
├── services/
│   ├── cloud.js
│   ├── portfolio.js
│   ├── transaction.js
│   ├── holding.js
│   ├── import.js
│   ├── export.js
│   └── index-data.js
├── store/
│   ├── userStore.js
│   └── portfolioStore.js
├── components/
│   ├── empty-state/
│   │   ├── empty-state.js
│   │   ├── empty-state.json
│   │   ├── empty-state.wxml
│   │   └── empty-state.wxss
│   ├── transaction-item/
│   │   ├── transaction-item.js
│   │   ├── transaction-item.json
│   │   ├── transaction-item.wxml
│   │   └── transaction-item.wxss
│   └── loading/
│       ├── loading.js
│       ├── loading.json
│       ├── loading.wxml
│       └── loading.wxss
```

### 修改文件
- `app.js` — 接入 Store 初始化
- `app.json` — 注册组件、补全页面路由
- 各页面 `.js` — 从直接调云函数改为调 service + store

---

## 八、性能预算

| 指标 | 目标 | 当前 |
|------|------|------|
| 主包大小 | < 1.5MB | ~0.8MB (含 npm) |
| 首屏加载 | < 1.5s | ~2s (每次 onShow 都请求) |
| setData 次数/页面 | < 5次/交互 | 不定 |
| 云函数调用量 | Store 缓存减少 50% | 每次进入页面都调 |

---

## 九、上线节奏

| 阶段 | 时间 | 交付 | 标志 |
|------|------|------|------|
| **架构补全** | 1天 | utils + services + store + components | 消除代码坏味道 |
| **页面重构** | 1天 | 所有页面接入新架构 | 功能不变，代码分层 |
| **图表MVP** | 1天 | nav-line 净值走势图 | 核心可视化 |
| **提审上线** | 0.5天 | 体验优化 + 审核 | 第一个正式版 |
