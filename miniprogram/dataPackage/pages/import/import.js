Page({
  data: {
    step: 1, // 1=选择文件, 2=列映射, 3=预览确认
    fileContent: '',
    fileName: '',
    format: '', // json, csv, excel
    portfolios: [],
    selectedPortfolioIndex: 0,
    mode: 'merge', // merge, overwrite
    mapping: { date: 1, amount: 2, marketValue: 3 },
    previewRows: [],
    importResult: null,
    importing: false,
  },

  onLoad() {
    this.loadPortfolios()
  },

  async loadPortfolios() {
    try {
      const res = await wx.cloud.callFunction({
        name: 'portfolio',
        data: { action: 'getList' }
      })
      const portfolios = res.result?.data || []
      this.setData({ portfolios })
    } catch (e) {
      console.error('加载组合失败', e)
    }
  },

  // 选择文件
  chooseFile() {
    wx.chooseMessageFile({
      count: 1,
      type: 'file',
      success: (res) => {
        const file = res.tempFiles[0]
        const ext = file.name.split('.').pop().toLowerCase()
        let format = ''
        if (ext === 'json') format = 'json'
        else if (ext === 'csv') format = 'csv'
        else if (ext === 'xlsx' || ext === 'xls') format = 'excel'
        else {
          wx.showToast({ title: '不支持该格式', icon: 'none' })
          return
        }

        const fs = wx.getFileSystemManager()
        fs.readFile({
          filePath: file.path,
          encoding: 'utf-8',
          success: (readRes) => {
            this.setData({
              fileContent: readRes.data,
              fileName: file.name,
              format,
            })
            if (format === 'json') {
              this.goToStep3()
            } else {
              this.parsePreview()
              this.setData({ step: 2 })
            }
          },
          fail: () => {
            wx.showToast({ title: '读取文件失败', icon: 'none' })
          }
        })
      }
    })
  },

  // CSV/Excel 解析预览
  parsePreview() {
    const lines = this.data.fileContent.split(/\r?\n/).filter(l => l.trim())
    if (lines.length === 0) return

    const isHeader = /日期|date|金额|amount|权益|market/i.test(lines[0])
    const startIndex = isHeader ? 1 : 0
    const { mapping } = this.data

    const previewRows = []
    for (let i = startIndex; i < Math.min(startIndex + 5, lines.length); i++) {
      const cols = lines[i].split(',')
      previewRows.push({
        date: cols[(mapping.date || 1) - 1]?.trim() || '',
        amount: cols[(mapping.amount || 2) - 1]?.trim() || '',
        marketValue: cols[(mapping.marketValue || 3) - 1]?.trim() || '',
      })
    }
    this.setData({ previewRows })
  },

  onMappingChange(e) {
    const { field } = e.currentTarget.dataset
    const val = parseInt(e.detail.value) + 1
    this.setData({
      [`mapping.${field}`]: val
    })
    this.parsePreview()
  },

  onPortfolioChange(e) {
    this.setData({ selectedPortfolioIndex: parseInt(e.detail.value) })
  },

  onModeChange(e) {
    this.setData({ mode: e.detail.value })
  },

  goToStep3() {
    this.setData({ step: 3 })
  },

  // 执行导入
  async executeImport() {
    const { portfolios, selectedPortfolioIndex, format, fileContent, mode, mapping } = this.data
    if (portfolios.length === 0) {
      wx.showToast({ title: '请先创建组合', icon: 'none' })
      return
    }
    const portfolioId = portfolios[selectedPortfolioIndex]._id

    this.setData({ importing: true })
    wx.showLoading({ title: '导入中...', mask: true })

    try {
      const res = await wx.cloud.callFunction({
        name: 'data',
        data: {
          action: 'importData',
          portfolioId,
          format,
          fileContent,
          mode,
          mapping: format !== 'json' ? mapping : undefined,
        }
      })

      wx.hideLoading()
      this.setData({
        importing: false,
        importResult: res.result?.data || { imported: 0, failed: 0 },
        step: 4,
      })
    } catch (e) {
      wx.hideLoading()
      this.setData({ importing: false })
      wx.showToast({ title: e.message || '导入失败', icon: 'none' })
    }
  },

  goBackHome() {
    wx.switchTab({ url: '/pages/index/index' })
  },

  goBack() {
    wx.navigateBack()
  },
})
