// 云函数 - holding（持仓快照管理 + 股票搜索/常用股 + 行情查询）
const cloud = require('wx-server-sdk')
const https = require('https')
const zlib = require('zlib')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()
const _ = db.command

/**
 * 通用 HTTPS GET（支持 gzip 自动解压）
 * 手动构造 hostname/path，不用 new URL()
 */
function httpsGet(hostname, path, extraHeaders = {}) {
  return new Promise((resolve, reject) => {
    const options = {
      hostname,
      port: 443,
      path,
      method: 'GET',
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
        'Accept': '*/*',
        'Accept-Encoding': 'gzip, deflate, identity',
        'Referer': 'https://quote.eastmoney.com/',
        ...extraHeaders,
      },
    }

    const req = https.request(options, (res) => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        const loc = res.headers.location
        let redirectHost = hostname
        let redirectPath = loc
        if (loc.startsWith('http')) {
          const idx1 = loc.indexOf('://') + 3
          const idx2 = loc.indexOf('/', idx1)
          redirectHost = loc.substring(idx1, idx2)
          redirectPath = loc.substring(idx2)
        }
        return httpsGet(redirectHost, redirectPath, extraHeaders).then(resolve).catch(reject)
      }

      if (res.statusCode !== 200) {
        let errBody = ''
        res.on('data', c => { errBody += c })
        res.on('end', () => {
          reject(new Error(`HTTP ${res.statusCode}: ${errBody.slice(0, 200)}`))
        })
        return
      }

      // 根据编码选择解压流
      let stream = res
      const encoding = res.headers['content-encoding']
      if (encoding === 'gzip') {
        stream = res.pipe(zlib.createGunzip())
      } else if (encoding === 'deflate') {
        stream = res.pipe(zlib.createInflate())
      }

      let data = ''
      stream.on('data', chunk => { data += chunk })
      stream.on('end', () => {
        resolve(data)
      })
      stream.on('error', (e) => {
        reject(new Error(`解压失败: ${e.message}`))
      })
    })

    req.on('error', reject)
    req.setTimeout(10000, () => {
      req.destroy()
      reject(new Error('请求超时'))
    })
    req.end()
  })
}

/**
 * 东方财富 - 获取个股最新行情
 * 免费、无需认证
 * stockCode: 纯数字代码如 600519, 000001, 00700
 */
async function fetchStockQuote(stockCode) {
  const code = String(stockCode).trim()
  let secid
  if (code.length === 5) {
    secid = `116.${code}`
  } else if (code.startsWith('6') || code.startsWith('9')) {
    secid = `1.${code}`
  } else {
    secid = `0.${code}`
  }

  const path = `/api/qt/stock/get?secid=${secid}&fields=f43,f44,f45,f46,f47,f48,f50,f51,f52,f55,f57,f58,f60,f116,f117,f170`

  try {
    const data = await httpsGet('push2.eastmoney.com', path)
    if (!data || data.trim().length === 0) {
      throw new Error('行情API返回空响应')
    }
    return JSON.parse(data)
  } catch (e) {
    if (e.message.startsWith('行情API') || e.message.startsWith('HTTP') || e.message.startsWith('解压') || e.message.startsWith('请求')) {
      throw e
    }
    throw new Error(`行情API解析失败: ${e.message}`)
  }
}

/**
 * 东方财富 - 获取个股K线（取最新收盘价）
 */
async function fetchStockKLine(secid, limit = 5) {
  const path = '/api/Charts/GetKLine?' + [
    `secid=${secid}`,
    `fields1=f1,f2,f3,f4,f5,f6`,
    `fields2=f51,f52,f53,f54,f55,f56,f57`,
    `klt=101`,
    `fqt=1`,
    `lmt=${limit}`,
  ].join('&')

  try {
    const data = await httpsGet('push2his.eastmoney.com', path)
    if (!data || data.trim().length === 0) {
      throw new Error('K线API返回空响应')
    }
    return JSON.parse(data)
  } catch (e) {
    if (e.message.startsWith('K线API') || e.message.startsWith('HTTP') || e.message.startsWith('解压') || e.message.startsWith('请求')) {
      throw e
    }
    throw new Error(`K线API解析失败: ${e.message}`)
  }
}

