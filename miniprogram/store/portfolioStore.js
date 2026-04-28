/**
 * 组合状态管理
 * 管理组合列表、总资产汇总、最近流水
 * 用于首页和组合列表页的数据共享
 */

const { observable, action } = require('mobx-miniprogram')
const portfolioService = require('../services/portfolio')
const transactionService = require('../services/transaction')

const portfolioStore = observable({

  // === 状态 ===
  portfolios: [],
  totalAssets: 0,
  totalInvest: 0,
  totalReturn: 0,
  recentTransactions: [],
  loaded: false,

  // === 派生状态（直接赋值，不用 getter，避免 this 指向问题） ===
  count: 0,
  cumulativeReturn: 0,

  // === Actions ===

  /** 刷新组合列表 + 汇总数据 */
  refresh: action(async function () {
    try {
      const portfolios = await portfolioService.getList() || []

      // 汇总统计
      let totalAssets = 0
      let totalDeposit = 0
      let totalWithdrawal = 0

      portfolios.forEach(p => {
        totalAssets += (p.latestMarketValue || 0)
        totalDeposit += (p.totalDeposit || 0)
        totalWithdrawal += (p.totalWithdrawal || 0)
      })

      const totalInvest = totalDeposit - totalWithdrawal
      const totalReturn = totalAssets - totalInvest
      const cumulativeReturn = totalInvest > 0
        ? ((totalAssets - totalInvest) / totalInvest * 100)
        : 0

      this.portfolios = portfolios
      this.totalAssets = totalAssets
      this.totalInvest = totalInvest
      this.totalReturn = totalReturn
      this.cumulativeReturn = parseFloat(cumulativeReturn.toFixed(2))
      this.count = portfolios.length
      this.loaded = true
    } catch (e) {
      console.error('[portfolioStore] 刷新失败:', e)
      this.loaded = true
    }
  }),

  /** 刷新最近流水 */
  refreshRecentTx: action(async function (limit = 5) {
    try {
      const txList = await transactionService.getList({ limit })
      this.recentTransactions = txList || []
    } catch (e) {
      console.error('[portfolioStore] 加载流水失败:', e)
    }
  }),

  /** 一次性加载全部数据（首页 onShow 用） */
  fetchAll: action(async function () {
    await Promise.all([
      this.refresh(),
      this.refreshRecentTx(),
    ])
  }),
})

module.exports = portfolioStore
