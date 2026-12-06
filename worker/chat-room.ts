import { DurableObject } from 'cloudflare:workers'
import { z } from 'zod'

const incomingSchema = z.object({
  text: z.string().trim().min(1).max(2000),
  replyTo: z.number().int().positive().optional(),
})

type Attachment = { name: string }

export class ChatRoom extends DurableObject<Cloudflare.Env> {
  constructor(ctx: DurableObjectState, env: Cloudflare.Env) {
    super(ctx, env)
    ctx.storage.sql.exec(`CREATE TABLE IF NOT EXISTS messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      author TEXT NOT NULL,
      text TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      reply_to INTEGER REFERENCES messages(id)
    )`)
    // Migration: Add reply_to column if it doesn't exist
    try {
      ctx.storage.sql.exec('SELECT reply_to FROM messages LIMIT 0')
    } catch {
      ctx.storage.sql.exec('ALTER TABLE messages ADD COLUMN reply_to INTEGER REFERENCES messages(id)')
    }
  }

  async fetch(request: Request): Promise<Response> {
    const name = new URL(request.url).searchParams.get('name') ?? 'Anonim'
    const pair = new WebSocketPair()
    const [client, server] = [pair[0], pair[1]]
    this.ctx.acceptWebSocket(server)
    server.serializeAttachment({ name } satisfies Attachment)

    const history = this.ctx.storage.sql
      .exec(
        `SELECT id, author, text, created_at AS createdAt, reply_to AS replyTo FROM
           (SELECT * FROM messages ORDER BY id DESC LIMIT 200) ORDER BY id`,
      )
      .toArray()
    server.send(JSON.stringify({ type: 'history', messages: history }))
    this.broadcast({ type: 'presence', count: this.ctx.getWebSockets().length })

    return new Response(null, { status: 101, webSocket: client })
  }

  webSocketMessage(ws: WebSocket, raw: string | ArrayBuffer) {
    if (typeof raw !== 'string') return
    let parsed: unknown
    try {
      parsed = JSON.parse(raw)
    } catch {
      return
    }
    const result = incomingSchema.safeParse(parsed)
    if (!result.success) return

    const { name } = ws.deserializeAttachment() as Attachment
    const createdAt = Date.now()
    const row = this.ctx.storage.sql
      .exec<{ id: number }>(
        'INSERT INTO messages (author, text, created_at, reply_to) VALUES (?, ?, ?, ?) RETURNING id',
        name,
        result.data.text,
        createdAt,
        result.data.replyTo ?? null,
      )
      .one()
    this.broadcast({
      type: 'message',
      message: { id: row.id, author: name, text: result.data.text, createdAt, replyTo: result.data.replyTo },
    })
  }

  webSocketClose(ws: WebSocket, code: number, reason: string) {
    ws.close(code, reason)
    this.broadcast({
      type: 'presence',
      count: this.ctx.getWebSockets().filter((s) => s !== ws).length,
    })
  }

  private broadcast(payload: unknown) {
    const data = JSON.stringify(payload)
    for (const ws of this.ctx.getWebSockets()) {
      try {
        ws.send(data)
      } catch {
        // socket already closing
      }
    }
  }
}
