// 云函数 - transaction（基金净值法流水记录）
const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()
const _ = db.command

exports.main = async (event, context) => {
  const { OPENID } = cloud.getWXContext()
  const { action } = event

  switch (action) {
    case 'add':
      return addOne(OPENID, event)
    case 'getList':
      return getList(OPENID, event)
    case 'delete':
      return remove(OPENID, event.transactionId, event.portfolioId)
    case 'batchAdd':
      return batchAdd(OPENID, event)
    case 'getCount':
      return getCount(OPENID, event)
    default:
      return { errCode: -1, errMsg: '未知 action' }
  }
}

// 添加一笔流水（转入/转出/仅估值）
async function addOne(openid, params) {
  const now = new Date()
  const { portfolioId, type, amount, marketValue, date, note } = params

  if (!portfolioId) throw new Error('缺少组合ID')
  if (!type || !['deposit', 'withdrawal', 'valuation'].includes(type))
    throw new Error('type 必须是 deposit / withdrawal / valuation')
  if (type !== 'valuation' && (!amount || isNaN(Number(amount)) || Number(amount) <= 0))
    throw new Error('转入/转出金额必须是正数')
  if (!date) throw new Error('缺少日期')

  // 获取当前组合信息
  const { data: portfolios } = await db.collection('portfolios')
    .where({ _id: portfolioId, userId: openid })
    .get()

  if (!portfolios || portfolios.length === 0) {
    throw new Error('组合不存在')
  }

  const portfolio = portfolios[0]
  let currentNav = portfolio.currentNav || 1.0000
  let totalShares = portfolio.totalShares || 0
  let totalDeposit = portfolio.totalDeposit || 0
  let totalWithdrawal = portfolio.totalWithdrawal || 0
  let latestMarketValue = portfolio.latestMarketValue || 0

  const inputAmount = type === 'valuation' ? 0 : Number(amount)
  let inputMarketValue = Number(marketValue) || 0

  // 计算默认市值：上次市值 ± 变动金额
  if (type === 'deposit' && inputMarketValue === 0) {
    inputMarketValue = latestMarketValue + inputAmount
  } else if (type === 'withdrawal' && inputMarketValue === 0) {
    inputMarketValue = latestMarketValue - inputAmount
  } else if (type === 'valuation' && inputMarketValue === 0) {
    inputMarketValue = latestMarketValue
  }

  // 净值和份额计算
  let sharesChange = 0
  let navAfter = currentNav

  switch (type) {
    case 'deposit': {
      // 转入：按当前净值买入份额
      sharesChange = currentNav > 0 ? inputAmount / currentNav : inputAmount
      totalShares += sharesChange
      totalDeposit += inputAmount
      // 用市值更新净值
      if (inputMarketValue > 0 && totalShares > 0) {
        navAfter = inputMarketValue / totalShares
        latestMarketValue = inputMarketValue
      } else {
        latestMarketValue = totalShares * navAfter
      }
      break
    }
    case 'withdrawal': {
      // 转出：按当前净值赎回份额
      sharesChange = currentNav > 0 ? -inputAmount / currentNav : -inputAmount
      totalShares = Math.max(0, totalShares + sharesChange)
      totalWithdrawal += inputAmount
      if (inputMarketValue > 0 && totalShares > 0) {
        navAfter = inputMarketValue / totalShares
        latestMarketValue = inputMarketValue
      } else if (totalShares === 0) {
        navAfter = 1.0000
        latestMarketValue = 0
      } else {
        latestMarketValue = totalShares * navAfter
      }
      break
    }
    case 'valuation': {
      // 仅估值：只更新净值
      sharesChange = 0
      if (inputMarketValue > 0) {
        if (totalShares > 0) {
          // 有份额：正常计算净值
          navAfter = inputMarketValue / totalShares
        } else {
          // 无份额（首次估值）：用市值初始化份额，净值基准为1.0
          totalShares = inputMarketValue
          navAfter = 1.0
        }
        latestMarketValue = inputMarketValue
      }
      break
    }
  }

  // 创建流水记录
  const transaction = {
    userId: openid,
    portfolioId,
    type,
    amount: inputAmount,
    marketValue: parseFloat(inputMarketValue.toFixed(2)),
    date,
    note: note || '',
    // 净值法字段
    nav: parseFloat(navAfter.toFixed(4)),
    sharesChange: parseFloat(sharesChange.toFixed(4)),
    totalSharesAfter: parseFloat(totalShares.toFixed(4)),
    createdAt: now
  }

  const { _id } = await db.collection('transactions').add({ data: transaction })

  // 更新组合统计
  await db.collection('portfolios').doc(portfolioId).update({
    data: {
      currentNav: parseFloat(navAfter.toFixed(4)),
      totalShares: parseFloat(totalShares.toFixed(4)),
      latestMarketValue: parseFloat(latestMarketValue.toFixed(2)),
      totalDeposit: parseFloat(totalDeposit.toFixed(2)),
      totalWithdrawal: parseFloat(totalWithdrawal.toFixed(2)),
      currentBalance: parseFloat(latestMarketValue.toFixed(2)),
      updatedAt: now
    }
  })

  return { data: { ...transaction, _id } }
}

