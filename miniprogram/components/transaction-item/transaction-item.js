/**
 * 交易流水项组件
 * 使用 WXS 格式化，无需 observers 预格式化
 */

const { formatDate } = require('../../utils/date')

Component({
  properties: {
    item: { type: Object, value: {} },
  },

  observers: {
    'item._id, item.date'(id, date) {
      if (!id) return
      // 只做日期格式化（WXS 无法调用 JS 模块的 formatDate）
      this.setData({
        dateStr: formatDate(date),
      })
    },
  },

  methods: {
    onTap() {
      this.triggerEvent('tap', { item: this.data.item })
    },
    onLongPress() {
      this.triggerEvent('longpress', { item: this.data.item })
    },
    onDelete(e) {
      console.log('[transaction-item] delete tapped, item:', this.data.item)
      this.triggerEvent('itemDelete', { item: this.data.item })
    },
  },
})
