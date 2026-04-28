/**
 * 数据导出服务
 */

const { callWithLoading, extractData } = require('./cloud')

const exportService = {
  /**
   * 执行数据导出
   * @param {object} params - { format, scope, portfolioId?, portfolioIds? }
   * @returns {Promise<Object>} { fileCloudId, fileName, fileSize, contentType }
   */
  execute(params) {
    return callWithLoading('data', {
      action: 'exportData',
      ...params,
    }, '导出中...').then(extractData)
  },

  /**
   * 创建云端备份
   * @returns {Promise<Object>}
   */
  createBackup() {
    return callWithLoading('data', {
      action: 'createBackup',
    }, '备份中...').then(extractData)
  },

  /**
   * 从备份恢复
   * @param {string} backupId
   * @returns {Promise<Object>}
   */
  restoreBackup(backupId) {
    return callWithLoading('data', {
      action: 'restoreBackup',
      backupId,
    }, '恢复中...').then(extractData)
  },
}

module.exports = exportService