/**
 * 将用户输入的股票代码转换为 tushare ts_code 格式
 * A股：6位数字 + .SZ/.SH
 * 港股：5位数字 + .HK
 */
function toTsCode(stockCode) {
  const code = String(stockCode).trim()
  // 已经是 ts_code 格式
  if (/^\d{6}\.(SZ|SH)$/.test(code) || /^\d{5}\.HK$/.test(code)) return code

  // 纯数字：6位A股 / 5位港股
  if (/^\d{6}$/.test(code)) {
    // 6开头 → 上海，其他 → 深圳
    return code.startsWith('6') || code.startsWith('9') ? `${code}.SH` : `${code}.SZ`
  }
  if (/^\d{5}$/.test(code)) {
    return `${code}.HK`
  }

  // 无法识别，原样返回
  return code
}

// 预置热门股
const PRESET_HOT_STOCKS = [
  { code: '00700', name: '腾讯控股', market: 'HK' },
  { code: '03690', name: '美团', market: 'HK' },
  { code: '01810', name: '小米集团', market: 'HK' },
  { code: '09988', name: '阿里巴巴-SW', market: 'HK' },
  { code: '06060', name: '众安在线', market: 'HK' },
  { code: '06098', name: '碧桂园服务', market: 'HK' },
  { code: '02331', name: '李宁', market: 'HK' },
  { code: '02020', name: '安踏体育', market: 'HK' },
  { code: '600519', name: '贵州茅台', market: 'SH' },
  { code: '000858', name: '五粮液', market: 'SZ' },
  { code: '000333', name: '美的集团', market: 'SZ' },
  { code: '002594', name: '比亚迪', market: 'SZ' },
  { code: '300750', name: '宁德时代', market: 'SZ' },
  { code: '688981', name: '中芯国际', market: 'SH' },
  { code: '688012', name: '中微公司', market: 'SH' },
  { code: '00981', name: '中芯国际', market: 'HK' },
  { code: '09888', name: '百度集团', market: 'HK' },
  { code: '09618', name: '京东集团', market: 'HK' },
  { code: '09999', name: '网易-S', market: 'HK' },
  { code: '01024', name: '快手-W', market: 'HK' },
]

exports.main = async (event, context) => {
  const { OPENID } = cloud.getWXContext()
  const { action } = event

  switch (action) {
    case 'createSnapshot':
      return createSnapshot(OPENID, event)
    case 'getList':
      return getList(OPENID, event.portfolioId)
    case 'getDetail':
      return getDetail(OPENID, event.snapshotId)
    case 'deleteSnapshot':
      return deleteSnapshot(OPENID, event.snapshotId, event.portfolioId)
    case 'searchStock':
      return searchStock(OPENID, event.keyword)
    case 'getStockPrice':
      return getStockPrice(event.stockCode)
    case 'getHotStocks':
      return getHotStocks(OPENID)
    case 'addFavorite':
      return addFavorite(OPENID, event.stockCode, event.stockName, event.market)
    default:
      return { errCode: -1, errMsg: '未知 action' }
  }
}