// 批量添加流水（导入数据时使用）
async function batchAdd(openid, params) {
  const { portfolioId, transactions: txList } = params
  if (!portfolioId) throw new Error('缺少组合ID')
  if (!txList || !Array.isArray(txList) || txList.length === 0) {
    throw new Error('缺少流水数据')
  }

  const results = { success: 0, fail: 0, errors: [] }

  // 按日期排序后逐笔插入
  const sorted = [...txList].sort((a, b) => {
    if (a.date < b.date) return -1
    if (a.date > b.date) return 1
    return 0
  })

  for (let i = 0; i < sorted.length; i++) {
    try {
      const tx = sorted[i]
      // 将正负金额映射为 deposit/withdrawal
      let type = tx.type || 'deposit'
      let amount = Number(tx.amount) || 0
      if (amount < 0) {
        type = 'withdrawal'
        amount = Math.abs(amount)
      } else if (amount === 0 && type !== 'valuation') {
        type = 'valuation'
      }

      await addOne(openid, {
        portfolioId,
        type,
        amount,
        marketValue: Number(tx.marketValue) || 0,
        date: tx.date,
        note: tx.note || ''
      })
      results.success++
    } catch (e) {
      results.fail++
      results.errors.push({ row: i + 1, message: e.message })
    }
  }

  return { data: results }
}

// 获取流水列表
async function getList(openid, params) {
  const where = { userId: openid }
  if (params.portfolioId) where.portfolioId = params.portfolioId
  if (params.type) where.type = params.type

  const query = db.collection('transactions').where(where).orderBy('date', 'desc')
  const limit = params.limit || 100
  const { data } = await query.limit(limit).get()

  return { data }
}

// 获取流水总数
async function getCount(openid, params) {
  const where = { userId: openid }
  if (params.portfolioId) where.portfolioId = params.portfolioId

  const { total } = await db.collection('transactions').where(where).count()
  return { count: total }
}

// 删除流水，然后全量重算
async function remove(openid, transactionId, portfolioId) {
  // 查出要删的记录
  const { data } = await db.collection('transactions')
    .where({ _id: transactionId, userId: openid })
    .get()

  if (!data || data.length === 0) {
    return { errCode: 404, errMsg: '记录不存在' }
  }

  // 删除
  await db.collection('transactions').where({ _id: transactionId, userId: openid }).remove()

  // 全量重算该组合的净值
  if (portfolioId) {
    try {
      await cloud.callFunction({
        name: 'portfolio',
        data: { action: 'recalculate', portfolioId }
      })
    } catch (e) {
      console.error('重算净值失败', e)
    }
  }

  return { data: { deleted: true } }
}
