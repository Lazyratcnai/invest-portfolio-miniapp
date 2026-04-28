// 云函数 - user（用户管理）
const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()

exports.main = async (event, context) => {
  const { OPENID } = cloud.getWXContext()
  const { action } = event

  switch (action) {
    case 'login':
      return login(OPENID)
    case 'updateSettings':
      return updateSettings(OPENID, event.settings)
    default:
      return { errCode: -1, errMsg: '未知 action' }
  }
}

async function login(openid) {
  // 查找或创建用户
  const { data: users } = await db.collection('users')
    .where({ openid })
    .get()

  if (users.length > 0) {
    // 更新最后登录时间
    await db.collection('users').doc(users[0]._id).update({
      data: { lastLoginAt: new Date() }
    })
    return { openid, userInfo: users[0] }
  }

  // 新用户
  const newUser = {
    openid,
    nickname: '投资管家用户',
    avatar: '',
    settings: {
      theme: 'light',
      currency: 'CNY',
      defaultPortfolioId: ''
    },
    createdAt: new Date(),
    lastLoginAt: new Date()
  }

  await db.collection('users').add({ data: newUser })
  return { openid, userInfo: newUser }
}

async function updateSettings(openid, settings) {
  const { data: users } = await db.collection('users')
    .where({ openid })
    .get()

  if (users.length === 0) {
    return { errCode: -1, errMsg: '用户不存在' }
  }

  await db.collection('users').doc(users[0]._id).update({
    data: { settings }
  })

  return { data: { updated: true } }
}
