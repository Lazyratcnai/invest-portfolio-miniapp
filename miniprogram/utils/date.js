/**
 * 日期工具函数
 * 从各页面中抽提的重复日期处理逻辑
 */

/**
 * 格式化日期为 YYYY-MM-DD
 * @param {Date|string|number} date
 * @returns {string} 如 "2025-01-15"
 */
function formatDate(date) {
  if (!date) return ''
  // 已经是标准格式
  if (typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date)) return date
  const d = new Date(date)
  if (isNaN(d.getTime())) return ''
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

/**
 * 格式化日期为 YYYYMMDD（用于API参数）
 * @param {Date|string} date
 * @returns {string} 如 "20250115"
 */
function formatDate8(date) {
  const formatted = formatDate(date)
  return formatted.replace(/-/g, '')
}

/**
 * 格式化日期为中文友好格式
 * @param {Date|string} date
 * @returns {string} 如 "3月15日" 或 "今天"
 */
function formatDateFriendly(date) {
  if (!date) return ''
  const d = new Date(date)
  if (isNaN(d.getTime())) return ''
  const now = new Date()
  if (d.toDateString() === now.toDateString()) return '今天'
  const m = String(d.getMonth() + 1)
  const day = String(d.getDate())
  return `${m}月${day}日`
}

/**
 * 解析中文日期 "1月9日" → "2025-01-09"
 * 处理跨年场景：1月份解析"12月25日"会自动归到去年
 * @param {string} str
 * @returns {string}
 */
function parseChineseDate(str) {
  const m = str.match(/(\d+)月(\d+)日/)
  if (!m) return str
  const now = new Date()
  let year = now.getFullYear()
  const month = parseInt(m[1])
  const day = parseInt(m[2])
  // 构造日期，如果比当前时间还未来则归到去年
  const parsed = new Date(year, month - 1, day)
  if (parsed > now) {
    parsed.setFullYear(year - 1)
  }
  return formatDate(parsed)
}

/**
 * 获取问候语
 * @returns {string}
 */
function getGreeting() {
  const hour = new Date().getHours()
  if (hour < 9) return '早上好'
  if (hour < 12) return '上午好'
  if (hour < 14) return '中午好'
  if (hour < 18) return '下午好'
  if (hour < 21) return '晚上好'
  return '夜深了'
}

/**
 * 计算两个日期之间的天数
 * @param {Date|string} start
 * @param {Date|string} end
 * @returns {number}
 */
function daysBetween(start, end) {
  const s = new Date(start)
  const e = end ? new Date(end) : new Date()
  return Math.max(1, Math.floor((e - s) / (1000 * 60 * 60 * 24)))
}

/**
 * 获取今天的日期字符串
 * @returns {string} YYYY-MM-DD
 */
function getToday() {
  return formatDate(new Date())
}

module.exports = {
  formatDate,
  formatDate8,
  formatDateFriendly,
  parseChineseDate,
  getGreeting,
  daysBetween,
  getToday,
}
