# 投资组合管理小程序 - 架构设计文档

> 类"且慢"投资组合管理小程序，核心差异化：**支持数据导入导出**

---

## 一、产品定位

| 维度 | 说明 |
|------|------|
| **目标用户** | 有基金/股票投资经验，希望自主管理投资组合的个人投资者 |
| **核心价值** | 投资组合追踪 + 资产配置分析 + 数据自由（导入导出） |
| **与且慢差异** | 且慢是买方投顾（帮你买），我们是工具平台（帮你管），且数据完全归你 |

---

## 二、功能模块

### MVP（v1.0）核心功能

```
┌─────────────────────────────────────────────────┐
│                   小程序功能全景                   │
├──────────┬──────────┬──────────┬────────────────┤
│  首页仪表盘 │ 组合管理  │ 数据中心  │    我的         │
│ Dashboard │ Portfolio │   Data   │    Profile     │
├──────────┼──────────┼──────────┼────────────────┤
│ 总资产概览  │ 创建组合  │ 导入数据  │ 账户设置       │
│ 日/累计收益 │ 持仓明细  │ 导出数据  │ 同步管理       │
│ 资产配置图  │ 交易记录  │ 数据模板  │ 主题切换       │
│ 收益曲线   │ 收益分析  │ 历史备份  │ 关于/帮助      │
│ 组合排行   │ 再平衡   │ 格式转换  │ 反馈建议       │
└──────────┴──────────┴──────────┴────────────────┘
```

### 模块详细说明

#### 1. 首页仪表盘（Dashboard）
- **总资产卡片**：总市值、当日盈亏、累计收益率
- **资产配置饼图**：按基金/股票/债券/现金分类
- **收益趋势线**：近7天/30天/1年/全部
- **组合快照列表**：各组合涨跌一览

#### 2. 组合管理（Portfolio）
- **创建/编辑组合**：名称、策略标签、目标配比
- **持仓明细**：基金代码、份额、成本、市值、盈亏
- **交易记录**：买入/卖出/分红，支持手动录入
- **收益分析**：时间加权收益率、年化收益、最大回撤
- **再平衡提醒**：偏离目标配比时提醒

#### 3. 数据中心（Data）⭐ 核心差异化
- **CSV导入**：从券商/基金平台导出的交易记录批量导入
- **模板下载**：提供标准化CSV模板
- **智能解析**：自动识别常见券商格式（天天基金、蚂蚁财富、雪球等）
- **一键导出**：全量数据导出为CSV/JSON
- **选择性导出**：按组合/时间段筛选导出
- **云端备份**：加密后备份到微信云开发
- **数据恢复**：从备份恢复历史数据

#### 4. 我的（Profile）
- 账户设置、同步管理、主题切换、帮助反馈

---

## 三、技术架构

### 3.1 整体架构图

```
┌──────────────────────────────────────────────────────┐
│                    微信小程序端                        │
│  ┌─────────┐ ┌─────────┐ ┌─────────┐ ┌─────────┐   │
│  │ 首页Tab  │ │ 组合Tab  │ │ 数据Tab  │ │ 我的Tab  │   │
│  └────┬────┘ └────┬────┘ └────┬────┘ └────┬────┘   │
│       └───────────┴──────────┴──────────┘          │
│                    │                                 │
│           ┌───────┴───────┐                         │
│           │   状态管理层    │  (MobX-miniprogram)     │
│           │   Store Layer  │                         │
│           └───────┬───────┘                         │
│                   │                                  │
│           ┌───────┴───────┐                         │
│           │   服务层       │  API Service            │
│           │   Service Layer│                         │
│           └───────┬───────┘                         │
└───────────────────┼──────────────────────────────────┘
                    │
           ┌───────┴───────┐
           │  微信云开发     │
           │  Cloud Base    │
           ├───────┬───────┤
           │云函数  │ 云数据库 │ 云存储    │
           │(Node) │ (JSON)  │(CSV备份)  │
           └───────┴────────┴──────────┘
```

### 3.2 技术选型

