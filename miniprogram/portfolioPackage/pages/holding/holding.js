Page({
  data: {
    portfolioId: '',
    date: '',
    searchKeyword: '',
    searchResults: [],
    hotStocks: [],
    favoriteStocks: [],
    showSearchPanel: false,
    selectedStocks: [], // [{ stockCode, stockName, currentPrice, shares, marketValue, weight }]
    totalMarketValue: 0,
  },

  onLoad(options) {
    this.setData({
      portfolioId: options.portfolioId || '',
      date: this.formatDate(new Date()),
    })
    this.loadHotStocks()
  },

  formatDate(d) {
    const y = d.getFullYear()
    const m = String(d.getMonth() + 1).padStart(2, '0')
    const day = String(d.getDate()).padStart(2, '0')
    return `${y}-${m}-${day}`
  },

  // 加载热门股和常用股
  async loadHotStocks() {
    try {
      const res = await wx.cloud.callFunction({
        name: 'holding',
        data: { action: 'getHotStocks' }
      })
      const data = res.result?.data || {}
      this.setData({
        favoriteStocks: data.favorites || [],
        hotStocks: data.hotStocks || [],
      })
    } catch (e) {
      console.error('加载股票列表失败', e)
    }
  },

  onDateChange(e) {
    this.setData({ date: e.detail.value })
  },

  // 搜索股票
  onSearchInput(e) {
    const keyword = e.detail.value
    this.setData({ searchKeyword: keyword })
    if (keyword.length >= 2) {
      this.doSearch(keyword)
    } else {
      this.setData({ searchResults: [] })
    }
  },

  async doSearch(keyword) {
    try {
      const res = await wx.cloud.callFunction({
        name: 'holding',
        data: { action: 'searchStock', keyword }
      })
      this.setData({ searchResults: res.result?.data || [] })
    } catch (e) {
      console.error('搜索失败', e)
    }
  },

  openSearchPanel() {
    this.setData({ showSearchPanel: true, searchKeyword: '', searchResults: [] })
  },

  closeSearchPanel() {
    this.setData({ showSearchPanel: false })
  },

  // 选择股票
  async selectStock(e) {
    const { code, name, market } = e.currentTarget.dataset
    // 记录常用股
    try {
      await wx.cloud.callFunction({
        name: 'holding',
        data: { action: 'addFavorite', stockCode: code, stockName: name, market: market || 'A' }
      })
    } catch (e) {}

    // 尝试拉取当前价格
    let price = 0
    let priceSource = ''
    try {
      const res = await wx.cloud.callFunction({
        name: 'holding',
        data: { action: 'getStockPrice', stockCode: code }
      })
      price = res.result?.data?.price || 0
      priceSource = res.result?.data?.source || ''
    } catch (e) {}

    // 检查是否已存在
    const exists = this.data.selectedStocks.find(s => s.stockCode === code)
    if (exists) {
      wx.showToast({ title: '该股票已添加', icon: 'none' })
      this.closeSearchPanel()
      return
    }

    const newStock = {
      stockCode: code,
      stockName: name,
      currentPrice: price,
      shares: '',
      marketValue: 0,
      weight: 0,
    }

    this.setData({
      selectedStocks: [...this.data.selectedStocks, newStock],
      showSearchPanel: false,
    })

    if (price > 0) {
      const dateHint = priceSource === 'daily' ? '（最新收盘价）' : ''
      wx.showToast({ title: `已获取价格 ${price}${dateHint}`, icon: 'success', duration: 1500 })
    } else {
      wx.showToast({ title: '未获取到行情，请手动输入价格', icon: 'none', duration: 2000 })
    }
  },

  // 修改价格
  onPriceInput(e) {
    const { index } = e.currentTarget.dataset
    const price = parseFloat(e.detail.value) || 0
    const stocks = [...this.data.selectedStocks]
    stocks[index].currentPrice = price
    stocks[index].marketValue = price * (parseFloat(stocks[index].shares) || 0)
    this.recalcWeights(stocks)
  },

  // 修改股数
  onSharesInput(e) {
    const { index } = e.currentTarget.dataset
    const shares = parseFloat(e.detail.value) || 0
    const stocks = [...this.data.selectedStocks]
    stocks[index].shares = shares
    stocks[index].marketValue = shares * (stocks[index].currentPrice || 0)
    this.recalcWeights(stocks)
  },

  // 重新计算权重
  recalcWeights(stocks) {
    let total = 0
    stocks.forEach(s => { total += s.marketValue })
    stocks.forEach(s => {
      s.weight = total > 0 ? parseFloat((s.marketValue / total * 100).toFixed(2)) : 0
    })
    this.setData({
      selectedStocks: stocks,
      totalMarketValue: parseFloat(total.toFixed(2)),
    })
  },

  // 删除股票
  removeStock(e) {
    const { index } = e.currentTarget.dataset
    const stocks = [...this.data.selectedStocks]
    stocks.splice(index, 1)
    this.recalcWeights(stocks)
  },

  // 提交快照
  async submit() {
    const { portfolioId, date, selectedStocks, totalMarketValue } = this.data

    if (!portfolioId) {
      wx.showToast({ title: '缺少组合ID', icon: 'none' })
      return
    }
    if (selectedStocks.length === 0) {
      wx.showToast({ title: '请至少添加一只股票', icon: 'none' })
      return
    }
    if (totalMarketValue <= 0) {
      wx.showToast({ title: '总市值不能为0', icon: 'none' })
      return
    }

    // 构建items
    const items = selectedStocks.map(s => ({
      stockCode: s.stockCode,
      stockName: s.stockName,
      shares: parseFloat(s.shares) || 0,
      currentPrice: parseFloat(s.currentPrice) || 0,
    }))

    wx.showLoading({ title: '保存中...', mask: true })

    try {
      const res = await wx.cloud.callFunction({
        name: 'holding',
        data: {
          action: 'createSnapshot',
          portfolioId,
          date,
          items,
        }
      })

      wx.hideLoading()

      if (res.result && res.result.data) {
        wx.showToast({ title: '快照保存成功', icon: 'success' })
        setTimeout(() => { wx.navigateBack() }, 1200)
      } else {
        wx.showToast({ title: res.result?.errMsg || '保存失败', icon: 'none' })
      }
    } catch (e) {
      wx.hideLoading()
      wx.showToast({ title: e.message || '网络错误', icon: 'none' })
    }
  },

  goBack() {
    wx.navigateBack()
  },
})
