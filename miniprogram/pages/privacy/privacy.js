/**
 * 隐私政策页面
 * 微信审核必须项
 */

Page({
  data: {
    agreed: false,
  },

  onLoad(options) {
    this.setData({ agreed: options.agreed === 'true' })
  },

  onAgree() {
    this.setData({ agreed: true })
    // 通知调用方已同意
    const pages = getCurrentPages()
    if (pages.length > 1) {
      wx.navigateBack()
    }
  },

  onDisagree() {
    this.setData({ agreed: false })
    wx.navigateBack()
  },
})