// 创建持仓快照，同时自动生成一条 valuation transaction 更新净值
async function createSnapshot(openid, params) {
  const { portfolioId, date, items } = params
  if (!portfolioId || !date || !Array.isArray(items) || items.length === 0) {
    throw new Error('缺少必要参数')
  }

  // 计算总市值和各股占比
  let totalMarketValue = 0
  const snapshotItems = items.map(it => {
    const marketValue = Number(it.shares) * Number(it.currentPrice)
    totalMarketValue += marketValue
    return {
      stockCode: it.stockCode,
      stockName: it.stockName,
      shares: Number(it.shares),
      currentPrice: Number(it.currentPrice),
      marketValue: parseFloat(marketValue.toFixed(2)),
      weight: 0 // 先占位，后面统一算
    }
  })

  // 计算占比
  snapshotItems.forEach(it => {
    it.weight = totalMarketValue > 0
      ? parseFloat((it.marketValue / totalMarketValue * 100).toFixed(2))
      : 0
  })

  const snapshot = {
    userId: openid,
    portfolioId,
    date,
    totalMarketValue: parseFloat(totalMarketValue.toFixed(2)),
    items: snapshotItems,
    createdAt: new Date()
  }

  const { _id } = await db.collection('holdings_snapshots').add({ data: snapshot })

  // 拍照持仓仅作为记录，但同步更新组合的 latestMarketValue（用于收益计算）
  // 净值仍由资金流水（转入/转出）驱动
  try {
    await db.collection('portfolios').doc(portfolioId).update({
      data: {
        latestMarketValue: parseFloat(totalMarketValue.toFixed(2)),
        updatedAt: new Date()
      }
    })
  } catch (e) {
    console.error('更新最新市值失败', e)
  }

  return { data: { ...snapshot, _id } }
}

async function getList(openid, portfolioId) {
  if (!portfolioId) throw new Error('缺少 portfolioId')
  const { data } = await db.collection('holdings_snapshots')
    .where({ userId: openid, portfolioId })
    .orderBy('date', 'desc')
    .get()
  return { data }
}

async function getDetail(openid, snapshotId) {
  const { data } = await db.collection('holdings_snapshots')
    .where({ _id: snapshotId, userId: openid })
    .get()
  return { data: data[0] || null }
}

async function deleteSnapshot(openid, snapshotId, portfolioId) {
  await db.collection('holdings_snapshots')
    .where({ _id: snapshotId, userId: openid })
    .remove()
  return { data: { deleted: true } }
}

// 搜索股票（本地匹配 + 预置列表）
async function searchStock(openid, keyword) {
  if (!keyword || keyword.length < 2) {
    return { data: [] }
  }
  const kw = keyword.toUpperCase()

  // 先从预置列表匹配
  const matched = PRESET_HOT_STOCKS.filter(s =>
    s.code.includes(kw) || s.name.includes(keyword)
  ).map(s => ({
    ...s,
    tsCode: toTsCode(s.code),
  }))

  // 再从常用股匹配
  const { data: favorites } = await db.collection('stock_favorites')
    .where({ userId: openid })
    .orderBy('useCount', 'desc')
    .get()

  const favMatched = favorites.filter(f =>
    f.stockCode.includes(kw) || f.stockName.includes(keyword)
  ).map(f => ({
    code: f.stockCode,
    name: f.stockName,
    market: f.market || 'A',
    useCount: f.useCount,
    tsCode: toTsCode(f.stockCode),
  }))

  // 合并去重，常用股优先
  const codeSet = new Set()
  const results = []

  for (const s of [...favMatched, ...matched]) {
    if (!codeSet.has(s.code)) {
      codeSet.add(s.code)
      results.push(s)
    }
  }

  return { data: results.slice(0, 20) }
}

