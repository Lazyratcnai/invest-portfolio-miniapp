// 云函数 - portfolio（组合管理 - 基金净值法）
const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()
const _ = db.command

exports.main = async (event, context) => {
  const { OPENID } = cloud.getWXContext()
  const { action } = event

  switch (action) {
    case 'getList':
      return getList(OPENID)
    case 'getDetail':
      return getDetail(OPENID, event.portfolioId)
    case 'create':
      return create(OPENID, event)
    case 'update':
      return update(OPENID, event.portfolioId, event)
    case 'delete':
      return remove(OPENID, event.portfolioId)
    case 'recalculate':
      return recalculate(OPENID, event.portfolioId)
    default:
      return { errCode: -1, errMsg: '未知 action' }
  }
}

async function getList(openid) {
  const { data } = await db.collection('portfolios')
    .where({ userId: openid, isArchived: _.neq(true) })
    .orderBy('updatedAt', 'desc')
    .get()
  return { data }
}

async function getDetail(openid, portfolioId) {
  const { data } = await db.collection('portfolios')
    .where({ _id: portfolioId, userId: openid })
    .get()
  return { data: data[0] || null }
}

async function create(openid, params) {
  const now = new Date()
  const portfolio = {
    userId: openid,
    name: params.name || '未命名组合',
    description: params.description || '',
    // 净值法字段
    currentNav: 1.0000,        // 当前净值，初始1.0000
    totalShares: 0,            // 总份额
    latestMarketValue: 0,      // 最新市值（最后一次估值或转入转出时记录）
    totalDeposit: 0,           // 累计转入
    totalWithdrawal: 0,        // 累计转出
    // 兼容旧字段
    currentBalance: 0,         // = latestMarketValue（兼容）
    // 指数对比
    benchmarkIndices: params.benchmarkIndices || [],  // 用户选择的对比指数
    isArchived: false,
    createdAt: now,
    updatedAt: now
  }

  const { _id } = await db.collection('portfolios').add({ data: portfolio })
  return { data: { ...portfolio, _id } }
}

async function update(openid, portfolioId, params) {
  const updateData = { ...params, updatedAt: new Date() }
  delete updateData.portfolioId
  delete updateData.action
  delete updateData._id

  await db.collection('portfolios')
    .where({ _id: portfolioId, userId: openid })
    .update({ data: updateData })

  return { data: { updated: true } }
}

async function remove(openid, portfolioId) {
  // 软删除
  await db.collection('portfolios')
    .where({ _id: portfolioId, userId: openid })
    .update({ data: { isArchived: true, updatedAt: new Date() } })

  return { data: { deleted: true } }
}

// 全量重算净值和份额（删除记录、导入数据后调用）
async function recalculate(openid, portfolioId) {
  if (!portfolioId) return { errCode: -1, errMsg: '缺少 portfolioId' }

  // 获取该组合所有流水，按日期升序
  const { data: transactions } = await db.collection('transactions')
    .where({ userId: openid, portfolioId })
    .orderBy('date', 'asc')
    .orderBy('createdAt', 'asc')
    .get()

  if (transactions.length === 0) {
    // 没有流水，重置为初始状态
    await db.collection('portfolios').doc(portfolioId).update({
      data: {
        currentNav: 1.0000,
        totalShares: 0,
        latestMarketValue: 0,
        totalDeposit: 0,
        totalWithdrawal: 0,
        currentBalance: 0,
        updatedAt: new Date()
      }
    })
    return { data: { recalculated: true, currentNav: 1.0000, totalShares: 0 } }
  }

  // 逐笔重算
  let currentNav = 1.0000
  let totalShares = 0
  let totalDeposit = 0
  let totalWithdrawal = 0
  let latestMarketValue = 0

  for (const tx of transactions) {
    const amount = Number(tx.amount) || 0
    const marketValue = Number(tx.marketValue) || 0

    switch (tx.type) {
      case 'deposit': {
        // 转入：按当前净值买入份额
        const sharesToAdd = currentNav > 0 ? amount / currentNav : amount
        totalShares += sharesToAdd
        totalDeposit += amount
        // 如果有市值字段，更新净值
        if (marketValue > 0) {
          latestMarketValue = marketValue
          currentNav = totalShares > 0 ? marketValue / totalShares : 1.0000
        } else {
          latestMarketValue = totalShares * currentNav
        }
        // 更新这条记录的净值和份额
        await db.collection('transactions').doc(tx._id).update({
          data: { nav: currentNav, sharesChange: sharesToAdd, totalSharesAfter: totalShares }
        })
        break
      }
      case 'withdrawal': {
        // 转出：按当前净值赎回份额
        const sharesToSub = currentNav > 0 ? amount / currentNav : amount
        totalShares = Math.max(0, totalShares - sharesToSub)
        totalWithdrawal += amount
        if (marketValue > 0) {
          latestMarketValue = marketValue
          currentNav = totalShares > 0 ? marketValue / totalShares : 1.0000
        } else {
          latestMarketValue = totalShares * currentNav
        }
        await db.collection('transactions').doc(tx._id).update({
          data: { nav: currentNav, sharesChange: -sharesToSub, totalSharesAfter: totalShares }
        })
        break
      }
      case 'valuation': {
        // 仅估值：更新净值
        if (marketValue > 0 && totalShares > 0) {
          latestMarketValue = marketValue
          currentNav = marketValue / totalShares
        }
        await db.collection('transactions').doc(tx._id).update({
          data: { nav: currentNav, sharesChange: 0, totalSharesAfter: totalShares }
        })
        break
      }
    }
  }

  // 更新组合
  const daysSinceStart = transactions.length > 0
    ? Math.max(1, Math.floor((new Date() - new Date(transactions[0].date)) / (1000 * 60 * 60 * 24)))
    : 1
  const annualizedReturn = currentNav > 0
    ? Math.pow(currentNav, 365 / daysSinceStart) - 1
    : 0

  await db.collection('portfolios').doc(portfolioId).update({
    data: {
      currentNav: parseFloat(currentNav.toFixed(4)),
      totalShares: parseFloat(totalShares.toFixed(4)),
      latestMarketValue: parseFloat(latestMarketValue.toFixed(2)),
      totalDeposit: parseFloat(totalDeposit.toFixed(2)),
      totalWithdrawal: parseFloat(totalWithdrawal.toFixed(2)),
      currentBalance: parseFloat(latestMarketValue.toFixed(2)),
      updatedAt: new Date()
    }
  })

  return {
    data: {
      recalculated: true,
      currentNav: parseFloat(currentNav.toFixed(4)),
      totalShares: parseFloat(totalShares.toFixed(4)),
      latestMarketValue: parseFloat(latestMarketValue.toFixed(2)),
      totalDeposit: parseFloat(totalDeposit.toFixed(2)),
      totalWithdrawal: parseFloat(totalWithdrawal.toFixed(2)),
      annualizedReturn: parseFloat((annualizedReturn * 100).toFixed(2))
    }
  }
}
