/**
 * 交易流水服务
 * 封装所有 transaction 云函数调用
 */

const { call, callWithLoading, extractData } = require('./cloud')

const transactionService = {
  /**
   * 添加一笔流水
   * @param {object} params - { portfolioId, type, amount, marketValue, date, note }
   * @returns {Promise<Object>}
   */
  add(params) {
    return callWithLoading('transaction', {
      action: 'add',
      ...params,
    }, '提交中...').then(extractData)
  },

  /**
   * 批量添加流水
   * @param {string} portfolioId
   * @param {Array} transactions
   * @returns {Promise<Object>}
   */
  batchAdd(portfolioId, transactions) {
    return callWithLoading('transaction', {
      action: 'batchAdd',
      portfolioId,
      transactions,
    }, '导入中...').then(extractData)
  },

  /**
   * 获取流水列表
   * @param {object} params - { portfolioId?, type?, limit? }
   * @returns {Promise<Array>}
   */
  getList(params = {}) {
    return call('transaction', {
      action: 'getList',
      ...params,
    }).then(extractData)
  },

  /**
   * 获取流水总数
   * @param {object} params - { portfolioId? }
   * @returns {Promise<number>}
   */
  getCount(params = {}) {
    return call('transaction', {
      action: 'getCount',
      ...params,
    }).then(result => result?.count || 0)
  },

  /**
   * 删除流水记录
   * @param {string} transactionId
   * @param {string} portfolioId
   * @returns {Promise<Object>}
   */
  remove(transactionId, portfolioId) {
    return callWithLoading('transaction', {
      action: 'delete',
      transactionId,
      portfolioId,
    }, '删除中...').then(extractData)
  },
}

module.exports = transactionService
