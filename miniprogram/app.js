/**
 * app.js — 应用入口
 * 接入 Store 和云开发初始化
 */

const { getCloudEnv } = require('./utils/env')
const userStore = require('./store/userStore')
const portfolioStore = require('./store/portfolioStore')

App({
  onLaunch() {
    if (!wx.cloud) {
      console.warn('请使用 2.2.3 或以上的基础库以使用云能力')
      return
    }
    wx.cloud.init({
      env: getCloudEnv(),
      traceUser: true,
    })

    // 自动登录
    userStore.login()
  },

  // 全局 Store 引用（页面通过 getApp() 访问）
  stores: {
    user: userStore,
    portfolio: portfolioStore,
  },

  // 兼容旧代码的 globalData
  globalData: {
    version: '2.0.0',
    openid: '',
    userInfo: null,
    indexCache: {},
  },
})
