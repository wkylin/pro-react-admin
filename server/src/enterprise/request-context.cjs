const { AsyncLocalStorage } = require('node:async_hooks')

const enterpriseRequestContext = new AsyncLocalStorage()

function currentRequestContext() {
  return enterpriseRequestContext.getStore() || {}
}

module.exports = { enterpriseRequestContext, currentRequestContext }
