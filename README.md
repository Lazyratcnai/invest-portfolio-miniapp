# 投资管家 - 投资组合管理小程序

> 类"且慢"的投资组合管理工具，核心差异化：**支持数据导入导出**

## 快速开始

### 1. 环境准备

- [微信开发者工具](https://developers.weixin.qq.com/miniprogram/dev/devtools/download.html) 最新版
- Node.js >= 16
- 注册微信小程序 AppID

### 2. 安装依赖

```bash
cd invest-portfolio-miniapp
npm install
```

### 3. 开发者工具配置

1. 打开微信开发者工具，选择"导入项目"
2. 目录选择 `invest-portfolio-miniapp`
3. AppID 填入你的小程序 AppID
4. 勾选"使用云开发"

### 4. 初始化云开发

1. 在开发者工具中点击"云开发" → "开通"
2. 创建以下数据库集合（权限设为"仅创建者可读写"）：
   - `users`
   - `portfolios`
   - `holdings`
   - `transactions`
   - `data_imports`
   - `data_backups`
   - `market_cache`

3. 上传云函数：右键每个 `cloudfunctions/` 下的目录 → "上传并部署：云端安装依赖"

### 5. 构建 npm

在开发者工具中：工具 → 构建 npm

## 项目结构

```
invest-portfolio-miniapp/
├── cloudfunctions/          # 云函数
│   ├── user/                # 用户管理
│   ├── portfolio/           # 组合 CRUD
│   ├── transaction/         # 交易记录 + 批量导入
│   ├── holding/             # 持仓 + 行情刷新
│   └── data/                # 导出 + 备份恢复
├── miniprogram/             # 小程序前端
│   ├── pages/               # 主包页面（首页/组合/我的）
│   ├── portfolioPackage/    # 分包：组合详情
│   ├── dataPackage/         # 分包：数据导入导出
│   ├── chartPackage/        # 分包：图表库
│   ├── store/               # MobX 状态管理
│   ├── services/            # 服务层（API 封装）
│   └── utils/               # 工具函数
└── docs/
    └── ARCHITECTURE.md      # 架构设计文档
```

## 核心特性

### 📥 数据导入
- 支持 CSV 文件批量导入交易记录
- 自动识别天天基金、雪球、蚂蚁财富等券商格式
- 手动列映射，兼容任意 CSV 格式
- 导入前预览 + 校验，导入后生成报告

### 📤 数据导出
- CSV 格式（Excel 友好）
- JSON 格式（程序友好）
- 加密备份包（跨设备恢复）
- 按组合/时间范围筛选导出

### 📊 投资追踪
- 多组合管理
- 持仓明细与收益分析
- 资产配置可视化
- 再平衡提醒

## 技术栈

- 微信小程序 + TypeScript
- 微信云开发（云函数 + 云数据库 + 云存储）
- MobX 状态管理
- PapaParse CSV 解析
- F2 (AntV) 图表

## 开发计划

- [x] 架构设计
- [x] 项目脚手架
- [ ] 页面 UI 实现
- [ ] 云函数部署调试
- [ ] CSV 导入完整流程
- [ ] 数据导出 + 备份
- [ ] 行情接入
- [ ] 图表组件
- [ ] 测试 + 上线

## License

MIT