| 层级 | 技术 | 理由 |
|------|------|------|
| **框架** | 微信原生 + TypeScript | 性能最优，TabBar 原生体验 |
| **状态管理** | mobx-miniprogram + mobx-miniprogram-bindings | 响应式，学习成本低 |
| **UI 组件库** | Vant Weapp | 社区活跃，组件丰富，可定制 |
| **图表** | F2 (AntV) | 专为移动端设计，包体积小 |
| **云开发** | 微信云开发 | 零运维，快速上线，天然鉴权 |
| **数据解析** | PapaParse (CSV) | 轻量、支持流式解析大文件 |
| **构建工具** | miniprogram-ci | CI/CD 自动化上传 |

### 3.3 分包策略

```
主包 (< 2MB)
├── pages/index/          # 首页仪表盘
├── pages/portfolio/      # 组合列表
├── pages/profile/        # 我的
├── components/           # 通用组件
├── store/                # 全局 Store
├── utils/                # 工具函数
└── app.ts

分包A: portfolio-detail (< 1.5MB)
├── pages/portfolio/detail/    # 组合详情
├── pages/portfolio/trade/     # 交易记录
├── pages/portfolio/create/    # 创建/编辑组合
└── pages/portfolio/analysis/  # 收益分析

分包B: data-center (< 1.5MB)
├── pages/data/import/         # 数据导入
├── pages/data/export/         # 数据导出
├── pages/data/templates/      # 模板管理
├── pages/data/backup/         # 备份恢复
└── pages/data/parser/         # 格式解析预览

分包C: chart-libs (< 1MB)
├── components/charts/         # 图表组件
│   ├── pie-chart/            # 饼图
│   ├── line-chart/           # 折线图
│   └── bar-chart/            # 柱状图
└── libs/f2/                  # F2 图表库
```

---

## 四、数据模型设计

### 4.1 云数据库集合

#### users（用户表）
```typescript
interface User {
  _id: string
  openid: string
  nickname: string
  avatar: string
  settings: {
    theme: 'light' | 'dark'
    currency: 'CNY' | 'USD' | 'HKD'
    defaultPortfolioId: string
  }
  createdAt: Date
  updatedAt: Date
}
```

#### portfolios（组合表）
```typescript
interface Portfolio {
  _id: string
  userId: string          // 关联用户
  name: string            // 组合名称
  description: string     // 策略描述
  tags: string[]          // 标签 ['稳健', '定投', '港股']
  targetAllocation: {     // 目标配比
    assetClass: string    // 资产类别
    ratio: number         // 目标比例 0-100
  }[]
  rebalanceThreshold: number // 再平衡偏离阈值(%)，默认5%
  currency: 'CNY' | 'USD' | 'HKD'
  isArchived: boolean
  createdAt: Date
  updatedAt: Date
}
```

#### holdings（持仓表）
```typescript
interface Holding {
  _id: string
  portfolioId: string     // 关联组合
  securityCode: string    // 证券代码 (000001.SZ / 00700.HK / 001234)
  securityName: string    // 证券名称
  securityType: 'fund' | 'stock' | 'bond' | 'cash' | 'other'
  exchange: 'SZ' | 'SH' | 'HK' | 'US'
  totalShares: number     // 总份额
  averageCost: number     // 平均成本
  currentPrice: number    // 当前价格(缓存)
  marketValue: number     // 市值(计算)
  profitLoss: number      // 盈亏(计算)
  profitLossRate: number  // 盈亏率(计算)
  updatedAt: Date
}
```

#### transactions（交易记录表）
```typescript
interface Transaction {
  _id: string
  portfolioId: string
  holdingId: string
  type: 'buy' | 'sell' | 'dividend' | 'split' | 'transfer_in' | 'transfer_out'
  securityCode: string
  securityName: string
  shares: number          // 份额/数量
  price: number           // 成交价格
  amount: number          // 成交金额
  fee: number             // 手续费
  date: Date              // 交易日期
  note: string            // 备注
  importBatchId: string   // 导入批次ID(批量导入时标记)
  source: 'manual' | 'csv_import' | 'api_sync'
  createdAt: Date
}
```

