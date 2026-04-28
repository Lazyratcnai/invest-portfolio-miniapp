'use strict';

var https = require('https');
var zlib = require('zlib');

// 预置可选指数列表
var PRESET_INDICES = [
  { ts_code: '000300', name: '沪深300', market: '沪深', category: '大盘', secid: '1.000300' },
  { ts_code: '000001', name: '上证指数', market: '上海', category: '大盘', secid: '1.000001' },
  { ts_code: '399001', name: '深证成指', market: '深圳', category: '大盘', secid: '0.399001' },
  { ts_code: '399006', name: '创业板指', market: '深圳', category: '成长', secid: '0.399006' },
  { ts_code: '399005', name: '中小板指', market: '深圳', category: '中小盘', secid: '0.399005' },
  { ts_code: 'HSI',     name: '恒生指数', market: '香港', category: '港股', secid: '100.HSI' },
  { ts_code: 'HSTECH',  name: '恒生科技', market: '香港', category: '港股', secid: '100.HSTECH' },
];

// 指数线条颜色（对比图用）
var INDEX_COLORS = ['#FF6B6B', '#4DA6FF', '#FFB347', '#A78BFA', '#34D399'];

/**
 * HTTPS GET + gzip 自动解压
 */
function httpsGet(hostname, reqPath) {
  return new Promise(function (resolve, reject) {
    var options = {
      hostname: hostname,
      port: 443,
      path: reqPath,
      method: 'GET',
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
        'Accept': '*/*',
        'Accept-Encoding': 'gzip, deflate, identity',
        'Referer': 'https://quote.eastmoney.com/',
      },
    };

    var req = https.request(options, function (res) {
      if (res.statusCode !== 200) {
        var errBody = '';
        res.on('data', function (c) { errBody += c; });
        res.on('end', function () {
          reject(new Error('HTTP ' + res.statusCode + ': ' + errBody.slice(0, 200)));
        });
        return;
      }

      var stream = res;
      var encoding = res.headers['content-encoding'];
      if (encoding === 'gzip') {
        stream = res.pipe(zlib.createGunzip());
      } else if (encoding === 'deflate') {
        stream = res.pipe(zlib.createInflate());
      }

      var body = '';
      stream.on('data', function (chunk) { body += chunk; });
      stream.on('end', function () { resolve(body); });
      stream.on('error', function (e) { reject(new Error('解压失败: ' + e.message)); });
    });

    req.on('error', reject);
    req.setTimeout(10000, function () {
      req.destroy();
      reject(new Error('请求超时'));
    });
    req.end();
  });
}

/**
 * 获取K线 - 统一用 /api/qt/stock/kline/get
 * A股 fqt=1，全球指数 fqt=0
 */
function fetchKLine(secid, startDate, endDate, limit) {
  // 判断是否全球指数（secid 以 100. 开头）
  var isGlobal = secid && secid.indexOf('100.') === 0;
  var fqt = isGlobal ? '0' : '1';

  var path = '/api/qt/stock/kline/get?secid=' + secid +
    '&fields1=f1,f2,f3,f4,f5,f6' +
    '&fields2=f51,f52,f53,f54,f55,f56,f57' +
    '&klt=101&fqt=' + fqt +
    '&beg=' + startDate +
    '&end=' + endDate +
    '&lmt=' + (limit || 200) +
    '&ut=fa5fd1943c7b386f172d6893dbbd569';

  return httpsGet('push2his.eastmoney.com', path).then(function (body) {
    if (!body || body.trim().length === 0) throw new Error('K线API返回空');
    return JSON.parse(body);
  });
}

/**
 * 获取行情报价
 */
function fetchQuote(secids) {
  var path = '/api/qt/ulist.np/get?secids=' + secids.join(',') + '&fields=f2,f3,f4,f12,f14';
  return httpsGet('push2.eastmoney.com', path).then(function (body) {
    if (!body || body.trim().length === 0) throw new Error('行情API返回空');
    return JSON.parse(body);
  });
}

/**
 * 兼容新旧 ts_code 格式
 */
