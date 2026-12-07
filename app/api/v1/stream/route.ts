import { goDropStore } from '@/lib/server/store'

export const dynamic = 'force-dynamic'

export async function GET() {
  const encoder = new TextEncoder()
  let cleanup: (() => void) | undefined

  const stream = new ReadableStream({
    start(controller) {
      const send = (event: string, data: unknown) => {
        try {
          controller.enqueue(
            encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`),
          )
        } catch {
          // Stream already closed
        }
      }

      send('connected', { timestamp: new Date().toISOString() })

      const listener = (evt: { type: string; payload: unknown; timestamp: string }) => {
        send(evt.type, evt)
      }

      goDropStore.emitter.on('event', listener)

      const heartbeat = setInterval(() => {
        send('ping', { timestamp: new Date().toISOString() })
      }, 15000)

      cleanup = () => {
        clearInterval(heartbeat)
        goDropStore.emitter.off('event', listener)
      }
    },
    cancel() {
      cleanup?.()
    },
  })

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
    },
  })
}
