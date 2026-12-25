import { parseAssistantSse } from './stream'

test('parses citation, token and done events and keeps a partial frame', () => {
  const parsed = parseAssistantSse(
    'event: citation\ndata: {"sectionId":"quick-start","title":"十分钟上手"}\n\nevent: token\ndata: {"text":"分别"}\n\nevent: done\ndata: {"ok":true}\n\nevent: token\ndata: {"text":"启'
  )
  expect(parsed.events.map((item) => item.event)).toEqual(['citation', 'token', 'done'])
  expect(parsed.rest).toContain('event: token')
})
