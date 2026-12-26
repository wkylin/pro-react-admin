import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { once } from 'node:events'
import { test } from 'node:test'
import WebSocket from 'ws'
import events from './events.cjs'

const { createEnterpriseEvents } = events

test('resource events revalidate once per client while enforcing permissions and revocation', async (t) => {
  const calls = new Map()
  const revoked = new Set()
  const failPermission = new Set()
  const service = {
    authenticateSession(sessionHash, tenantId, principalId) {
      calls.set(sessionHash, (calls.get(sessionHash) || 0) + 1)
      if (revoked.has(sessionHash)) throw new Error('session_revoked')
      return { sessionHash, tenantId, principalId, role: { permissions: [] } }
    },
    canReadEvent(principal, resource) {
      if (failPermission.has(principal.sessionHash)) throw new Error('permission_check_failed')
      return principal.sessionHash === 'allowed' && resource === 'users'
    },
  }
  const stream = createEnterpriseEvents(service)
  const server = createServer()
  stream.attach(server)
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  const sockets = []
  t.after(async () => {
    for (const socket of sockets) socket.terminate()
    stream.close()
    await new Promise((resolve) => server.close(resolve))
  })

  async function connect(sessionHash, tenantId, lastEventId) {
    const ticket = stream.issueTicket({ sessionHash, tenantId, principalId: sessionHash })
    const socket = new WebSocket(`ws://127.0.0.1:${server.address().port}/api/events`, 'pro-admin-events-v1')
    sockets.push(socket)
    const messages = []
    const ready = new Promise((resolve, reject) => {
      socket.on('message', (data) => {
        const message = JSON.parse(data.toString())
        messages.push(message)
        if (message.type === 'ready') resolve()
      })
      socket.once('error', reject)
    })
    await once(socket, 'open')
    socket.send(JSON.stringify({ type: 'authenticate', ticket: ticket.ticket, lastEventId }))
    await ready
    return { socket, messages }
  }

  const allowed = await connect('allowed', 'tenant-a')
  const denied = await connect('denied', 'tenant-a')
  const other = await connect('other', 'tenant-b')
  calls.clear()
  const delivered = once(allowed.socket, 'message')
  stream.publish('tenant-a', 'users')
  assert.deepEqual(Object.fromEntries(calls), { allowed: 1, denied: 1, other: 1 })
  assert.equal(JSON.parse((await delivered)[0].toString()).resource, 'users')
  assert.equal(denied.messages.filter((message) => message.type === 'resource.invalidate').length, 0)
  assert.equal(other.messages.filter((message) => message.type === 'resource.invalidate').length, 0)

  const cursor = stream.hub.currentId('tenant-a')
  stream.publish('tenant-a', 'roles')
  stream.publish('tenant-a', 'users')
  calls.clear()
  const replay = await connect('replay', 'tenant-a', cursor)
  assert.equal(calls.get('replay'), 3, 'one connection check and one check per replayed event')
  assert.equal(replay.messages.filter((message) => message.type === 'resource.invalidate').length, 0)

  failPermission.add('allowed')
  calls.clear()
  stream.publish('tenant-a', 'users')
  assert.equal(calls.get('allowed'), 2, 'permission errors retain the session recheck')
  assert.equal(allowed.socket.readyState, WebSocket.OPEN)
  failPermission.delete('allowed')

  revoked.add('denied')
  const closed = once(denied.socket, 'close')
  stream.publish('tenant-a', 'users')
  assert.equal((await closed)[0], 4401)
  assert.ok(denied.messages.some((message) => message.type === 'session.revoked'))
})
