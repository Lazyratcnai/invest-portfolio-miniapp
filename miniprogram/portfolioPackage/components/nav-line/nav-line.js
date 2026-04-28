/**
 * nav-line 净值走势图组件
 * 支持多线对比（指数叠加）
 *
 * Props:
 *   data: [{ date, nav, marketValue }]  — 净值历史
 *   timeRange: '1m' | '3m' | '1y' | 'all'
 *   height: Number (px，默认 180)
 *   emptyText: String
 *   compareLines: [{ name, color, series: [{ date, return_pct }] }] — 对比线
 */

const dpr = wx.getWindowInfo().pixelRatio

Component({
  properties: {
    data: {
      type: Array,
      value: [],
      observer: 'onDataChange',
    },
    timeRange: {
      type: String,
      value: 'all',
      observer: 'onDataChange',
    },
    height: {
      type: Number,
      value: 180,
    },
    emptyText: {
      type: String,
      value: '暂无净值数据',
    },
    compareLines: {
      type: Array,
      value: [],
      observer: 'onDataChange',
    },
  },

  data: {
    empty: true,
    tooltip: { visible: false, x: 0, y: 0, date: '', nav: '', marketValue: '', compareValues: [] },
    legendItems: [],
  },

  lifetimes: {
    attached() {
      this._canvasReady = false
    },
    ready() {
      this.initCanvas()
    },
    detached() {
      if (this._rafId) cancelAnimationFrame(this._rafId)
    },
  },

  methods: {
    initCanvas() {
      const query = this.createSelectorQuery()
      query.select('#navChart')
        .fields({ node: true, size: true })
        .exec((res) => {
          if (!res[0]) return
          const canvas = res[0].node
          const ctx = canvas.getContext('2d')
          const width = res[0].width
          const height = res[0].height

          canvas.width = width * dpr
          canvas.height = height * dpr
          ctx.scale(dpr, dpr)

          this._canvas = canvas
          this._ctx = ctx
          this._canvasWidth = width
          this._canvasHeight = height
          this._canvasReady = true

          this.draw()
        })
    },

    onDataChange() {
      if (this._canvasReady) {
        this.draw()
      }
    },

    getFilteredData() {
      let data = this.data.data || []
      const range = this.data.timeRange
      if (range === 'all' || data.length === 0) return data

      const now = new Date()
      let startDate = new Date()

      if (range === '1m') startDate.setMonth(now.getMonth() - 1)
      else if (range === '3m') startDate.setMonth(now.getMonth() - 3)
      else if (range === '1y') startDate.setFullYear(now.getFullYear() - 1)

      const startStr = startDate.toISOString().slice(0, 10)
      return data.filter(d => d.date >= startStr)
    },

    draw() {
      if (!this._canvasReady) return

      const ctx = this._ctx
      const W = this._canvasWidth
      const H = this._canvasHeight
      const data = this.getFilteredData()
      const compareLines = this.data.compareLines || []

      ctx.clearRect(0, 0, W, H)

      if (!data || data.length < 2) {
        this.setData({ empty: true })
        return
      }
      this.setData({ empty: false })

      // 保存绘图数据供触摸使用
      this._plotData = data
      this._plotCompareLines = compareLines

      // 绘图区域
      const padLeft = 4
      const padRight = 4
      const padTop = 16
      const padBottom = 20
      const chartW = W - padLeft - padRight
      const chartH = H - padTop - padBottom

      // 计算净值范围（主图）
      const navs = data.map(d => d.nav).filter(n => n !== null && n !== undefined)
      if (navs.length < 2) {
        this.setData({ empty: true })
        return
      }

      // 将主数据归一化为收益率 %（跟对比线统一量纲）
      const baseNav = data[0].nav
      const returnPcts = data.map(d => {
        if (d.nav === null || d.nav === undefined) return null
        return ((d.nav - baseNav) / baseNav * 100)
      })

      // 收集所有需要绘制的收益率数据来确定Y轴范围
      let allReturnPcts = returnPcts.filter(v => v !== null)

      // 对比线的收益率也纳入范围
      const filteredCompareLines = compareLines.map(line => {
        if (!line.series || line.series.length === 0) return null
        // 按日期范围过滤
        const range = this.data.timeRange
        let startDate = ''
        if (range !== 'all') {
          const now = new Date()
          const sd = new Date()
          if (range === '1m') sd.setMonth(now.getMonth() - 1)
          else if (range === '3m') sd.setMonth(now.getMonth() - 3)
          else if (range === '1y') sd.setFullYear(now.getFullYear() - 1)
          startDate = sd.toISOString().slice(0, 10).replace(/-/g, '')
        }
        const filtered = startDate
          ? line.series.filter(s => s.date >= startDate)
          : line.series
        return { ...line, filteredSeries: filtered }
      }).filter(Boolean)

      for (const line of filteredCompareLines) {
        for (const s of line.filteredSeries) {
          allReturnPcts.push(s.return_pct)
        }
      }

      let minPct = Math.min(...allReturnPcts)
      let maxPct = Math.max(...allReturnPcts)
      const pctRange = maxPct - minPct || 1
      minPct -= pctRange * 0.05
      maxPct += pctRange * 0.05

      // 坐标映射
      const xOf = (i, total) => padLeft + (i / Math.max(total - 1, 1)) * chartW
      const yOf = (pct) => padTop + (1 - (pct - minPct) / (maxPct - minPct)) * chartH

      // --- 零线 ---
      if (minPct < 0 && maxPct > 0) {
        const y0 = yOf(0)
        ctx.beginPath()
        ctx.setLineDash([4, 4])
        ctx.moveTo(padLeft, y0)
        ctx.lineTo(padLeft + chartW, y0)
        ctx.strokeStyle = 'rgba(168, 171, 179, 0.4)'
        ctx.lineWidth = 1
        ctx.stroke()
        ctx.setLineDash([])
      }

      // --- 主线：渐变填充 ---
      const gradient = ctx.createLinearGradient(0, padTop, 0, padTop + chartH)
      gradient.addColorStop(0, 'rgba(0, 201, 167, 0.25)')
      gradient.addColorStop(1, 'rgba(0, 201, 167, 0.02)')

      ctx.beginPath()
      let firstValidIdx = -1
      for (let i = 0; i < data.length; i++) {
        if (returnPcts[i] === null) continue
        if (firstValidIdx === -1) {
          ctx.moveTo(xOf(i, data.length), yOf(returnPcts[i]))
          firstValidIdx = i
        } else {
          ctx.lineTo(xOf(i, data.length), yOf(returnPcts[i]))
        }
      }
      // 闭合填充
      const lastValidIdx = returnPcts.map((v, i) => v !== null ? i : -1).filter(i => i >= 0).pop() || 0
      ctx.lineTo(xOf(lastValidIdx, data.length), padTop + chartH)
      ctx.lineTo(xOf(firstValidIdx, data.length), padTop + chartH)
      ctx.closePath()
      ctx.fillStyle = gradient
      ctx.fill()

      // --- 主线：折线 ---
      ctx.beginPath()
      let lastValidI = 0
      let started = false
      for (let i = 0; i < data.length; i++) {
        if (returnPcts[i] === null) continue
        if (!started) {
          ctx.moveTo(xOf(i, data.length), yOf(returnPcts[i]))
          started = true
        } else {
          ctx.lineTo(xOf(i, data.length), yOf(returnPcts[i]))
        }
        lastValidI = i
      }
      ctx.strokeStyle = '#00C9A7'
      ctx.lineWidth = 2
      ctx.lineJoin = 'round'
      ctx.lineCap = 'round'
      ctx.stroke()

      // --- 最新点标记 ---
      if (lastValidI > 0) {
        const lx = xOf(lastValidI, data.length)
        const ly = yOf(returnPcts[lastValidI])
        ctx.beginPath()
        ctx.arc(lx, ly, 5, 0, Math.PI * 2)
        ctx.fillStyle = 'rgba(0, 201, 167, 0.2)'
        ctx.fill()
        ctx.beginPath()
        ctx.arc(lx, ly, 2.5, 0, Math.PI * 2)
        ctx.fillStyle = '#00C9A7'
        ctx.fill()
      }

      // --- 对比线 ---
      for (const line of filteredCompareLines) {
        const s = line.filteredSeries
        if (!s || s.length < 2) continue

        ctx.beginPath()
        for (let i = 0; i < s.length; i++) {
          const x = xOf(i, data.length)  // 用主线长度映射X坐标，保证多线对齐
          const y = yOf(s[i].return_pct)
          if (i === 0) ctx.moveTo(x, y)
          else ctx.lineTo(x, y)
        }
        ctx.strokeStyle = line.color || '#4DA6FF'
        ctx.lineWidth = 1.5
        ctx.lineJoin = 'round'
        ctx.setLineDash([6, 3])
        ctx.stroke()
        ctx.setLineDash([])

        // 对比线末端点
        const lastS = s[s.length - 1]
        ctx.beginPath()
        ctx.arc(xOf(s.length - 1, data.length), yOf(lastS.return_pct), 3, 0, Math.PI * 2)
        ctx.fillStyle = line.color || '#4DA6FF'
        ctx.fill()
      }

      // --- Y轴标签 ---
      ctx.font = '10px sans-serif'
      ctx.fillStyle = '#A8ABB3'
      ctx.textAlign = 'left'
      ctx.fillText(maxPct.toFixed(1) + '%', padLeft + 2, padTop + 12)
      ctx.fillText(minPct.toFixed(1) + '%', padLeft + 2, padTop + chartH - 4)

      // --- X轴日期标签 ---
      ctx.textAlign = 'center'
      const labelCount = Math.min(4, data.length)
      const step = Math.floor(data.length / labelCount)
      for (let i = 0; i < labelCount; i++) {
        const idx = i * step
        if (idx < data.length) {
          const dateStr = data[idx].date.slice(5)
          ctx.fillText(dateStr, xOf(idx, data.length), padTop + chartH + 14)
        }
      }

      // --- 图例 ---
      const legendItems = [{ name: '组合', color: '#00C9A7' }]
      for (const line of filteredCompareLines) {
        legendItems.push({ name: line.name, color: line.color || '#4DA6FF' })
      }
      this.setData({ legendItems })
    },

    // ---- 触摸交互 ----
    onTouchStart(e) {
      this._showTooltip(e)
    },

    onTouchMove(e) {
      this._showTooltip(e)
    },

    onTouchEnd() {
      this.setData({ 'tooltip.visible': false })
    },

    _showTooltip(e) {
      const data = this._plotData
      if (!data || data.length < 2) return

      const touch = e.touches[0]
      const x = touch.x
      const W = this._canvasWidth
      const padLeft = 4
      const padRight = 4
      const chartW = W - padLeft - padRight

      const ratio = (x - padLeft) / chartW
      const idx = Math.round(ratio * (data.length - 1))
      if (idx < 0 || idx >= data.length) return

      const point = data[idx]
      if (!point || point.nav === null) return

      const baseNav = data[0].nav
      const returnPct = ((point.nav - baseNav) / baseNav * 100).toFixed(2)

      // 查找对比线在同一天的收益率
      const compareValues = []
      const compareLines = this._plotCompareLines || []
      const tradeDate = point.date.replace(/-/g, '')
      for (const line of compareLines) {
        if (!line.series) continue
        const found = line.series.find(s => s.date === tradeDate)
        if (found) {
          compareValues.push({ name: line.name, color: line.color, value: found.return_pct.toFixed(2) + '%' })
        }
      }

      this.setData({
        tooltip: {
          visible: true,
          x: touch.x,
          y: Math.max(30, touch.y - 60),
          date: point.date,
          nav: returnPct + '%',
          marketValue: point.marketValue ? point.marketValue.toFixed(2) : '',
          compareValues,
        },
      })
    },
  },
})
