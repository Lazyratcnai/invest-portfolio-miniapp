Page({
  data: {
    portfolioId: '',
    snapshots: [],
    loaded: false,
  },

  onLoad(options) {
    this.setData({ portfolioId: options.portfolioId || '' })
    if (this.data.portfolioId) {
      this.loadSnapshots()
    }
  },

  onShow() {
    if (this.data.portfolioId) {
      this.loadSnapshots()
    }
  },

  async loadSnapshots() {
    try {
      const res = await wx.cloud.callFunction({
        name: 'holding',
        data: { action: 'getList', portfolioId: this.data.portfolioId }
      })
      const snapshots = (res.result?.data || []).map(s => ({
        ...s,
        itemCount: s.items ? s.items.length : 0,
      }))
      this.setData({ snapshots, loaded: true })
    } catch (e) {
      console.error('加载快照失败', e)
      this.setData({ loaded: true })
    }
  },

  goToDetail(e) {
    const id = e.currentTarget.dataset.id
    wx.navigateTo({
      url: `/portfolioPackage/pages/holding/holding?portfolioId=${this.data.portfolioId}&snapshotId=${id}`,
    })
  },

  goToCreate() {
    wx.navigateTo({
      url: `/portfolioPackage/pages/holding/holding?portfolioId=${this.data.portfolioId}`,
    })
  },

  goBack() {
    wx.navigateBack()
  },
})
