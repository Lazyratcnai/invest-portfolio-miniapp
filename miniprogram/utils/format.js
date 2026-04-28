/**
 * 格式化工具函数
 * 从各页面中抽提的重复格式化逻辑
 */

/**
 * 格式化金额
 * @param {number} value - 金额数值
 * @param {number} decimals - 小数位数，默认2
 * @returns {string} 如 "1,234.56"
 */
function formatMoney(value, decimals = 2) {
  if (value === null || value === undefined || isNaN(value)) return '0.00'
  const num = Number(value)
  if (!isFinite(num)) return '0.00'

  // 转为字符串，确保不是科学计数法
  let str = num.toFixed(decimals)
  // 如果 toFixed 返回了科学计数法（如 1e+21），用 toLocaleString 转换
  if (str.includes('e') || str.includes('E')) {
    str = num.toLocaleString('zh-CN', {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
      useGrouping: false
    })
  }

  // 添加千分位分隔符
  const parts = str.split('.')
  parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',')
  return parts.join('.')
}

/**
 * 格式化金额（带人民币符号）
 * @param {number} value
 * @param {object} options
 * @returns {string} 如 "¥1,234.56"
 */
function formatMoneyCNY(value, options = {}) {
  const { showSign = false, decimals = 2 } = options
  if (value === null || value === undefined || isNaN(value)) return '¥0.00'
  const num = Number(value)
  const sign = showSign && num > 0 ? '+' : ''
  return sign + '¥' + formatMoney(num, decimals)
}

/**
 * 格式化百分比
 * @param {number} value - 百分比数值（如 12.34 表示 12.34%）
 * @param {number} decimals - 小数位数，默认2
 * @returns {string} 如 "+12.34%"
 */
function formatPercent(value, decimals = 2) {
  if (value === null || value === undefined || isNaN(value)) return '0.00%'
  const num = Number(value)
  const sign = num > 0 ? '+' : ''
  return sign + num.toFixed(decimals) + '%'
}

/**
 * 格式化净值
 * @param {number} nav - 净值
 * @returns {string} 如 "1.2345"
 */
function formatNav(nav) {
  if (nav === null || nav === undefined || isNaN(nav)) return '1.0000'
  return Number(nav).toFixed(4)
}

/**
 * 格式化份额
 * @param {number} shares
 * @returns {string}
 */
function formatShares(shares) {
  if (shares === null || shares === undefined || isNaN(shares)) return '0.0000'
  return Number(shares).toFixed(4)
}

/**
 * 获取盈亏显示类名
 * @param {number} value
 * @returns {string} 'up' | 'down' | 'neutral'
 */
function getProfitClass(value) {
  if (value > 0) return 'up'
  if (value < 0) return 'down'
  return 'neutral'
}

/**
 * 格式化交易类型标签
 * @param {string} type - deposit / withdrawal / valuation
 * @returns {string}
 */
function formatTradeType(type) {
  const map = {
    deposit: '转入',
    withdrawal: '转出',
    valuation: '市值',
  }
  return map[type] || type
}

/**
 * 格式化交易类型图标
 * @param {string} type
 * @returns {string}
 */
function formatTradeIcon(type) {
  const map = {
    deposit: '↑',
    withdrawal: '↓',
    valuation: '●',
  }
  return map[type] || '●'
}

/**
 * 格式化市值变动
 * @param {string} type - deposit / withdrawal / valuation
 * @param {number} amount
 * @returns {string} 如 "+¥1,000.00"
 */
function formatTradeAmount(type, amount) {
  const num = Number(amount) || 0
  if (type === 'deposit') return '+' + formatMoneyCNY(num)
  if (type === 'withdrawal') return '-' + formatMoneyCNY(num)
  return formatMoneyCNY(num)
}

module.exports = {
  formatMoney,
  formatMoneyCNY,
  formatPercent,
  formatNav,
  formatShares,
  getProfitClass,
  formatTradeType,
  formatTradeIcon,
  formatTradeAmount,
}
