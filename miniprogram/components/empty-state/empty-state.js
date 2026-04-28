/**
 * 空状态组件
 * 统一各页面的无数据展示
 */

Component({
  properties: {
    icon: { type: String, value: '📋' },
    title: { type: String, value: '暂无数据' },
    description: { type: String, value: '' },
    actionText: { type: String, value: '' },
  },

  methods: {
    onAction() {
      this.triggerEvent('action')
    },
  },
})
