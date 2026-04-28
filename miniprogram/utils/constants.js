/**
 * 全局常量定义
 */

// 交易类型
const TRADE_TYPES = {
  DEPOSIT: 'deposit',
  WITHDRAWAL: 'withdrawal',
  VALUATION: 'valuation',
}

// 交易类型映射（统一在 format.js / format.wxs 中维护，此处不再重复定义）

// 预置指数列表
const INDEX_LIST = [
  { ts_code: '000300.SH', name: '沪深300', market: '沪深', category: '大盘' },
  { ts_code: '000001.SH', name: '上证指数', market: '上海', category: '大盘' },
  { ts_code: '399001.SZ', name: '深证成指', market: '深圳', category: '大盘' },
  { ts_code: '399006.SZ', name: '创业板指', market: '深圳', category: '成长' },
  { ts_code: 'HSI.HI', name: '恒生指数', market: '香港', category: '港股' },
  { ts_code: 'HSTECH.HI', name: '恒生科技', market: '香港', category: '港股' },
]

// 最多选择的对比指数数量
const MAX_COMPARE_INDICES = 3

// 云环境 ID
const CLOUD_ENV = 'cloud1-d3gp3dmve2eaa94f3'

// 版本号
const APP_VERSION = '2.0.0'

// 数据库集合名
const COLLECTIONS = {
  USERS: 'users',
  PORTFOLIOS: 'portfolios',
  TRANSACTIONS: 'transactions',
  HOLDINGS_SNAPSHOTS: 'holdings_snapshots',
  STOCK_FAVORITES: 'stock_favorites',
  DATA_BACKUPS: 'data_backups',
}

// 导出格式
const EXPORT_FORMATS = {
  CSV: 'csv',
  JSON: 'json',
}

// 导入模式
const IMPORT_MODES = {
  MERGE: 'merge',
  OVERWRITE: 'overwrite',
}

// 时间范围
const TIME_RANGES = [
  { key: '1m', label: '近1月' },
  { key: '3m', label: '近3月' },
  { key: '1y', label: '近1年' },
  { key: 'all', label: '全部' },
]

module.exports = {
  TRADE_TYPES,
  INDEX_LIST,
  MAX_COMPARE_INDICES,
  CLOUD_ENV,
  APP_VERSION,
  COLLECTIONS,
  EXPORT_FORMATS,
  IMPORT_MODES,
  TIME_RANGES,
}
