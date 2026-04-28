/**
 * 云函数调用底层封装
 * 统一错误处理、loading 管理、结果解析
 */

const call = (name, data = {}, timeout = 15000) => {
  return new Promise((resolve, reject) => {
    wx.cloud.callFunction({
      name,
      data,
      timeout,
      success: (res) => {
        const result = res.result || {}
        // 云函数业务层错误
        if (result.errCode && result.errCode !== 0) {
          const err = new Error(result.errMsg || '操作失败')
          err.code = result.errCode
          reject(err)
        } else {
          // 返回完整 result，由调用方决定取哪个字段
          resolve(result)
        }
      },
      fail: (err) => {
        console.error(`[Cloud] ${name} 调用失败:`, err)
        reject(new Error(err.errMsg || '网络错误，请重试'))
      },
    })
  })
}

/**
 * 带自动 loading 的云函数调用
 * @param {string} name - 云函数名
 * @param {object} data - 参数
 * @param {string} loadingText - loading 提示文案
 * @returns {Promise}
 */
const callWithLoading = async (name, data = {}, loadingText = '加载中...') => {
  wx.showLoading({ title: loadingText, mask: true })
  try {
    const result = await call(name, data)
    return result
  } finally {
    wx.hideLoading()
  }
}

/**
 * 提取云函数返回的 data 字段（兼容不同返回结构）
 * 支持的字段优先级：data → list → result 本身
 * @param {object} result - 云函数返回结果
 * @returns {*}
 */
const extractData = (result) => {
  if (!result) return null
  if (result.data !== undefined) return result.data
  if (result.list !== undefined) return result.list
  // 如果 result 只有 success/errMsg 等元数据字段，返回整个 result
  return result
}

module.exports = {
  call,
  callWithLoading,
  extractData,
}