#### data_imports（导入记录表）
```typescript
interface DataImport {
  _id: string
  userId: string
  batchId: string         // 批次ID
  source: string          // 来源: '天天基金' | '蚂蚁财富' | '雪球' | '自定义'
  fileName: string
  fileSize: number
  totalRows: number
  successRows: number
  failRows: number
  errors: { row: number; message: string }[]
  status: 'pending' | 'processing' | 'completed' | 'failed'
  createdAt: Date
}
```

#### data_backups（备份表）
```typescript
interface DataBackup {
  _id: string
  userId: string
  type: 'auto' | 'manual'
  size: number            // 字节
  fileCloudId: string     // 云存储文件ID
  snapshot: {             // 快照摘要
    portfolioCount: number
    holdingCount: number
    transactionCount: number
  }
  createdAt: Date
}
```

### 4.2 ER 关系图

```
User ──1:N──> Portfolio ──1:N──> Holding
     │                │
     │                └──1:N──> Transaction
     │
     ├──1:N──> DataImport
     └──1:N──> DataBackup
```

---

## 五、数据导入导出设计 ⭐

### 5.1 导入流程

```
用户选择文件(CSV)
       │
       ▼
  ┌─────────────┐     ┌──────────────┐
  │ 文件大小检查  │────>│ >5MB? 提示分批 │
  └──────┬──────┘     └──────────────┘
         │
         ▼
  ┌─────────────┐
  │ 格式自动识别  │  匹配预设券商模板
  └──────┬──────┘
         │
    ┌────┴────┐
    │匹配成功？ │
    └─┬─────┬─┘
   是 │     │ 否
      ▼     ▼
 自动映射  手动列映射
      │     │
      └──┬──┘
         │
         ▼
  ┌─────────────┐
  │ 数据预览校验  │  显示前10行 + 错误高亮
  └──────┬──────┘
         │
         ▼
  ┌─────────────┐
  │ 确认导入     │  写入 transactions + 更新 holdings
  └──────┬──────┘
         │
         ▼
  ┌─────────────┐
  │ 导入报告     │  成功/失败/跳过 统计
  └─────────────┘
```

### 5.2 支持的导入格式

| 来源 | 格式 | 自动识别关键字段 |
|------|------|-----------------|
| 天天基金 | CSV | 基金代码、基金名称、交易类型、金额、份额、日期 |
| 蚂蚁财富 | CSV/Excel | 同上 |
| 雪球 | CSV | 股票/基金代码、买卖方向、成交价、成交量、日期 |
| 自定义 | CSV | 用户手动映射列名 |

### 5.3 CSV 模板规范

```csv
date,security_code,security_name,type,shares,price,amount,fee,note
2025-01-15,001234,平安中证沪港深高股息精选A,buy,1000,1.5000,1500.00,1.50,定投
2025-02-10,001234,平安中证沪港深高股息精选A,buy,500,1.4500,725.00,0.73,
2025-03-01,001234,平安中证沪港深高股息精选A,dividend,0,0,50.00,0,分红
```

### 5.4 导出设计

```
┌─────────────────────────────────────┐
│            导出选项面板               │
├─────────────────────────────────────┤
│ 导出范围：                           │
│  ○ 全部组合   ○ 选中组合   ○ 单个组合  │
│                                     │
│ 数据类型：                           │
│  ☑ 持仓明细  ☑ 交易记录  ☑ 组合配置   │
│                                     │
│ 时间范围：                           │
│  ○ 全部   ○ 近1年   ○ 自定义区间      │
│                                     │
│ 导出格式：                           │
│  ○ CSV (Excel友好)                   │
│  ○ JSON (程序友好)                   │
│  ○ 加密备份包 (.backup)              │
│                                     │
│        [导出到聊天]  [保存到手机]       │
└─────────────────────────────────────┘
```

### 5.5 导出格式对比

