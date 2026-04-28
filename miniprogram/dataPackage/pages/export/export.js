Page({
  data: {
    scope: 'all',
    format: 'csv',
    exporting: false,
    portfolios: [],
    selectedPortfolioIndex: 0,
  },

  onLoad(options) {
    this.loadPortfolios()
    if (options.portfolioId) {
      this.setData({ scope: 'single' })
      this.preselectPortfolio(options.portfolioId)
    }
  },

  async loadPortfolios() {
    try {
      const res = await wx.cloud.callFunction({
        name: 'portfolio',
        data: { action: 'getList' }
      })
      this.setData({ portfolios: res.result?.data || [] })
    } catch (e) {
      console.error('加载组合失败', e)
    }
  },

  preselectPortfolio(portfolioId) {
    const { portfolios } = this.data
    const idx = portfolios.findIndex(p => p._id === portfolioId)
    if (idx >= 0) {
      this.setData({ selectedPortfolioIndex: idx })
    }
  },

  onScopeChange(e) {
    this.setData({ scope: e.detail.value })
  },

  onFormatChange(e) {
    this.setData({ format: e.detail.value })
  },

  onPortfolioChange(e) {
    this.setData({ selectedPortfolioIndex: parseInt(e.detail.value) })
  },

  async doExport() {
    const { scope, format, portfolios, selectedPortfolioIndex } = this.data
    if (portfolios.length === 0) {
      wx.showToast({ title: '没有可导出的组合', icon: 'none' })
      return
    }

    this.setData({ exporting: true })
    wx.showLoading({ title: '导出中...', mask: true })

    try {
      const params = {
        action: 'exportData',
        format,
        scope,
      }
      if (scope === 'single') {
        params.portfolioId = portfolios[selectedPortfolioIndex]._id
      } else if (scope === 'selected') {
        params.portfolioIds = [portfolios[selectedPortfolioIndex]._id]
      }

      const res = await wx.cloud.callFunction({
        name: 'data',
        data: params
      })

      wx.hideLoading()
      this.setData({ exporting: false })

      if (res.result?.data?.fileCloudId) {
        wx.showModal({
          title: '导出成功',
          content: `文件已保存到云存储，是否下载？`,
          success: (modalRes) => {
            if (modalRes.confirm) {
              wx.cloud.downloadFile({
                fileID: res.result.data.fileCloudId,
                success: (downloadRes) => {
                  wx.openDocument({
                    filePath: downloadRes.tempFilePath,
                    showMenu: true,
                  })
                }
              })
            }
          }
        })
      } else {
        wx.showToast({ title: res.result?.errMsg || '导出失败', icon: 'none' })
      }
    } catch (e) {
      wx.hideLoading()
      this.setData({ exporting: false })
      wx.showToast({ title: e.message || '导出失败', icon: 'none' })
    }
  },

  goBack() {
    wx.navigateBack()
  },
})