function findIndexByCode(ts_code) {
  if (!ts_code) return null;
  var idx = null;
  for (var i = 0; i < PRESET_INDICES.length; i++) {
    if (PRESET_INDICES[i].ts_code === ts_code) { idx = PRESET_INDICES[i]; break; }
  }
  if (idx) return idx;
  var base = ts_code.split('.')[0];
  for (var j = 0; j < PRESET_INDICES.length; j++) {
    if (PRESET_INDICES[j].ts_code === base) { idx = PRESET_INDICES[j]; break; }
  }
  return idx;
}

/**
 * 日期偏移
 */
function shiftDate(date, days) {
  var d = new Date(
    parseInt(date.slice(0, 4)),
    parseInt(date.slice(4, 6)) - 1,
    parseInt(date.slice(6, 8))
  );
  d.setDate(d.getDate() + days);
  var y = d.getFullYear();
  var m = String(d.getMonth() + 1).padStart(2, '0');
  var dd = String(d.getDate()).padStart(2, '0');
  return '' + y + m + dd;
}

/**
 * 找最近行
 */
function findNearestRow(data, target, mode) {
  var t = String(target);
  if (mode === 'lte') {
    var best = null;
    for (var i = 0; i < data.length; i++) {
      if (String(data[i].trade_date) <= t) best = data[i];
      else break;
    }
    return best;
  } else {
    for (var j = 0; j < data.length; j++) {
      if (String(data[j].trade_date) >= t) return data[j];
    }
    return data[data.length - 1];
  }
}

// ========== 业务函数 ==========

function getIndexList() {
  return Promise.resolve({ success: true, data: PRESET_INDICES });
}

function getIndexDaily(ts_code, start_date, end_date, limit) {
  var idx = findIndexByCode(ts_code);
  if (!idx) return Promise.resolve({ success: false, error: '未找到指数 ' + ts_code });

  var startDate = (start_date || '').replace(/-/g, '').slice(0, 8) || '19700101';
  var endDate = (end_date || '').replace(/-/g, '').slice(0, 8) || '20991231';
  limit = limit || 200;

  return fetchKLine(idx.secid, startDate, endDate, limit)
    .then(function (result) {
      if (!result || !result.data || !result.data.klines) {
        throw new Error('获取 ' + ts_code + ' 数据失败: code=' + (result && result.code) + ', msg=' + (result && result.message));
      }
      var rows = result.data.klines.map(function (line) {
        var p = line.split(',');
        return {
          trade_date: p[0].replace(/-/g, ''),
          open: parseFloat(p[1]),
          close: parseFloat(p[2]),
          high: parseFloat(p[3]),
          low: parseFloat(p[4]),
          vol: parseFloat(p[5]),
          amount: parseFloat(p[6]),
        };
      });
      return { success: true, data: rows };
    })
    .catch(function (err) {
      console.error('getIndexDaily error:', err.message);
      return { success: false, error: err.message };
    });
}

function getIndexReturn(ts_code, start_date, end_date) {
  if (!ts_code) return Promise.resolve({ success: false, error: '缺少指数代码' });
  if (!start_date || !end_date) return Promise.resolve({ success: false, error: '缺少日期参数' });

  var idx = findIndexByCode(ts_code);
  if (!idx) return Promise.resolve({ success: false, error: '未找到指数 ' + ts_code });

  var sd = String(start_date).replace(/-/g, '');
  var ed = String(end_date).replace(/-/g, '');
  var startDateWithMargin = shiftDate(sd, -30);
  var endDateWithMargin = shiftDate(ed, 30);

  return getIndexDaily(ts_code, startDateWithMargin, endDateWithMargin, 500)
    .then(function (res) {
      if (!res.success || !res.data || res.data.length === 0) {
        throw new Error('获取 ' + ts_code + ' 数据失败');
      }
      var allData = res.data;

      var startRow = findNearestRow(allData, sd, 'lte');
      var endRow = findNearestRow(allData, ed, 'gte');

      if (!startRow || !endRow) {
        throw new Error('未找到区间 [' + sd + ', ' + ed + '] 内的数据');
      }

      var startClose = startRow.close;
      var endClose = endRow.close;
      var pctChg = ((endClose - startClose) / startClose * 100).toFixed(2);

      return {
        success: true,
        data: {
          ts_code: ts_code,
          start_date: startRow.trade_date,
          end_date: endRow.trade_date,
          start_close: startClose,
          end_close: endClose,
          return_pct: parseFloat(pctChg),
          return_display: (pctChg > 0 ? '+' : '') + pctChg + '%',
        },
      };
    })
    .catch(function (err) {
      console.error('getIndexReturn error:', err.message);
      return { success: false, error: err.message };
    });
}

