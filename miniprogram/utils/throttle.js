/**
 * 防抖/节流工具
 */

/**
 * 节流函数 — 限制 fn 在 delay 毫秒内只执行一次
 * @param {Function} fn
 * @param {number} delay - 毫秒
 * @returns {Function}
 */
function throttle(fn, delay = 1000) {
  let timer = null
  return function (...args) {
    if (timer) return
    timer = setTimeout(() => { timer = null }, delay)
    fn.apply(this, args)
  }
}

/**
 * 防抖函数 — 延迟执行，如果 delay 内再次调用则重置
 * @param {Function} fn
 * @param {number} delay - 毫秒
 * @returns {Function}
 */
function debounce(fn, delay = 300) {
  let timer = null
  return function (...args) {
    if (timer) clearTimeout(timer)
    timer = setTimeout(() => {
      fn.apply(this, args)
    }, delay)
  }
}

module.exports = {
  throttle,
  debounce,
}
