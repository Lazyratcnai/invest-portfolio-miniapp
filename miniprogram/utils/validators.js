/**
 * 输入校验工具
 */

/**
 * 校验金额
 * @param {string|number} value
 * @param {object} options - { allowZero: boolean } 市值类型允许 0
 * @returns {{ valid: boolean, message: string }}
 */
function validateAmount(value, options = {}) {
  const { allowZero = false } = options
  if (!value && value !== 0) return { valid: false, message: '请输入金额' }
  const num = Number(value)
  if (isNaN(num)) return { valid: false, message: '请输入有效数字' }
  if (!allowZero && num <= 0) return { valid: false, message: '金额必须大于0' }
  if (allowZero && num < 0) return { valid: false, message: '金额不能为负' }
  return { valid: true, message: '' }
}

/**
 * 校验日期
 * @param {string} date - YYYY-MM-DD 格式
 * @returns {{ valid: boolean, message: string }}
 */
function validateDate(date) {
  if (!date) return { valid: false, message: '请选择日期' }
  const d = new Date(date)
  if (isNaN(d.getTime())) return { valid: false, message: '日期格式不正确' }
  return { valid: true, message: '' }
}

/**
 * 校验组合名称
 * @param {string} name
 * @returns {{ valid: boolean, message: string }}
 */
function validatePortfolioName(name) {
  if (!name || !name.trim()) return { valid: false, message: '请输入组合名称' }
  if (name.trim().length > 30) return { valid: false, message: '名称不能超过30字' }
  return { valid: true, message: '' }
}

module.exports = {
  validateAmount,
  validateDate,
  validatePortfolioName,
}