/**
 * 获取指数区间收益率序列（用于图形对比）
 * 返回按日归一化的收益率序列 [{ date, return_pct }]
 */
function getIndexReturnSeries(ts_code, start_date, end_date) {
  if (!ts_code || !start_date || !end_date) {
    return Promise.resolve({ success: false, error: '缺少参数' });
  }

  var idx = findIndexByCode(ts_code);
  if (!idx) return Promise.resolve({ success: false, error: '未找到指数 ' + ts_code });

  var sd = String(start_date).replace(/-/g, '');
  var ed = String(end_date).replace(/-/g, '');
  var startDateWithMargin = shiftDate(sd, -5);
  var endDateWithMargin = shiftDate(ed, 5);

  return getIndexDaily(ts_code, startDateWithMargin, endDateWithMargin, 800)
    .then(function (res) {
      if (!res.success || !res.data || res.data.length === 0) {
        throw new Error('获取 ' + ts_code + ' 数据失败');
      }
      var allData = res.data;

      // 找起点
      var startRow = findNearestRow(allData, sd, 'lte');
      if (!startRow) {
        throw new Error('未找到起始日数据');
      }

      var baseClose = startRow.close;
      if (!baseClose || baseClose === 0) {
        throw new Error('起始收盘价为0');
      }

      // 从起点开始，计算每日收益率
      var series = [];
      var started = false;
      for (var i = 0; i < allData.length; i++) {
        var row = allData[i];
        if (String(row.trade_date) >= String(startRow.trade_date)) {
          started = true;
        }
        if (started && row.close) {
          series.push({
            date: row.trade_date,
            return_pct: parseFloat(((row.close - baseClose) / baseClose * 100).toFixed(2)),
          });
        }
      }

      return {
        success: true,
        data: {
          ts_code: ts_code,
          name: idx.name,
          color: INDEX_COLORS[PRESET_INDICES.indexOf(idx) % INDEX_COLORS.length],
          series: series,
        },
      };
    })
    .catch(function (err) {
      console.error('getIndexReturnSeries error:', err.message);
      return { success: false, error: err.message };
    });
}

function getRealtime(ts_code) {
  var idx = findIndexByCode(ts_code);
  if (!idx) return Promise.resolve({ success: false, error: '未找到指数 ' + ts_code });

  return fetchQuote([idx.secid])
    .then(function (result) {
      if (!result || !result.data || !result.data.diff || result.data.diff.length === 0) {
        return { success: true, data: { ts_code: ts_code, message: '今日无数据' } };
      }
      var item = result.data.diff[0];
      return {
        success: true,
        data: {
          ts_code: ts_code,
          name: item.f14,
          close: item.f2,
          pct_chg: item.f3,
        },
      };
    })
    .catch(function (err) {
      return { success: false, error: err.message };
    });
}

// ========== 云函数入口 ==========

exports.main = function (event, context) {
  var action = event.action;

  if (action === 'getIndexList') {
    return getIndexList();
  }
  if (action === 'getIndexDaily') {
    return getIndexDaily(event.ts_code, event.start_date, event.end_date, event.limit);
  }
  if (action === 'getIndexReturn') {
    return getIndexReturn(event.ts_code, event.start_date, event.end_date);
  }
  if (action === 'getIndexReturnSeries') {
    return getIndexReturnSeries(event.ts_code, event.start_date, event.end_date);
  }
  if (action === 'getRealtime') {
    return getRealtime(event.ts_code);
  }

  return { success: false, error: '未知 action: ' + action };
};
