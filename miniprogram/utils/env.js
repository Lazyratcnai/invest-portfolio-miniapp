/**
 * 环境管理工具
 * 根据小程序运行版本自动切换云环境
 */

const ENV_MAP = {
  develop: 'cloud1-d3gp3dmve2eaa94f3',   // 开发版
  trial: 'cloud1-d3gp3dmve2eaa94f3',     // 体验版
  release: 'cloud1-d3gp3dmve2eaa94f3',   // 正式版
}

/**
 * 获取当前环境对应的云环境 ID
 * @returns {string}
 */
function getCloudEnv() {
  try {
    const accountInfo = wx.getAccountInfoSync()
    const envVersion = accountInfo.miniProgram.envVersion || 'develop'
    return ENV_MAP[envVersion] || ENV_MAP.develop
  } catch (e) {
    // 兼容不支持 getAccountInfoSync 的基础库
    return ENV_MAP.develop
  }
}

/**
 * 是否为开发环境
 * @returns {boolean}
 */
function isDev() {
  try {
    const accountInfo = wx.getAccountInfoSync()
    return accountInfo.miniProgram.envVersion === 'develop'
  } catch (e) {
    return true
  }
}

module.exports = {
  getCloudEnv,
  isDev,
}