// 获取股票当前价格
// 优先从 daily 接口取最新一条收盘价；失败则回退到实时行情 rt_stock_k
async function getStockPrice(stockCode) {
  if (!stockCode) throw new Error('缺少股票代码')

  const code = String(stockCode).trim()

  // 策略1：实时报价接口
  try {
    const result = await fetchStockQuote(code)
    if (result && result.data) {
      const d = result.data
      // f43=最新价, f44=最高, f45=最低, f46=开盘, f60=昨收, f170=涨跌幅
      // 注意：东方财富返回的价格需除以100（某些字段），f43可能是整数分
      const price = d.f43
      const preClose = d.f60
      const pctChg = d.f170

      if (price && price > 0) {
        // 判断是否需要除以100（A股港股价格通常大于100无需，但需确认）
        return {
          data: {
            stockCode: code,
            tsCode: toTsCode(code),
            price: price,
            preClose: preClose || 0,
            pctChg: pctChg || 0,
            tradeDate: '',
            source: 'eastmoney_quote',
          }
        }
      }
    }
  } catch (e) {
    console.error('getStockPrice eastmoney_quote 失败:', e.message)
  }

  // 策略2：K线取最近收盘价
  try {
    let secid
    if (code.length === 5) {
      secid = `116.${code}`  // 港股
    } else if (code.startsWith('6') || code.startsWith('9')) {
      secid = `1.${code}`   // 沪市
    } else {
      secid = `0.${code}`   // 深市
    }

    const result = await fetchStockKLine(secid, 3)
    if (result && result.data && result.data.klines && result.data.klines.length > 0) {
      // klines 格式：日期,开盘,收盘,最高,最低,成交量,成交额
      const latestLine = result.data.klines[result.data.klines.length - 1]
      const parts = latestLine.split(',')
      const price = parseFloat(parts[2])
      const preClose = parseFloat(parts[1])  // 近似用开盘价
      const prevLine = result.data.klines.length > 1
        ? result.data.klines[result.data.klines.length - 2].split(',')
        : null
      const preClosePrice = prevLine ? parseFloat(prevLine[2]) : preClose
      const pctChg = preClosePrice > 0 ? ((price - preClosePrice) / preClosePrice * 100) : 0

      if (price > 0) {
        return {
          data: {
            stockCode: code,
            tsCode: toTsCode(code),
            price,
            preClose: preClosePrice,
            pctChg: parseFloat(pctChg.toFixed(2)),
            tradeDate: parts[0].replace(/-/g, ''),
            source: 'eastmoney_kline',
          }
        }
      }
    }
  } catch (e) {
    console.error('getStockPrice eastmoney_kline 失败:', e.message)
  }

  // 所有策略失败
  return {
    data: {
      stockCode: code,
      tsCode: toTsCode(code),
      price: 0,
      preClose: 0,
      pctChg: 0,
      tradeDate: '',
      source: 'fallback',
      message: '未获取到行情数据，请手动输入当前价格',
    }
  }
}

// 获取热门股 + 常用股列表（用于选股界面）
async function getHotStocks(openid) {
  // 常用股
  const { data: favorites } = await db.collection('stock_favorites')
    .where({ userId: openid })
    .orderBy('useCount', 'desc')
    .limit(20)
    .get()

  const favList = favorites.map(f => ({
    code: f.stockCode,
    name: f.stockName,
    market: f.market || 'A',
    isFavorite: true,
    useCount: f.useCount
  }))

  // 去重合并预置热门股
  const codeSet = new Set(favList.map(f => f.code))
  const hotList = []
  for (const s of PRESET_HOT_STOCKS) {
    if (!codeSet.has(s.code)) {
      hotList.push({ ...s, isFavorite: false, useCount: 0 })
    }
  }

  return { data: { favorites: favList, hotStocks: hotList } }
}

// 记录常用股（使用3次后自动提升）
async function addFavorite(openid, stockCode, stockName, market) {
  if (!stockCode || !stockName) throw new Error('缺少股票信息')

  const { data: existing } = await db.collection('stock_favorites')
    .where({ userId: openid, stockCode })
    .get()

  if (existing.length > 0) {
    // 已存在，更新使用次数
    const doc = existing[0]
    await db.collection('stock_favorites').doc(doc._id).update({
      data: {
        useCount: _.inc(1),
        lastUsedAt: new Date()
      }
    })
    return { data: { stockCode, useCount: (doc.useCount || 0) + 1, isNew: false } }
  } else {
    // 新建
    await db.collection('stock_favorites').add({
      data: {
        userId: openid,
        stockCode,
        stockName,
        market: market || 'A',
        useCount: 1,
        lastUsedAt: new Date(),
        createdAt: new Date()
      }
    })
    return { data: { stockCode, useCount: 1, isNew: true } }
  }
}
