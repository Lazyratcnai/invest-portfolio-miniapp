/**
 * 用户状态管理
 * 管理 openid、userInfo、settings
 */

const { observable, action } = require('mobx-miniprogram')
const { call, extractData } = require('../services/cloud')

const userStore = observable({

  // === 状态 ===
  openid: '',
  userInfo: null,
  settings: {
    theme: 'light',
    currency: 'CNY',
    defaultPortfolioId: '',
  },
  loggedIn: false,

  // === Actions ===

  /** 登录/初始化用户信息 */
  login: action(async function () {
    try {
      const result = await call('user', { action: 'login' })
      const data = result?.userInfo || result
      this.openid = result?.openid || data?.openid || ''
      this.userInfo = data
      this.settings = data?.settings || this.settings
      this.loggedIn = true
      return data
    } catch (e) {
      console.error('[userStore] 登录失败:', e)
      return null
    }
  }),

  /** 更新用户设置 */
  updateSettings: action(async function (settings) {
    try {
      await call('user', { action: 'updateSettings', settings })
      this.settings = { ...this.settings, ...settings }
    } catch (e) {
      console.error('[userStore] 更新设置失败:', e)
    }
  }),
})

module.exports = userStore
