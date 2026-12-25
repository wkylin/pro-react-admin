export interface AssistantCitation {
  sectionId: string
  title: string
}

export interface AssistantTurn {
  role: 'user' | 'assistant'
  content: string
  citations?: AssistantCitation[]
  commands?: string[]
}

export interface AssistantSseEvent {
  event: string
  data: unknown
}

export function parseAssistantSse(buffer: string): { events: AssistantSseEvent[]; rest: string } {
  const events: AssistantSseEvent[] = []
  const chunks = buffer.split('\n\n')
  const rest = chunks.pop() ?? ''
  for (const chunk of chunks) {
    let event = 'message'
    const dataLines: string[] = []
    for (const line of chunk.split('\n')) {
      if (line.startsWith('event:')) event = line.slice(6).trim()
      else if (line.startsWith('data:')) dataLines.push(line.slice(5).trim())
    }
    if (!dataLines.length) continue
    try {
      events.push({ event, data: JSON.parse(dataLines.join('\n')) })
    } catch {
      events.push({ event, data: dataLines.join('\n') })
    }
  }
  return { events, rest }
}
