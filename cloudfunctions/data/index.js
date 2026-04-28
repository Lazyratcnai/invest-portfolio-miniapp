// 云函数 - data（数据导入导出 - 升级支持JSON/CSV/Excel/备份）
const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()
const _ = db.command

exports.main = async (event, context) => {
  const { OPENID } = cloud.getWXContext()
  const { action } = event

  switch (action) {
    case 'exportData':
      return exportData(OPENID, event)
    case 'importData':
      return importData(OPENID, event)
    case 'createBackup':
      return createBackup(OPENID)
    case 'restoreBackup':
      return restoreBackup(OPENID, event.backupId)
    default:
      return { errCode: -1, errMsg: '未知 action' }
  }
}

// ========== 导出 ==========
async function exportData(openid, params) {
  const format = params.format || 'json'
  const scope = params.scope || 'all' // all / single / selected
  const now = new Date()
  const timestamp = now.toISOString().slice(0, 10).replace(/-/g, '')

  // 确定查询条件
  const where = { userId: openid }
  if (scope === 'single' && params.portfolioId) {
    where.portfolioId = params.portfolioId
  } else if (scope === 'selected' && params.portfolioIds) {
    where.portfolioId = _.in(params.portfolioIds)
  }

  // 收集数据
  const portfolioWhere = scope === 'single'
    ? { userId: openid, _id: params.portfolioId }
    : scope === 'selected'
      ? { userId: openid, _id: _.in(params.portfolioIds || []) }
      : { userId: openid }

  const [portfoliosRes, transactionsRes, snapshotsRes] = await Promise.all([
    db.collection('portfolios').where(portfolioWhere).get(),
    db.collection('transactions').where(where).orderBy('date', 'asc').get(),
    db.collection('holdings_snapshots').where(where).orderBy('date', 'desc').get()
  ])

  const exportObj = {
    exportDate: now.toISOString(),
    version: '2.0-nav',
    format,
    scope,
    portfolios: portfoliosRes.data,
    transactions: transactionsRes.data,
    holdings_snapshots: snapshotsRes.data
  }

  let exportContent = ''
  let fileName = ''
  let contentType = 'text/plain'

  if (format === 'json') {
    exportContent = JSON.stringify(exportObj, null, 2)
    fileName = `invest_export_${timestamp}.json`
    contentType = 'application/json'
  } else if (format === 'csv') {
    // CSV 导出 transactions（核心三列兼容用户Excel格式）
    const rows = exportObj.transactions.map(t => {
      const amount = t.type === 'withdrawal' ? -(t.amount || 0) : (t.amount || 0)
      return `${t.date},${amount},${t.marketValue || ''},${t.type},${t.note || ''}`
    })
    exportContent = '日期,金额,权益,类型,备注\n' + rows.join('\n')
    fileName = `invest_export_${timestamp}.csv`
    contentType = 'text/csv'
  } else if (format === 'excel') {
    // Excel 需要 xlsx 库，这里先返回 JSON 提示
    // 实际部署时需 npm install xlsx
    return { errCode: -1, errMsg: 'Excel导出需要安装xlsx依赖，请先在云函数目录运行 npm install xlsx' }
  }

  const cloudPath = `exports/${openid}/${fileName}`
  const uploadResult = await cloud.uploadFile({
    cloudPath,
    fileContent: Buffer.from(exportContent, 'utf-8')
  })

  return {
    data: {
      fileCloudId: uploadResult.fileID,
      fileName,
      fileSize: exportContent.length,
      contentType
    }
  }
}

// ========== 导入 ==========
async function importData(openid, params) {
  const { portfolioId, format, fileContent, mode, mapping } = params
  // mode: 'merge' 合并 / 'overwrite' 覆盖
  if (!portfolioId) throw new Error('缺少目标组合ID')
  if (!mode || !['merge', 'overwrite'].includes(mode)) {
    throw new Error('mode 必须是 merge 或 overwrite')
  }

  let transactions = []

  if (format === 'json') {
    const data = typeof fileContent === 'string' ? JSON.parse(fileContent) : fileContent
    if (data.transactions && Array.isArray(data.transactions)) {
      transactions = data.transactions.map(t => ({
        date: t.date,
        amount: t.type === 'withdrawal' ? -(t.amount || 0) : (t.amount || 0),
        marketValue: t.marketValue || t.currentBalance || 0,
        type: t.type,
        note: t.note || ''
      }))
    }
  } else if (format === 'csv' || format === 'excel') {
    // CSV 解析：按行分割，支持列映射
    const lines = fileContent.split(/\r?\n/).filter(l => l.trim())
    if (lines.length === 0) throw new Error('文件为空')

    // 第一行是列头？简单检测
    const firstLine = lines[0]
    const isHeader = /日期|date|金额|amount|权益|market/i.test(firstLine)
    const startIndex = isHeader ? 1 : 0

    // 默认列映射（如果用户没传）
    const colMap = mapping || { date: 1, amount: 2, marketValue: 3 }

    for (let i = startIndex; i < lines.length; i++) {
      const cols = lines[i].split(',')
      const dateCol = cols[(colMap.date || 1) - 1]
      const amountCol = cols[(colMap.amount || 2) - 1]
      const marketValueCol = cols[(colMap.marketValue || 3) - 1]

      if (!dateCol) continue

      let dateStr = dateCol.trim()
      // 尝试把 "1月9日" 转成 "2025-01-09" 格式（简化处理）
      if (/\d+月\d+日/.test(dateStr)) {
        dateStr = parseChineseDate(dateStr)
      } else if (/^\d{4}\d{2}\d{2}$/.test(dateStr)) {
        dateStr = dateStr.slice(0, 4) + '-' + dateStr.slice(4, 6) + '-' + dateStr.slice(6, 8)
      } else if (/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
        // already ok
      } else {
        // 尝试用Date解析
        const d = new Date(dateStr)
        if (!isNaN(d)) {
          dateStr = d.toISOString().slice(0, 10)
        }
      }

      const amount = parseFloat(amountCol) || 0
      const marketValue = parseFloat(marketValueCol) || 0

      transactions.push({
        date: dateStr,
        amount,
        marketValue: marketValue || (amount > 0 ? amount : 0),
        type: amount === 0 ? 'valuation' : (amount > 0 ? 'deposit' : 'withdrawal'),
        note: ''
      })
    }
  }

  if (transactions.length === 0) {
    return { data: { imported: 0, message: '未解析到有效数据' } }
  }

  // 覆盖模式：先删除该组合现有 transactions
  if (mode === 'overwrite') {
    // 查询所有已有记录并删除
    const { data: existing } = await db.collection('transactions')
      .where({ userId: openid, portfolioId })
      .get()
    if (existing.length > 0) {
      const batch = existing.map(e => e._id)
      // 批量删除（每次最多100条）
      for (let i = 0; i < batch.length; i += 100) {
        const chunk = batch.slice(i, i + 100)
        await Promise.all(chunk.map(id =>
          db.collection('transactions').doc(id).remove()
        ))
      }
    }
  }

  // 批量添加
  const batchData = transactions.map(t => ({
    userId: openid,
    portfolioId,
    type: t.type,
    amount: Math.abs(t.amount),
    marketValue: t.marketValue || Math.abs(t.amount),
    date: t.date,
    note: t.note || '',
    createdAt: new Date()
  }))

  // 使用 transaction 云函数的 batchAdd
  const result = await cloud.callFunction({
    name: 'transaction',
    data: { action: 'batchAdd', portfolioId, transactions: batchData }
  })

  return {
    data: {
      imported: result.result.data?.success || 0,
      failed: result.result.data?.fail || 0,
      errors: result.result.data?.errors || [],
      mode
    }
  }
}

