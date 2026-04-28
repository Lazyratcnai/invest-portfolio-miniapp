/**
 * 组合列表页
 */

const portfolioService = require('../../services/portfolio')
const { formatMoneyCNY, formatPercent, formatNav } = require('../../utils/format')
const { formatDateFriendly } = require('../../utils/date')

Page({
  data: {
    displayList: [],
    loaded: false,
  },

  onShow() {
    this.loadPortfolios()
  },

  async loadPortfolios() {
    try {
      const portfolios = await portfolioService.getList() || []
      const displayList = portfolios.map(p => {
        const totalInvest = (p.totalDeposit || 0) - (p.totalWithdrawal || 0)
        const totalReturn = (p.latestMarketValue || 0) - totalInvest
        const cumulativeReturn = p.currentNav ? (p.currentNav - 1) * 100 : 0
        return {
          _id: p._id,
          name: p.name,
          description: p.description,
          latestMarketValueStr: formatMoneyCNY(p.latestMarketValue || 0, { decimals: 0 }),
          currentNavStr: formatNav(p.currentNav || 1),
          cumulativeReturnStr: formatPercent(cumulativeReturn),
          cumulativeReturn,
          totalReturnStr: formatMoneyCNY(totalReturn, { showSign: true, decimals: 0 }),
          totalReturn,
          totalDepositStr: formatMoneyCNY(p.totalDeposit || 0, { decimals: 0 }),
          updatedAtText: p.updatedAt ? formatDateFriendly(p.updatedAt) : '今天',
        }
      })
      this.setData({ displayList, loaded: true })
    } catch (e) {
      console.error('[portfolio] 加载失败:', e)
      this.setData({ loaded: true })
    }
  },

  goToDetail(e) {
    const id = e.currentTarget.dataset.id
    wx.navigateTo({
      url: `/portfolioPackage/pages/detail/detail?id=${id}`,
    })
  },

  goToCreate() {
    wx.navigateTo({ url: '/portfolioPackage/pages/create/create' })
  },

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
