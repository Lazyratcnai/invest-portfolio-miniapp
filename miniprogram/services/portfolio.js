/**
 * 组合服务
 * 封装所有 portfolio 云函数调用
 */

const { call, callWithLoading, extractData } = require('./cloud')

const portfolioService = {
  /**
   * 获取组合列表
   * @returns {Promise<Array>}
   */
  getList() {
    return call('portfolio', { action: 'getList' }).then(extractData)
  },

  /**
   * 获取组合详情
   * @param {string} portfolioId
   * @returns {Promise<Object>}
   */
  getDetail(portfolioId) {
    return call('portfolio', { action: 'getDetail', portfolioId }).then(extractData)
  },

  /**
   * 创建组合
   * @param {string} name
   * @param {string} description
   * @returns {Promise<Object>}
   */
  create(name, description = '') {
    return callWithLoading('portfolio', {
      action: 'create',
      name: name.trim(),
      description: description.trim(),
    }, '创建中...').then(extractData)
  },

  /**
   * 更新组合
   * @param {string} portfolioId
   * @param {object} updates - 要更新的字段
   * @returns {Promise<Object>}
   */
  update(portfolioId, updates) {
    return call('portfolio', {
      action: 'update',
      portfolioId,
      ...updates,
    }).then(extractData)
  },

  /**
   * 删除组合（软删除）
   * @param {string} portfolioId
   * @returns {Promise<Object>}
   */
  remove(portfolioId) {
    return callWithLoading('portfolio', {
      action: 'delete',
      portfolioId,
    }, '删除中...').then(extractData)
  },

  /**
   * 全量重算净值
   * @param {string} portfolioId
   * @returns {Promise<Object>}
   */
  recalculate(portfolioId) {
    return call('portfolio', {
      action: 'recalculate',
      portfolioId,
    }).then(extractData)
  },
}

module.exports = portfolioService
