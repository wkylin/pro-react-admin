import { SSE } from './sse'

const initSSE = (apiKey: string, apiContent: string): SSE => {
  // const source = new SSE(`https://api.openai.com/v1/chat/completions`, {
  const source = new SSE(`https://api.zhizengzeng.com/v1/chat/completions`, {
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    method: 'POST',
    start: false,
    payload: JSON.stringify({
      model: 'grok-4-1-fast-reasoning',
      stream: true,
      messages: [
        {
          role: 'assistant',
          content: apiContent,
        },
      ],
    }),
  })
  return source
}

export default initSSE
