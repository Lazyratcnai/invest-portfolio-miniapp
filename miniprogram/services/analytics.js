/**
 * 数据上报服务
 * 双写：微信官方 analytics + 云数据库自定义上报
 */

const { call } = require('./cloud')

/**
 * 上报自定义事件
 * @param {string} event - 事件名
 * @param {object} params - 事件参数
 */
const report = (event, params = {}) => {
  // 微信官方分析（免费、无需云函数）
  try {
    wx.reportAnalytics(event, params)
  } catch (e) {
    // 静默处理
  }

  // 自定义上报到云数据库（异步，不阻塞业务）
  call('analytics', {
    action: 'report',
    event,
    params,
    timestamp: Date.now(),
  }).catch(() => {
    // 上报失败静默处理
  })
}

/**
 * 页面访问追踪
 * @param {string} pageName
 * @param {object} params
 */
const trackPage = (pageName, params = {}) => {
  report('page_view', { page: pageName, ...params })
}

/**
 * 关键行为追踪
 * @param {string} actionName
 * @param {object} params
 */
const trackAction = (actionName, params = {}) => {
  report('user_action', { action: actionName, ...params })
}

module.exports = { report, trackPage, trackAction }
