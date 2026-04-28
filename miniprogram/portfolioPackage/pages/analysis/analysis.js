/**
 * 收益分析页
 * 从组合详情页跳入，展示深度收益指标
 *
 * 功能模块：
 * 1. 收益总览卡片（总收益/累计收益率/年化收益率/最大回撤）
 * 2. 收益走势图（复用 nav-line 组件，支持指数叠加对比）
 * 3. 区间收益对比（月度/季度/年度）
 * 4. 指数对比（在走势图中叠加指数收益曲线）
 */

const portfolioService = require('../../../services/portfolio')
const transactionService = require('../../../services/transaction')
const indexService = require('../../../services/index-data')
const { formatMoneyCNY, formatPercent } = require('../../../utils/format')
const { formatDate, formatDate8, daysBetween } = require('../../../utils/date')

Page({
  data: {
    portfolio: {},
    transactions: [],
    navHistory: [],

    // 收益总览
    displayTotalReturn: '¥0',
    displayCumulativeReturn: '0.00%',
    displayAnnualizedReturn: '0.00%',
    displayMaxDrawdown: '0.00%',
    displaySharpe: '—',

    // 收益走势
    timeRange: 'all',
    returnChartData: [],

    // 区间收益
    periodReturns: [],
    activePeriodTab: 'month',

    // 指数对比
    indexList: [],
    selectedIndices: [],
    compareLines: [],
    indexLoading: false,
    showIndexPicker: false,
    displaySelectedIndices: '',
    compareSummary: [],

    // 加载态
    loading: true,
    firstTransactionDate: null,
  },

  onLoad(options) {
    this.portfolioId = options.id || ''
    this.loadIndexList()
    this.loadData()
  },

  onShow() {
    if (this.portfolioId && this.data.navHistory.length === 0) {
      this.loadData()
    }
  },

  // ========== 数据加载 ==========

  async loadIndexList() {
    try {
      const list = await indexService.getList()
      this.setData({ indexList: list })
    } catch (e) {
      console.error('[analysis] 加载指数列表失败', e)
    }
  },

  async loadData() {
    if (!this.portfolioId) return
    wx.showLoading({ title: '分析中...', mask: true })

    try {
      const [portfolio, transactions] = await Promise.all([
        portfolioService.getDetail(this.portfolioId),
        transactionService.getList({ portfolioId: this.portfolioId, limit: 500 }),
      ])

      const sortedTx = (transactions || [])
        .sort((a, b) => new Date(a.date) - new Date(b.date))
        .map(tx => ({ ...tx, dateStr: formatDate(tx.date) }))

      if (sortedTx.length === 0) {
        this.setData({ loading: false })
        wx.hideLoading()
        return
      }

      // 计算核心指标
      const totalAssets = portfolio.latestMarketValue || 0
      const totalDeposit = portfolio.totalDeposit || 0
      const totalWithdrawal = portfolio.totalWithdrawal || 0
      const totalInvest = totalDeposit - totalWithdrawal
      const totalReturn = totalAssets - totalInvest
      const cumulativeReturn = portfolio.currentNav ? (portfolio.currentNav - 1) * 100 : 0

      // 年化收益率
      let annualizedReturn = 0
      const firstDate = new Date(sortedTx[0].date)
      const totalDays = daysBetween(firstDate)
      if (portfolio.currentNav > 0 && totalDays > 0) {
        annualizedReturn = (Math.pow(portfolio.currentNav, 365 / totalDays) - 1) * 100
      }

      // 净值历史
      const navHistory = sortedTx
        .filter(t => t.nav !== null && t.nav !== undefined)
        .map(t => ({
          date: t.date,
          nav: t.nav,
          marketValue: t.marketValue || 0,
        }))

      // 最大回撤
      const maxDrawdown = this.calcMaxDrawdown(navHistory)

      // 简化 Sharpe
      const sharpe = this.calcSharpe(navHistory, annualizedReturn, 2)

      // 收益走势数据（归一化为收益率 %，供走势图用）
      const returnChartData = navHistory.map(p => ({
        date: p.date,
        nav: p.nav,
        marketValue: p.marketValue || 0,
      }))

      // 区间收益
      const monthlyReturns = this.calcPeriodReturns(sortedTx, 'month')
      const quarterlyReturns = this.calcPeriodReturns(sortedTx, 'quarter')

      // 恢复指数选择
      let selectedIndices = portfolio.benchmarkIndices || []

      this.setData({
        portfolio: {
          ...portfolio,
          totalInvest,
          totalReturn,
          cumulativeReturn,
          annualizedReturn,
          maxDrawdown,
        },
        transactions: sortedTx,
        navHistory,
        returnChartData,
        periodReturns: monthlyReturns,
        activePeriodTab: 'month',

        displayTotalReturn: formatMoneyCNY(totalReturn, { showSign: true, decimals: 0 }),
        displayCumulativeReturn: formatPercent(cumulativeReturn),
        displayAnnualizedReturn: formatPercent(annualizedReturn),
        displayMaxDrawdown: formatPercent(-maxDrawdown),
        displaySharpe: sharpe !== null ? sharpe.toFixed(2) : '—',

        selectedIndices,
        displaySelectedIndices: selectedIndices.map(i => i.name).join(', '),
        firstTransactionDate: sortedTx[0].date,

        loading: false,
      })

      // 自动计算指数对比
      if (selectedIndices.length > 0) {
        this.loadCompareData(selectedIndices)
      }
    } catch (e) {
      console.error('[analysis] 加载数据失败', e)
      this.setData({ loading: false })
      wx.showToast({ title: '加载失败', icon: 'none' })
    } finally {
      wx.hideLoading()
    }
  },

  // ========== 指标计算 ==========

  calcMaxDrawdown(navHistory) {
    if (!navHistory || navHistory.length < 2) return 0
    let maxNav = 0
    let maxDD = 0
    for (const point of navHistory) {
      const nav = point.nav
      if (nav === null || nav === undefined) continue
      if (nav > maxNav) maxNav = nav
      const dd = (maxNav - nav) / maxNav * 100
      if (dd > maxDD) maxDD = dd
    }
    return maxDD
  },

  calcSharpe(navHistory, annualizedReturn, riskFreeRate = 2) {
    if (!navHistory || navHistory.length < 3) return null
    const dailyReturns = []
    for (let i = 1; i < navHistory.length; i++) {
      const prev = navHistory[i - 1].nav
      const curr = navHistory[i].nav
      if (prev && curr && prev > 0) {
        dailyReturns.push((curr - prev) / prev)
      }
    }
    if (dailyReturns.length < 2) return null
    const mean = dailyReturns.reduce((a, b) => a + b, 0) / dailyReturns.length
    const variance = dailyReturns.reduce((sum, r) => sum + Math.pow(r - mean, 2), 0) / dailyReturns.length
    const dailyVol = Math.sqrt(variance)
    const annualVol = dailyVol * Math.sqrt(252) * 100
    if (annualVol === 0) return null
    return (annualizedReturn - riskFreeRate) / annualVol
  },

  calcPeriodReturns(transactions, period) {
    if (!transactions || transactions.length < 2) return []
    const groups = {}
    for (const tx of transactions) {
      if (tx.nav === null || tx.nav === undefined) continue
      const date = new Date(tx.date)
      let key
      if (period === 'month') {
        key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`
      } else {
        const q = Math.floor(date.getMonth() / 3) + 1
        key = `${date.getFullYear()}-Q${q}`
      }
      if (!groups[key]) {
        groups[key] = { startNav: tx.nav, endNav: tx.nav }
      }
      groups[key].endNav = tx.nav
    }
    const keys = Object.keys(groups).sort()
    return keys.map(key => {
      const g = groups[key]
      const returnPct = g.startNav > 0 ? ((g.endNav - g.startNav) / g.startNav * 100) : 0
      return {
        period: key,
        returnPct: parseFloat(returnPct.toFixed(2)),
        startNav: g.startNav,
        endNav: g.endNav,
      }
    })
  },

  // ========== 时间范围切换 ==========

  switchTimeRange(e) {
    const range = e.currentTarget.dataset.range
    this.setData({ timeRange: range })
  },

  // ========== 区间收益 Tab 切换 ==========

  switchPeriodTab(e) {
    const tab = e.currentTarget.dataset.tab
    const periodReturns = tab === 'month'
      ? this.calcPeriodReturns(this.data.transactions, 'month')
      : this.calcPeriodReturns(this.data.transactions, 'quarter')
    this.setData({ activePeriodTab: tab, periodReturns })
  },

  // ========== 指数对比 ==========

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

    portfolioService.update(this.portfolioId, {
      benchmarkIndices: selected,
    }).catch(e => console.error('[analysis] 保存指数选择失败', e))

    if (this.data.firstTransactionDate) {
      this.loadCompareData(selected)
    }
  },

  onIndexPickerCancel() {
    this.setData({ showIndexPicker: false })
  },

  /**
   * 加载指数对比数据（收益率序列，用于图形叠加）
   */
  async loadCompareData(indices) {
    const startDate = this.data.firstTransactionDate
    if (!startDate || indices.length === 0) return

    this.setData({ indexLoading: true })
    const endDate = formatDate8(new Date())

    try {
      const results = await Promise.allSettled(
        indices.map(idx =>
          indexService.getReturnSeries(idx.ts_code, startDate, endDate)
        )
      )

      const compareLines = []
      const compareSummary = []

      results.forEach((r, i) => {
        if (r.status === 'fulfilled' && r.value && r.value.series && r.value.series.length > 0) {
          compareLines.push({
            name: r.value.name || indices[i].name,
            color: r.value.color || '#4DA6FF',
            series: r.value.series,
          })
          // 最后一项的收益率作为摘要
          const lastPct = r.value.series[r.value.series.length - 1].return_pct
          compareSummary.push({
            name: r.value.name || indices[i].name,
            color: r.value.color || '#4DA6FF',
            return_pct: lastPct,
            return_display: formatPercent(lastPct),
          })
        } else {
          console.warn('[analysis] 指数序列获取失败:', indices[i].name, r.reason?.message || 'unknown')
        }
      })

      // 组合自身的收益率摘要
      const { portfolio } = this.data
      const totalInvest = (portfolio.totalDeposit || 0) - (portfolio.totalWithdrawal || 0)
      const totalAssets = portfolio.latestMarketValue || 0
      let portfolioReturn = 0
      if (totalInvest > 0) {
        portfolioReturn = ((totalAssets - totalInvest) / totalInvest * 100)
      }

      this.setData({
        compareLines,
        compareSummary: [
          { name: '组合', color: '#00C9A7', return_pct: parseFloat(portfolioReturn.toFixed(2)), return_display: formatPercent(portfolioReturn) },
          ...compareSummary,
        ],
      })

      if (compareLines.length === 0 && indices.length > 0) {
        const firstErr = results.find(r => r.status === 'rejected')
        const errMsg = firstErr?.reason?.message || '指数数据获取失败，请确认云函数已部署'
        wx.showToast({ title: errMsg, icon: 'none', duration: 4000 })
      }
    } catch (e) {
      console.error('[analysis] 加载对比数据失败', e)
    } finally {
      this.setData({ indexLoading: false })
    }
  },

  // ========== 导航 ==========

  goBack() {
    wx.navigateBack()
  },

  onShareAppMessage() {
    const { portfolio } = this.data
    const name = portfolio.name || '投资组合'
    return {
      title: `我在用投资管家分析「${name}」收益`,
      path: '/pages/index/index',
      imageUrl: '/assets/images/share-cover.png',
    }
  },
})
