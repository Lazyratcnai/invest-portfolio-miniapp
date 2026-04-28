/**
 * 个人页
 * 使用 getCount 获取统计数据
 */

const portfolioService = require('../../services/portfolio')

Page({
  data: {
    portfolioCount: 0,
    snapshotCount: 0,
    version: '2.0.0',
    loaded: false,
  },

  onShow() {
    this.loadStats()
  },

  async loadStats() {
    try {
      const portfolios = await portfolioService.getList().catch(() => [])

      this.setData({
        portfolioCount: (portfolios || []).length,
        loaded: true,
      })
    } catch (e) {
      console.error('[profile] 加载统计失败', e)
      this.setData({ loaded: true })
    }
  },

  goToPortfolio() {
    wx.switchTab({ url: '/pages/portfolio/portfolio' })
  },
  goToImport() {
    wx.navigateTo({ url: '/dataPackage/pages/import/import' })
  },
  goToExport() {
    wx.navigateTo({ url: '/dataPackage/pages/export/export' })
  },
  goToPrivacy() {
    wx.navigateTo({ url: '/pages/privacy/privacy' })
  },
  goToSettings() {
    wx.showToast({ title: '开发中', icon: 'none' })
  },
  goToHelp() {
    wx.showToast({ title: '开发中', icon: 'none' })
  },
  goToAbout() {
    wx.showToast({ title: `投资管家 v${this.data.version}`, icon: 'none' })
  }
})
