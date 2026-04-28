/**
 * metric-card 指标卡片组件
 *
 * Props:
 *   label: String    — 指标名称（如"累计收益率"）
 *   value: String    — 格式化后的值（如"+12.34%"）
 *   type: String     — 'up' | 'down' | 'neutral'（决定颜色）
 *   subtitle: String — 副标题（可选）
 */
Component({
  properties: {
    label: {
      type: String,
      value: '',
    },
    value: {
      type: String,
      value: '—',
    },
    type: {
      type: String,
      value: 'neutral',
    },
    subtitle: {
      type: String,
      value: '',
    },
  },
})