| 格式 | 用途 | 特点 |
|------|------|------|
| **CSV** | Excel 分析、对账 | 通用性强，Excel直接打开 |
| **JSON** | 程序对接、迁移 | 结构完整，支持嵌套 |
| **.backup** | 全量备份/恢复 | AES加密，含元信息，可跨设备恢复 |

---

## 六、目录结构

```
invest-portfolio-miniapp/
├── cloudfunctions/                # 云函数
│   ├── user/                      # 用户相关
│   │   ├── login/
│   │   └── updateSettings/
│   ├── portfolio/                 # 组合相关
│   │   ├── createPortfolio/
│   │   ├── updatePortfolio/
│   │   ├── deletePortfolio/
│   │   └── getPortfolios/
│   ├── holding/                   # 持仓相关
│   │   ├── getHoldings/
│   │   └── refreshPrices/         # 刷新行情
│   ├── transaction/               # 交易相关
│   │   ├── addTransaction/
│   │   ├── batchAddTransactions/
│   │   └── getTransactions/
│   ├── data/                      # 数据导入导出
│   │   ├── importCsv/
│   │   ├── exportData/
│   │   ├── createBackup/
│   │   └── restoreBackup/
│   └── market/                    # 行情数据
│       ├── getQuote/
│       └── getHistory/
│
├── miniprogram/                   # 小程序前端
│   ├── app.ts
│   ├── app.json
│   ├── app.wxss
│   ├── sitemap.json
│   │
│   ├── components/                # 通用组件
│   │   ├── asset-pie/             # 资产饼图
│   │   ├── profit-line/           # 收益曲线
│   │   ├── holding-card/          # 持仓卡片
│   │   ├── transaction-item/      # 交易记录项
│   │   ├── empty-state/           # 空状态
│   │   └── loading/               # 加载态
│   │
│   ├── pages/
│   │   ├── index/                 # 首页仪表盘
│   │   ├── portfolio/             # 组合列表
│   │   └── profile/               # 我的
│   │
│   ├── portfolioPackage/          # 分包A: 组合详情
│   │   ├── pages/
│   │   │   ├── detail/
│   │   │   ├── create/
│   │   │   ├── trade/
│   │   │   └── analysis/
│   │   └── components/
│   │
│   ├── dataPackage/               # 分包B: 数据中心
│   │   ├── pages/
│   │   │   ├── import/
│   │   │   ├── export/
│   │   │   ├── templates/
│   │   │   └── backup/
│   │   └── components/
│   │       ├── csv-preview/
│   │       ├── column-mapper/
│   │       └── import-report/
│   │
│   ├── chartPackage/              # 分包C: 图表库
│   │   ├── components/
│   │   │   ├── allocation-pie/
│   │   │   ├── trend-line/
│   │   │   └── profit-bar/
│   │   └── libs/
│   │       └── f2/
│   │
│   ├── store/                     # 状态管理
│   │   ├── index.ts
│   │   ├── user.store.ts
│   │   ├── portfolio.store.ts
│   │   └── market.store.ts
│   │
│   ├── services/                  # 服务层
│   │   ├── cloud.ts               # 云开发封装
│   │   ├── portfolio.service.ts
│   │   ├── holding.service.ts
│   │   ├── transaction.service.ts
│   │   ├── import.service.ts
│   │   ├── export.service.ts
│   │   └── market.service.ts
│   │
│   ├── utils/                     # 工具
│   │   ├── format.ts              # 格式化(金额、百分比)
│   │   ├── date.ts                # 日期处理
│   │   ├── csv-parser.ts          # CSV解析
│   │   ├── csv-generator.ts       # CSV生成
│   │   ├── crypto.ts              # 加密解密
│   │   ├── validators.ts          # 数据校验
│   │   └── constants.ts           # 常量定义
│   │
│   └── assets/                    # 静态资源
│       ├── icons/
│       └── images/
│
├── project.config.json
├── tsconfig.json
├── package.json
└── README.md
```

---

## 七、核心数据流

### 7.1 日常使用流

