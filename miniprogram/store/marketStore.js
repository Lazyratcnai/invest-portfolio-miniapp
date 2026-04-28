/**
 * 行情缓存状态管理
 * 管理指数行情数据，5分钟缓存，减少云函数调用
 */

const { observable, action } = require('mobx-miniprogram')
const indexService = require('../services/index-data')

const marketStore = observable({

  // 指数行情缓存 { ts_code: { name, close, change, pct_chg, updatedAt } }
  indexQuotes: {},
  lastRefreshTime: 0,
  refreshInterval: 5 * 60 * 1000, // 5分钟缓存

  /**
   * 刷新指数行情
   * @param {Array<string>} codes - 指数代码数组
   */
  refreshQuotes: action(async function (codes) {
    if (!codes || codes.length === 0) return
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

  /**
   * 获取单个指数行情
   * @param {string} code
   * @returns {object|null}
   */
  getQuote(code) {
    return this.indexQuotes[code] || null
  },
})

module.exports = marketStore
