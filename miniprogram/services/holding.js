/**
 * 持仓快照服务
 * 封装所有 holding 云函数调用
 */

const { call, callWithLoading, extractData } = require('./cloud')

const holdingService = {
  /**
   * 创建持仓快照
   * @param {object} params - { portfolioId, date, items }
   * @returns {Promise<Object>}
   */
  createSnapshot(params) {
    return callWithLoading('holding', {
      action: 'createSnapshot',
      ...params,
    }, '保存中...').then(extractData)
  },

  /**
   * 获取快照列表
   * @param {string} portfolioId
   * @returns {Promise<Array>}
   */
  getList(portfolioId) {
    return call('holding', {
      action: 'getList',
      portfolioId,
    }).then(extractData)
  },

  /**
   * 获取快照详情
   * @param {string} snapshotId
   * @returns {Promise<Object>}
   */
  getDetail(snapshotId) {
    return call('holding', {
      action: 'getDetail',
      snapshotId,
    }).then(extractData)
  },

  /**
   * 删除快照
   * @param {string} snapshotId
   * @param {string} portfolioId
   * @returns {Promise<Object>}
   */
  deleteSnapshot(snapshotId, portfolioId) {
    return call('holding', {
      action: 'deleteSnapshot',
      snapshotId,
      portfolioId,
    }).then(extractData)
  },

  /**
   * 搜索股票
   * @param {string} keyword
   * @returns {Promise<Array>}
   */
  searchStock(keyword) {
    return call('holding', {
      action: 'searchStock',
      keyword,
    }).then(extractData)
  },

  /**
   * 获取股票价格
   * @param {string} stockCode
   * @returns {Promise<Object>}
   */
  getStockPrice(stockCode) {
    return call('holding', {
      action: 'getStockPrice',
      stockCode,
    }).then(extractData)
  },

  /**
   * 获取热门股和常用股
   * @returns {Promise<Object>} { favorites: [], hotStocks: [] }
   */
  getHotStocks() {
    return call('holding', {
      action: 'getHotStocks',
    }).then(extractData)
  },

  /**
   * 添加常用股
   * @param {string} stockCode
   * @param {string} stockName
   * @param {string} market
   * @returns {Promise<Object>}
   */
  addFavorite(stockCode, stockName, market = 'A') {
    return call('holding', {
      action: 'addFavorite',
      stockCode,
      stockName,
      market,
    }).then(extractData)
  },
}

module.exports = holdingService
