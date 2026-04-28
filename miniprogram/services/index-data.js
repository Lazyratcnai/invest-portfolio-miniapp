/**
 * 指数数据服务
 * 封装 index 云函数调用
 */

const { call, extractData } = require('./cloud')
const { INDEX_LIST } = require('../utils/constants')

const indexService = {
  /**
   * 获取可选指数列表
   * @returns {Promise<Array>}
   */
  getList() {
    return call('index', { action: 'getIndexList' })
      .then(res => {
        const data = res?.data
        return (data && data.length > 0) ? data : INDEX_LIST
      })
      .catch(() => INDEX_LIST)
  },

  /**
   * 获取指数日线数据
   * @param {string} ts_code - 指数代码
   * @param {string} start_date - 起始日期 YYYYMMDD
   * @param {string} end_date - 结束日期 YYYYMMDD
   * @param {number} limit
   * @returns {Promise<Array>}
   */
  getDaily(ts_code, start_date, end_date, limit = 100) {
    return call('index', {
      action: 'getIndexDaily',
      ts_code,
      start_date,
      end_date,
      limit,
    }).then(res => res?.data || [])
  },

  /**
   * 计算指数区间收益率
   * @param {string} ts_code
   * @param {string} start_date - YYYYMMDD 或 YYYY-MM-DD
   * @param {string} end_date
   * @returns {Promise<Object>}
   */
  getReturn(ts_code, start_date, end_date) {
    return call('index', {
      action: 'getIndexReturn',
      ts_code,
      start_date: start_date.replace(/-/g, ''),
      end_date: end_date.replace(/-/g, ''),
    }).then(res => {
      // 云函数返回 { success, data, error }
      if (res && res.success === false) {
        throw new Error(res.error || '指数数据获取失败')
      }
      return res?.data || null
    })
  },

  /**
   * 获取实时行情
   * @param {string} ts_code
   * @returns {Promise<Object>}
   */
  getRealtime(ts_code) {
    return call('index', {
      action: 'getRealtime',
      ts_code,
    }).then(res => res?.data || null)
  },

  /**
   * 获取指数收益率序列（用于图形对比）
   * @param {string} ts_code
   * @param {string} start_date - YYYYMMDD 或 YYYY-MM-DD
   * @param {string} end_date
   * @returns {Promise<Object>} { ts_code, name, color, series: [{ date, return_pct }] }
   */
  getReturnSeries(ts_code, start_date, end_date) {
    return call('index', {
      action: 'getIndexReturnSeries',
      ts_code,
      start_date: start_date.replace(/-/g, ''),
      end_date: end_date.replace(/-/g, ''),
    }).then(res => {
      if (res && res.success === false) {
        throw new Error(res.error || '指数序列获取失败')
      }
      return res?.data || null
    })
  },
}

module.exports = indexService
