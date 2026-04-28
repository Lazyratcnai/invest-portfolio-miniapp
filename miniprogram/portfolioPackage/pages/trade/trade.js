/**
 * 记一笔交易
 * 接入 Service 层，修复市值清空 Bug，添加提交防抖
 */

const portfolioService = require('../../../services/portfolio')
const transactionService = require('../../../services/transaction')
const { validateAmount, validateDate } = require('../../../utils/validators')
const { getToday } = require('../../../utils/date')

// 格式化千分位（失焦时显示，整数）
const fmt = (val) => {
  const str = String(val).replace(/,/g, '')
  const n = parseFloat(str)
  if (isNaN(n) || n === 0) return ''
  // 整数部分加千分位
  const intPart = Math.floor(n).toString()
  const len = intPart.length
  let result = ''
  for (let i = 0; i < len; i++) {
    if (i > 0 && (len - i) % 3 === 0) {
      result += ','
    }
    result += intPart[i]
  }
  return result
}
// 去掉逗号取原始值
const parse = (val) => String(val).replace(/,/g, '')

Page({
  data: {
    tradeType: 'valuation',
    amount: '',
    marketValue: '',
    date: '',
    note: '',
    errorMsg: '',
    portfolioId: '',
    latestMarketValue: 0,
    currentNav: 1.0000,
    // 提交防抖
    submitting: false,
    // 用户是否手动编辑过市值
    userEditedMarketValue: false,
  },

  onLoad(options) {
    const type = options.type || 'valuation'
    this.setData({
      tradeType: type,
      portfolioId: options.portfolioId || '',
      date: getToday(),
    })
    if (this.data.portfolioId) {
      this.loadPortfolio()
    }
  },

  async loadPortfolio() {
    try {
      const pf = await portfolioService.getDetail(this.data.portfolioId)
      this.setData({
        latestMarketValue: pf.latestMarketValue || 0,
        currentNav: pf.currentNav || 1.0000,
      })
      this.calcDefaultMarketValue(this.data.tradeType, this.data.amount)
    } catch (e) {
      console.error('[trade] 加载组合失败', e)
    }
  },

  switchType(e) {
    const type = e.currentTarget.dataset.type
    this.setData({ tradeType: type, errorMsg: '', userEditedMarketValue: false })
    this.calcDefaultMarketValue(type, this.data.amount)
  },

  onAmountInput(e) {
    const val = parse(e.detail.value)
    this.setData({ amount: val, errorMsg: '' })
    if (!this.data.userEditedMarketValue) {
      this.calcDefaultMarketValue(this.data.tradeType, val)
    }
  },

  onAmountBlur(e) {
    const formatted = fmt(this.data.amount)
    if (formatted) this.setData({ amount: formatted })
  },

  onMarketValueInput(e) {
    this.setData({
      marketValue: parse(e.detail.value),
      errorMsg: '',
      userEditedMarketValue: true,
    })
  },

  onMarketValueBlur(e) {
    const formatted = fmt(this.data.marketValue)
    if (formatted) this.setData({ marketValue: formatted })
  },

  calcDefaultMarketValue(type, amountStr) {
    const amount = parseFloat(amountStr) || 0
    const latest = this.data.latestMarketValue || 0
    let defaultMV = ''
    if (type === 'deposit') {
      defaultMV = amount > 0 ? String((latest + amount).toFixed(2)) : ''
    } else if (type === 'withdrawal') {
      defaultMV = amount > 0 ? String(Math.max(0, latest - amount).toFixed(2)) : ''
    } else if (type === 'valuation') {
      defaultMV = latest > 0 ? String(latest.toFixed(2)) : ''
    }
    this.setData({ marketValue: defaultMV ? fmt(defaultMV) : '' })
  },

  onDateChange(e) {
    this.setData({ date: e.detail.value })
  },

  onNoteInput(e) {
    this.setData({ note: e.detail.value })
  },

  async submit() {
    if (this.data.submitting) return

    const { portfolioId, tradeType, amount, marketValue, date, note } = this.data

    // 校验
    if (!portfolioId) {
      this.setData({ errorMsg: '请先选择组合' })
      return
    }
    if (tradeType !== 'valuation') {
      const amtCheck = validateAmount(amount)
      if (!amtCheck.valid) {
        this.setData({ errorMsg: amtCheck.message })
        return
      }
    }
    const dateCheck = validateDate(date)
    if (!dateCheck.valid) {
      this.setData({ errorMsg: dateCheck.message })
      return
    }

    this.setData({ submitting: true })
    wx.showLoading({ title: '提交中...' })

    try {
      const result = await transactionService.add({
        portfolioId,
        type: tradeType,
        amount: tradeType === 'valuation' ? 0 : parseFloat(amount),
        marketValue: parseFloat(marketValue) || 0,
        date,
        note,
      })

      wx.hideLoading()

      if (result && result._id) {
        const titles = { deposit: '转入成功', withdrawal: '转出成功', valuation: '市值更新成功' }
        wx.showToast({ title: titles[tradeType], icon: 'success' })
        setTimeout(() => { wx.navigateBack() }, 1200)
      } else {
        this.setData({ errorMsg: '提交失败' })
      }
    } catch (e) {
      wx.hideLoading()
      this.setData({ errorMsg: e.message || '网络错误' })
    } finally {
      this.setData({ submitting: false })
    }
  },

  goBack() {
    wx.navigateBack()
  },
})
