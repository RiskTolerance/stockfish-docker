import { Hono } from 'hono'
import { upgradeWebSocket, websocket } from 'hono/bun'
import {
  getOrCreateSession,
  setSessionCleanup,
  destroySession,
} from './engine'

const app = new Hono()

app.get('/', (c) => {
  return c.text('Hello Hono!')
})

app.get(
  '/ws',
  upgradeWebSocket((c) => {
    const sessionId = c.req.param('sessionId')

    return {
      onOpen() {
        console.log(
          `[StockFish WebSocket] connection opened for session: ${sessionId}`,
        )
        getOrCreateSession(sessionId)
      },

      async onMessage(event, ws) {
        let payload: { fen: string; blackToMove: boolean }

        try {
          payload = JSON.parse(event.data.toString())
        } catch {
          ws.send(JSON.stringify({ error: 'invalid JSON' }))
          return
        }


      },

      onClose: () => {
        console.log(
          `[StockFish WebSocket] connection closed for session: ${sessionId}`,
        )
        destroySession(sessionId)
      },

      onError(err) {
        console.error(`[StockFish WebSocket] error on session: ${sessionId}`)
      },
    }
  }),
)

export default {
  port: 3000,
  fetch: app.fetch,
  websocket: websocket,
}
