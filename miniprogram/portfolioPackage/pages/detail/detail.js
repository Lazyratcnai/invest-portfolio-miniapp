/**
 * 组合详情页
 * 接入 Service 层 + 组件化渲染
 * V3: 使用 metric-card / index-picker / nav-line 组件
 */

const portfolioService = require('../../../services/portfolio')
const transactionService = require('../../../services/transaction')
const indexService = require('../../../services/index-data')
const { formatMoney, formatMoneyCNY, formatPercent, formatNav } = require('../../../utils/format')
const { formatDate, formatDate8, daysBetween } = require('../../../utils/date')

Page({
  data: {
    portfolio: {},
    transactions: [],
    indexList: [],
    selectedIndices: [],
    compareData: null,
    compareLines: [],
    indexLoading: false,
    firstTransactionDate: null,
    timeRange: 'all',
    showIndexPicker: false,
    navHistory: [],
    // 格式化展示字段
    displayTotalAssets: '¥0',
    displayTotalInvest: '¥0',
    displayTotalReturn: '¥0',
    displayCumulativeReturn: '0.00%',
    displayAnnualizedReturn: '0.00%',
    displayTotalShares: '0.0000',
    displaySelectedIndices: '',
  },

  onLoad(options) {
    this.portfolioId = options.id || ''
    this.loadIndexList()
    this.loadData()
  },

  onShow() {
    if (this.portfolioId) this.loadData()
  },

  // 加载可选指数列表
  async loadIndexList() {
    try {
      const list = await indexService.getList()
      this.setData({ indexList: list })
    } catch (e) {
      console.error('[detail] 加载指数列表失败', e)
    }
  },

  // 加载组合数据和流水
  async loadData() {
    if (!this.portfolioId) return
    wx.showLoading({ title: '加载中...', mask: true })

    try {
      const [portfolio, transactions] = await Promise.all([
        portfolioService.getDetail(this.portfolioId),
        transactionService.getList({ portfolioId: this.portfolioId, limit: 200 }),
      ])

      // 按日期排序（确保年化收益计算正确）
      const sortedTx = (transactions || []).sort((a, b) => new Date(a.date) - new Date(b.date))
      const txList = sortedTx.map(tx => ({
        ...tx,
        dateStr: formatDate(tx.date),
      }))

      // 计算7项指标
      const totalAssets = portfolio.latestMarketValue || 0
      const totalDeposit = portfolio.totalDeposit || 0
      const totalWithdrawal = portfolio.totalWithdrawal || 0
      const totalInvest = totalDeposit - totalWithdrawal
      const totalReturn = totalAssets - totalInvest
      const cumulativeReturn = portfolio.currentNav ? (portfolio.currentNav - 1) * 100 : 0

      // 年化收益率
      let annualizedReturn = 0
      if (txList.length > 0 && portfolio.currentNav > 0) {
        const firstDate = new Date(txList[0].date)
        const days = daysBetween(firstDate)
        annualizedReturn = (Math.pow(portfolio.currentNav, 365 / days) - 1) * 100
      }

      // 构建净值历史
      const navHistory = txList.map(t => ({
        date: t.date,
        nav: t.nav || null,
        marketValue: t.marketValue || 0,
      }))

      // 恢复已保存的对比指数
      let selectedIndices = portfolio.benchmarkIndices || []

      this.setData({
        portfolio: {
          ...portfolio,
          totalAssets,
          totalInvest,
          totalReturn,
          cumulativeReturn,
          annualizedReturn,
        },
        transactions: txList,
        navHistory,
        selectedIndices,
        displaySelectedIndices: selectedIndices.map(i => i.name).join(', '),
        firstTransactionDate: txList.length > 0 ? txList[0].date : null,
        displayTotalAssets: formatMoneyCNY(totalAssets, { decimals: 0 }),
        displayTotalInvest: formatMoneyCNY(totalInvest, { decimals: 0 }),
        displayTotalReturn: formatMoneyCNY(totalReturn, { showSign: true, decimals: 0 }),
        displayCumulativeReturn: formatPercent(cumulativeReturn),
        displayAnnualizedReturn: formatPercent(annualizedReturn),
        displayTotalShares: formatNav(portfolio.currentNav || 1),
      })

      if (selectedIndices.length > 0 && txList.length > 0) {
        this.calculateCompare(selectedIndices)
      }
    } catch (e) {
      console.error('[detail] 加载数据失败', e)
      wx.showToast({ title: '加载失败', icon: 'none' })
    } finally {
      wx.hideLoading()
    }
  },

  // 计算指数对比（同时获取收益率摘要 + 走势序列）
  async calculateCompare(indices) {
    const startDate = this.data.firstTransactionDate
    if (!startDate || indices.length === 0) return

    this.setData({ indexLoading: true })
    const endDate = formatDate8(new Date())

    try {
      // 同时获取摘要和序列
      const [summaryResults, seriesResults] = await Promise.all([
        Promise.allSettled(indices.map(idx =>
          indexService.getReturn(idx.ts_code, startDate, endDate)
        )),
        Promise.allSettled(indices.map(idx =>
          indexService.getReturnSeries(idx.ts_code, startDate, endDate)
        )),
      ])

      // 收益率摘要
      const indexReturns = summaryResults.map((r, i) => {
        if (r.status !== 'fulfilled' || !r.value) {
          console.warn('[detail] 指数收益计算失败:', indices[i].name, r.reason?.message || 'unknown')
          return null
        }
        const returnPct = r.value.return_pct || 0
        return {
          ...indices[i],
          return_pct: returnPct,
          return_display: formatPercent(returnPct),
        }
      }).filter(Boolean)

      if (indexReturns.length === 0 && indices.length > 0) {
        const firstErr = summaryResults.find(r => r.status === 'rejected')
        const errMsg = firstErr?.reason?.message || '请确认index云函数已部署'
        wx.showToast({ title: errMsg, icon: 'none', duration: 4000 })
      }

      const { portfolio } = this.data
      const totalInvest = (portfolio.totalDeposit || 0) - (portfolio.totalWithdrawal || 0)
      const totalAssets = portfolio.latestMarketValue || 0
      let portfolioReturn = 0
      if (totalInvest > 0) {
        portfolioReturn = ((totalAssets - totalInvest) / totalInvest * 100)
      }

      // 走势序列（给 nav-line 组件用）
      const compareLines = []
      const colors = ['#4DA6FF', '#FF6B6B', '#FFD93D']
      seriesResults.forEach((r, i) => {
        if (r.status === 'fulfilled' && r.value && r.value.series && r.value.series.length > 0) {
          compareLines.push({
            name: r.value.name || indices[i].name,
            color: r.value.color || colors[i % colors.length],
            series: r.value.series,
          })
        }
      })

      this.setData({
        compareData: {
          portfolioReturn: parseFloat(portfolioReturn.toFixed(2)),
          portfolioReturnDisplay: formatPercent(portfolioReturn),
          indexReturns,
          startDateStr: formatDate(startDate),
          endDateStr: formatDate(new Date()),
        },
        compareLines,
      })
    } catch (e) {
      console.error('[detail] 计算对比失败', e)
    } finally {
      this.setData({ indexLoading: false })
    }
  },

  // ---- Index Picker 事件（组件化） ----
  openIndexPicker() {
    this.setData({ showIndexPicker: true })
  },

  onIndexPickerConfirm(e) {
    const { selected } = e.detail
    this.setData({
      showIndexPicker: false,
      selectedIndices: selected,
      displaySelectedIndices: selected.map(i => i.name).join(', '),
    })

    // 保存选择到数据库
    portfolioService.update(this.portfolioId, {
      benchmarkIndices: selected,
    }).catch(e => console.error('[detail] 保存指数选择失败', e))

    if (selected.length === 0) {
      // 清空指数：清除对比数据和走势线
      this.setData({ compareData: null, compareLines: [] })
    } else if (this.data.firstTransactionDate) {
      this.calculateCompare(selected)
    }
  },

  onIndexPickerCancel() {
    this.setData({ showIndexPicker: false })
  },

  // ---- 时间范围切换 ----
  switchTimeRange(e) {
    const range = e.currentTarget.dataset.range
    this.setData({ timeRange: range })
    // nav-line 组件内部会根据 timeRange 自动过滤数据
  },

  // ---- 导航 ----
  goBack() {
    wx.navigateBack()
  },

  goToTrade(e) {
    const type = e.currentTarget.dataset.type
    wx.navigateTo({
      url: `/portfolioPackage/pages/trade/trade?portfolioId=${this.portfolioId}&type=${type}`,
    })
  },

  goToHolding() {
    wx.navigateTo({
      url: `/portfolioPackage/pages/holding/holding?portfolioId=${this.portfolioId}`,
    })
  },

  goToHoldingList() {
    wx.navigateTo({
      url: `/portfolioPackage/pages/holdingList/holdingList?portfolioId=${this.portfolioId}`,
    })
  },

  goToExport() {
    wx.navigateTo({
      url: `/dataPackage/pages/export/export?portfolioId=${this.portfolioId}`,
    })
  },

  goToAnalysis() {
    wx.navigateTo({
      url: `/portfolioPackage/pages/analysis/analysis?id=${this.portfolioId}`,
    })
  },

  // 删除单条流水
  onDeleteTransaction(e) {
    const { item } = e.detail
    wx.showModal({
      title: '删除流水',
      content: `确定删除 ${item.date} 的这笔记录？删除后会重新计算净值。`,
      confirmText: '删除',
      confirmColor: '#FF4D4F',
      success: async (res) => {
        if (!res.confirm) return
        try {
          wx.showLoading({ title: '删除中...', mask: true })
          await transactionService.remove(item._id, this.portfolioId)
          wx.hideLoading()
          wx.showToast({ title: '已删除', icon: 'success' })
          // 重新加载数据（重算净值）
          this.loadData()
        } catch (e) {
          wx.hideLoading()
          wx.showToast({ title: '删除失败', icon: 'none' })
          console.error('[detail] 删除流水失败', e)
        }
      },
    })
  },

  deletePortfolio() {
    wx.showModal({
      title: '确认删除',
      content: `确定删除「${this.data.portfolio.name || '该组合'}」？所有流水和持仓数据将一并删除，不可恢复。`,
      confirmText: '删除',
      confirmColor: '#FF4D4F',
      success: async (res) => {
        if (!res.confirm) return
        try {
          wx.showLoading({ title: '删除中...', mask: true })
          await portfolioService.remove(this.portfolioId)
          wx.hideLoading()
          wx.showToast({ title: '已删除', icon: 'success' })
          setTimeout(() => {
            wx.navigateBack()
          }, 800)
        } catch (e) {
          wx.hideLoading()
          wx.showToast({ title: '删除失败', icon: 'none' })
          console.error('[detail] 删除组合失败', e)
        }
      },
    })
  },

  // 分享
  onShareAppMessage() {
    const { portfolio } = this.data
    const name = portfolio.name || '投资组合'
    return {
      title: `我在用投资管家管理「${name}」`,
      path: '/pages/index/index',
      imageUrl: '/assets/images/share-cover.png',
    }
  },
})
