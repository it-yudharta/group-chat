import { onBeforeUnmount, ref } from 'vue'

import { connectChat, type ChatMessage, type ServerEvent } from '@/api'

export type SocketStatus = 'connecting' | 'open' | 'reconnecting' | 'closed'

export function useChatSocket(groupId: string) {
  const messages = ref<ChatMessage[]>([])
  const online = ref(0)
  const status = ref<SocketStatus>('closed')
  const attempt = ref(0)
  let socket: WebSocket | null = null
  let timer: ReturnType<typeof setTimeout> | undefined
  let name = ''
  let stopped = true

  function open() {
    socket = connectChat(groupId, name)
    socket.onopen = () => {
      attempt.value = 0
      status.value = 'open'
    }
    socket.onmessage = (ev) => {
      const data = JSON.parse(ev.data) as ServerEvent
      if (data.type === 'history') messages.value = data.messages
      else if (data.type === 'message') messages.value.push(data.message)
      else online.value = data.count
    }
    socket.onclose = () => {
      if (stopped) return
      status.value = 'reconnecting'
      const delay = Math.min(1000 * 2 ** attempt.value++, 15000)
      timer = setTimeout(open, delay)
    }
  }

  function connect(username: string) {
    name = username
    stopped = false
    status.value = 'connecting'
    open()
  }

  function send(text: string, replyTo?: number) {
    if (socket?.readyState !== WebSocket.OPEN) return false
    socket.send(JSON.stringify({ text, replyTo }))
    return true
  }

  function disconnect() {
    stopped = true
    clearTimeout(timer)
    socket?.close()
    status.value = 'closed'
  }

  onBeforeUnmount(disconnect)
  return { messages, online, status, connect, send, disconnect }
}