// 把 "1月9日" 转成当前年 "2025-01-09"
function parseChineseDate(str) {
  const year = new Date().getFullYear()
  const m = str.match(/(\d+)月(\d+)日/)
  if (!m) return str
  const month = m[1].padStart(2, '0')
  const day = m[2].padStart(2, '0')
  return `${year}-${month}-${day}`
}

// ========== 备份与恢复 ==========
async function createBackup(openid) {
  const now = new Date()
  const [portfoliosRes, transactionsRes, snapshotsRes] = await Promise.all([
    db.collection('portfolios').where({ userId: openid }).get(),
    db.collection('transactions').where({ userId: openid }).get(),
    db.collection('holdings_snapshots').where({ userId: openid }).get()
  ])

  const backupData = {
    exportDate: now.toISOString(),
    version: '2.0-nav',
    type: 'full_backup',
    portfolios: portfoliosRes.data,
    transactions: transactionsRes.data,
    holdings_snapshots: snapshotsRes.data
  }

  const content = JSON.stringify(backupData)
  const timestamp = now.toISOString().slice(0, 10)
  const fileName = `backup_${timestamp}.json`
  const cloudPath = `backups/${openid}/${fileName}`

  const uploadResult = await cloud.uploadFile({
    cloudPath,
    fileContent: Buffer.from(content, 'utf-8')
  })

  await db.collection('data_backups').add({
    data: {
      userId: openid,
      type: 'manual',
      size: content.length,
      fileCloudId: uploadResult.fileID,
      snapshot: {
        portfolioCount: portfoliosRes.data.length,
        transactionCount: transactionsRes.data.length,
        snapshotCount: snapshotsRes.data.length
      },
      createdAt: now
    }
  })

  return {
    data: {
      fileCloudId: uploadResult.fileID,
      fileName,
      snapshot: {
        portfolioCount: portfoliosRes.data.length,
        transactionCount: transactionsRes.data.length,
        snapshotCount: snapshotsRes.data.length
      }
    }
  }
}

async function restoreBackup(openid, backupId) {
  // 从 data_backups 集合找到备份记录
  const { data: backups } = await db.collection('data_backups')
    .where({ _id: backupId, userId: openid })
    .get()

  if (backups.length === 0) {
    return { errCode: 404, errMsg: '备份不存在' }
  }

  const backup = backups[0]
  const { fileList } = await cloud.getTempFileURL({ fileList: [backup.fileCloudId] })
  if (!fileList || fileList.length === 0) {
    return { errCode: 500, errMsg: '无法获取备份文件' }
  }

  // 下载备份文件
  const https = require('https')
  const url = fileList[0].tempFileURL
  const content = await new Promise((resolve, reject) => {
    https.get(url, res => {
      let data = ''
      res.on('data', chunk => { data += chunk })
      res.on('end', () => resolve(data))
    }).on('error', reject)
  })

  const backupData = JSON.parse(content)

  // 恢复 portfolios
  if (backupData.portfolios) {
    for (const p of backupData.portfolios) {
      delete p._id
      p.userId = openid
      p.updatedAt = new Date()
      await db.collection('portfolios').add({ data: p })
    }
  }

  // 恢复 transactions
  if (backupData.transactions) {
    for (const t of backupData.transactions) {
      delete t._id
      t.userId = openid
      t.createdAt = new Date(t.createdAt)
      await db.collection('transactions').add({ data: t })
    }
  }

  // 恢复 holdings_snapshots
  if (backupData.holdings_snapshots) {
    for (const s of backupData.holdings_snapshots) {
      delete s._id
      s.userId = openid
      s.createdAt = new Date(s.createdAt)
      await db.collection('holdings_snapshots').add({ data: s })
    }
  }

  return { data: { restored: true, portfolioCount: backupData.portfolios?.length || 0 } }
}
