/**
 * 数据导入服务
 */

const { callWithLoading, extractData } = require('./cloud')

const importService = {
  /**
   * 执行数据导入
   * @param {object} params - { portfolioId, format, fileContent, mode, mapping? }
   * @returns {Promise<Object>} { imported, failed, errors, mode }
   */
  execute(params) {
    return callWithLoading('data', {
      action: 'importData',
      ...params,
    }, '导入中...').then(extractData)
  },
}

module.exports = importService
