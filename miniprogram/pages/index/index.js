/**
 * 首页
 * 直接加载数据，展示总览和最近流水
 */

const portfolioService = require('../../services/portfolio')
const transactionService = require('../../services/transaction')
const { formatMoney, formatPercent, formatNav } = require('../../utils/format')
const { getGreeting } = require('../../utils/date')

Page({
  data: {
    greeting: '你好',
    totalAssets: 0,
    totalInvest: 0,
    totalReturn: 0,
    cumulativeReturn: 0,
    portfolioCount: 0,
    recentTransactions: [],
    loaded: false,
    // 格式化展示字段
    displayTotalAssets: '¥0.00',
    displayCumulativeReturn: '0.00%',
    returnClass: 'neutral',
    displayLatestNav: '1.0000',
  },

  onShow() {
    this.setData({ greeting: getGreeting() })
    this.loadAll()
  },

  async loadAll() {
    try {
      const [portfolios, recentTx] = await Promise.all([
        portfolioService.getList().catch(() => []),
        transactionService.getList({ limit: 5 }).catch(() => []),
      ])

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
        ? parseFloat(((totalAssets - totalInvest) / totalInvest * 100).toFixed(2))
        : 0
      const latestNav = totalInvest > 0 ? (1 + (totalAssets - totalInvest) / totalInvest) : 1

      this.setData({
        totalAssets,
        totalInvest,
        totalReturn,
        cumulativeReturn,
        portfolioCount: portfolios.length,
        recentTransactions: recentTx || [],
        loaded: true,
        displayTotalAssets: '¥' + formatMoney(totalAssets),
        displayCumulativeReturn: formatPercent(cumulativeReturn),
        returnClass: cumulativeReturn > 0 ? 'up' : cumulativeReturn < 0 ? 'down' : 'neutral',
        displayLatestNav: formatNav(latestNav),
      })
    } catch (e) {
      console.error('[index] 加载失败:', e)
      this.setData({ loaded: true })
    }
  },

  goToCreate() {
    wx.navigateTo({ url: '/portfolioPackage/pages/create/create' })
  },
  goToImport() {
    wx.navigateTo({ url: '/dataPackage/pages/import/import' })
  },
  goToExport() {
    wx.navigateTo({ url: '/dataPackage/pages/export/export' })
  },
  goToPortfolios() {
    wx.switchTab({ url: '/pages/portfolio/portfolio' })
  },
  onTransactionTap(e) {
    // 流水项点击（预留）
  },

  // 分享
  onShareAppMessage() {
    return {
      title: '投资管家 — 轻松追踪投资组合收益',
      path: '/pages/index/index',
      imageUrl: '/assets/images/share-cover.png',
    }
  },
  onShareTimeline() {
    return {
      title: '投资管家 — 你的投资组合追踪工具',
      query: '',
      imageUrl: '/assets/images/share-cover.png',
    }
  },
})
