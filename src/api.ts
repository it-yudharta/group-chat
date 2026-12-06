export interface Group {
  id: string
  name: string
  createdAt: string
}

export interface ChatMessage {
  id: number
  author: string
  text: string
  createdAt: number
  replyTo?: number
}

export type ServerEvent =
  | { type: 'history'; messages: ChatMessage[] }
  | { type: 'message'; message: ChatMessage }
  | { type: 'presence'; count: number }

export async function listGroups(): Promise<Group[]> {
  const res = await fetch('/api/groups')
  if (!res.ok) throw new Error('Gagal memuat daftar group')
  return res.json()
}

export async function createGroup(name: string): Promise<Group> {
  const res = await fetch('/api/groups', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name }),
  })
  if (!res.ok) throw new Error('Gagal membuat group')
  return res.json()
}

export async function getGroup(id: string): Promise<Group | null> {
  const res = await fetch(`/api/groups/${encodeURIComponent(id)}`)
  if (res.status === 404) return null
  if (!res.ok) throw new Error('Gagal memuat group')
  return res.json()
}

export function connectChat(id: string, name: string): WebSocket {
  const proto = location.protocol === 'https:' ? 'wss' : 'ws'
  const qs = new URLSearchParams({ name })
  return new WebSocket(`${proto}://${location.host}/api/groups/${encodeURIComponent(id)}/ws?${qs}`)
}

export interface ReplyMessage {
  text: string
  replyTo?: number
}

const adjectives = ['Ceria', 'Cepat', 'Bijak', 'Tenang', 'Lucu', 'Gesit', 'Ramah', 'Santai']
const animals = ['Kucing', 'Harimau', 'Elang', 'Kancil', 'Panda', 'Lumba', 'Rusa', 'Koala']

export function randomName(): string {
  const pick = <T>(a: T[]) => a[Math.floor(Math.random() * a.length)]
  return `${pick(animals)} ${pick(adjectives)} ${Math.floor(Math.random() * 100)}`
}