```
[打开小程序]
     │
     ▼
[云函数: getUserPortfolios] ──> Store 更新
     │
     ▼
[首页渲染] ◄── Store 响应式绑定
  ├─ 总资产 = Σ(holdings.marketValue)
  ├─ 盈亏 = Σ(holdings.profitLoss)
  └─ 配置图 = groupBy(holdings.securityType)

[行情刷新] (定时/下拉)
     │
     ▼
[云函数: refreshPrices] ──> 更新 holdings.currentPrice
     │                       重新计算市值/盈亏
     ▼
[UI 自动更新] (MobX 响应式)
```

### 7.2 CSV 导入数据流

```
[选择CSV文件] (wx.chooseMessageFile)
     │
     ▼
[前端: PapaParse 流式解析] ──> 预览前10行
     │
     ▼
[格式识别] ──> 匹配券商模板 或 手动映射
     │
     ▼
[前端校验] ──> 数据类型/必填项/重复检查
     │
     ▼
[确认导入]
     │
     ▼
[云函数: importCsv]
  ├─ 事务写入 transactions
  ├─ 重新计算 holdings (平均成本/份额)
  └─ 写入 data_imports 记录
     │
     ▼
[返回导入报告]
```

### 7.3 数据导出流

```
[选择导出选项] (范围/类型/格式)
     │
     ▼
[云函数: exportData]
  ├─ 查询数据
  ├─ 生成文件 (CSV/JSON/加密备份)
  └─ 上传至云存储，获取临时链接
     │
     ▼
[前端下载/分享]
  ├─ wx.saveFile 保存到手机
  └─ wx.shareFileMessage 发送到聊天
```

---

## 八、行情数据方案

| 方案 | 说明 | 成本 |
|------|------|------|
| **首选：腾讯行情API** | 小程序内可直调，无需域名配置 | 免费（有频次限制） |
| 备选：东方财富API | 通过云函数代理 | 免费 |
| 备选：Tushare Pro | 通过云函数调用 | 积分制 |

行情数据缓存策略：
- 云数据库 `market_cache` 集合存储最新行情
- 云函数定时触发器每5分钟更新一次
- 前端展示时标注"行情延迟X分钟"

---

## 九、安全与合规

| 维度 | 方案 |
|------|------|
| **数据隔离** | 云函数内强制 openid 过滤，用户只能访问自己的数据 |
| **导入安全** | CSV 解析限制单文件5MB，防注入 |
| **导出加密** | .backup 格式使用 AES-256-GCM 加密，密钥由用户密码派生 |
| **敏感信息** | 不存储支付密码、银行卡号等金融敏感信息 |
| **合规** | 小程序仅做数据记录分析，不涉及交易下单，无需基金销售牌照 |
| **隐私** | 《隐私政策》明确数据归属用户，支持一键导出+注销清空 |

---

## 十、上线计划

### Phase 1 - MVP（4周）
- [ ] 项目脚手架 + 云开发环境搭建
- [ ] 用户登录 + 首页仪表盘
- [ ] 组合 CRUD + 手动录入交易
- [ ] 持仓展示 + 基础收益计算
- [ ] CSV 导入（自定义模板）

### Phase 2 - 数据自由（2周）
- [ ] 券商格式自动识别（天天基金/雪球）
- [ ] 全量导出（CSV/JSON）
- [ ] 加密备份与恢复

### Phase 3 - 分析增强（2周）
- [ ] 收益曲线图表
- [ ] 资产配置分析
- [ ] 再平衡提醒
- [ ] 行情实时刷新

### Phase 4 - 增长（持续）
- [ ] 组合分享（生成海报/小程序卡片）
- [ ] 数据同步（多设备）
- [ ] AI 投资助手（大模型接入）

---

## 十一、关键依赖版本

```json
{
  "miniprogram-api-typings": "^3.12.0",
  "mobx-miniprogram": "^4.13.0",
  "mobx-miniprogram-bindings": "^2.1.0",
  "@vant/weapp": "^1.11.0",
  "@antv/f2": "^5.0.0",
  "papaparse": "^5.4.0"
}
```
