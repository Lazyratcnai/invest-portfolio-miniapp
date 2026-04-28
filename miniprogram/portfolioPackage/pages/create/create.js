/**
 * 创建组合
 * 接入 Service 层，添加提交防抖
 */

const portfolioService = require('../../../services/portfolio')
const { validatePortfolioName } = require('../../../utils/validators')

Page({
  data: {
    name: '',
    description: '',
    errorMsg: '',
    submitting: false,
  },

  onNameInput(e) {
    this.setData({ name: e.detail.value, errorMsg: '' })
  },

  onDescInput(e) {
    this.setData({ description: e.detail.value })
  },

  async submit() {
    if (this.data.submitting) return

    const { name, description } = this.data

    const nameCheck = validatePortfolioName(name)
    if (!nameCheck.valid) {
      this.setData({ errorMsg: nameCheck.message })
      return
    }

    this.setData({ submitting: true })
    wx.showLoading({ title: '创建中...' })

    try {
      const result = await portfolioService.create(name, description)

      wx.hideLoading()

      if (result && result._id) {
        wx.showToast({ title: '创建成功', icon: 'success' })
        setTimeout(() => {
          wx.redirectTo({
            url: `/portfolioPackage/pages/detail/detail?id=${result._id}`,
          })
        }, 1200)
      } else {
        this.setData({ errorMsg: '创建失败' })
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
