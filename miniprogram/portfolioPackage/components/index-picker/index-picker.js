/**
 * index-picker 指数选择器组件
 *
 * Props:
 *   visible: Boolean    — 是否显示
 *   list: Array         — 可选指数列表 [{ ts_code, name }]
 *   selected: Array     — 已选指数 [{ ts_code, name }]
 *   maxSelect: Number   — 最多选择数（默认 3）
 *
 * Events:
 *   confirm → { selected: [...] }
 *   cancel  — 关闭
 */
Component({
  properties: {
    visible: {
      type: Boolean,
      value: false,
    },
    list: {
      type: Array,
      value: [],
    },
    selected: {
      type: Array,
      value: [],
    },
    maxSelect: {
      type: Number,
      value: 3,
    },
  },

  data: {
    innerSelected: [],
    displayList: [],
  },

  observers: {
    'visible': function (val) {
      if (val) {
        this.setData({ innerSelected: [...this.data.selected] })
        this.syncDisplayList()
      }
    },
    'list': function () {
      this.syncDisplayList()
    },
  },

  methods: {
    syncDisplayList() {
      const { list, innerSelected } = this.data
      const selectedCodes = new Set(innerSelected.map(i => i.ts_code))
      const displayList = list.map(item => ({
        ...item,
        checked: selectedCodes.has(item.ts_code),
      }))
      this.setData({ displayList })
    },

    onToggle(e) {
      const { code } = e.currentTarget.dataset
      const { innerSelected, list, maxSelect } = this.data
      const idx = list.find(i => i.ts_code === code)
      if (!idx) return

      const exists = innerSelected.find(i => i.ts_code === code)
      let newSelected
      if (exists) {
        newSelected = innerSelected.filter(i => i.ts_code !== code)
      } else {
        if (innerSelected.length >= maxSelect) {
          wx.showToast({ title: `最多选${maxSelect}个，请先取消一个`, icon: 'none' })
          return
        }
        newSelected = [...innerSelected, { ts_code: idx.ts_code, name: idx.name }]
      }
      this.setData({ innerSelected: newSelected })
      this.syncDisplayList()
    },

    onRemoveSelected(e) {
      const { code } = e.currentTarget.dataset
      const newSelected = this.data.innerSelected.filter(i => i.ts_code !== code)
      this.setData({ innerSelected: newSelected })
      this.syncDisplayList()
    },

    onClearAll() {
      this.setData({ innerSelected: [] })
      this.syncDisplayList()
    },

    onConfirm() {
      this.triggerEvent('confirm', { selected: this.data.innerSelected })
    },

    onCancel() {
      this.triggerEvent('cancel')
    },
  },
})
