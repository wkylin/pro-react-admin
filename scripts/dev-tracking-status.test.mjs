import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import test from 'node:test'
import {
  createTrackingStatusMiddleware,
  resolveDevApiTarget,
  resolveTrackingApiTarget,
} from '../build/dev-tracking-status.js'

function invoke(middleware, url) {
  let nextCalled = false
  return new Promise((resolve) => {
    const response = {
      statusCode: 0,
      headers: {},
      setHeader(name, value) {
        this.headers[name.toLowerCase()] = value
      },
      end(body) {
        resolve({ statusCode: this.statusCode, headers: this.headers, body })
      },
    }
    middleware({ url }, response, () => {
      nextCalled = true
      resolve({ next: true })
    }).finally(() => {
      if (nextCalled) resolve({ next: true })
    })
  })
}

test('tracking status target follows port and explicit overrides', () => {
  assert.equal(resolveDevApiTarget({}), 'http://127.0.0.1:5200')
  assert.equal(resolveDevApiTarget({ TRACKING_API_PORT: '5279' }), 'http://127.0.0.1:5279')
  assert.equal(
    resolveTrackingApiTarget({ TRACKING_API_PORT: '5279', TRACKING_API_TARGET: 'http://127.0.0.1:9010' }),
    'http://127.0.0.1:9010'
  )
})

test('tracking status middleware reports unavailable without an API and passes other paths through', async () => {
  const middleware = createTrackingStatusMiddleware({ TRACKING_API_TARGET: 'http://127.0.0.1:1' })
  const result = await invoke(middleware, '/__pra/tracking-status')
  assert.equal(result.statusCode, 200)
  assert.equal(result.headers['cache-control'], 'no-store')
  assert.deepEqual(JSON.parse(result.body), { available: false })
  assert.deepEqual(await invoke(middleware, '/api/tracking/collect'), { next: true })
})

test('tracking status middleware reports available when the API accepts connections', async (t) => {
  const server = createServer((_request, response) => response.end('ok'))
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  t.after(() => new Promise((resolve) => server.close(resolve)))
  const middleware = createTrackingStatusMiddleware({
    TRACKING_API_TARGET: `http://127.0.0.1:${server.address().port}`,
  })
  const result = await invoke(middleware, '/__pra/tracking-status?probe=1')
  assert.equal(result.statusCode, 200)
  assert.deepEqual(JSON.parse(result.body), { available: true })
})
