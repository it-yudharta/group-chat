<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from 'vue'

import { getGroup, type ChatMessage, type Group } from '@/api'
import { useChatSocket } from '@/composables/useChatSocket'
import { useUsername } from '@/composables/useUsername'

const props = defineProps<{ id: string }>()

const { username, shuffle } = useUsername()
const { messages, online, status, connect, send } = useChatSocket(props.id)

const group = ref<Group | null>(null)
const notFound = ref(false)
const loadError = ref(false)
const joined = ref(false)
const draft = ref('')
const list = ref<HTMLElement | null>(null)
const unseen = ref(0)
const replyTo = ref<number | null>(null)
const selectedMessageId = ref<number | null>(null)

const colors = ['#2563eb', '#db2777', '#16a34a', '#d97706', '#7c3aed', '#0891b2', '#dc2626']
const colorOf = (n: string) =>
  colors[[...n].reduce((a, c) => a + c.charCodeAt(0), 0) % colors.length]
const initials = (n: string) =>
  n
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join('')

const dayLabel = (t: number) =>
  new Date(t).toLocaleDateString('id-ID', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  })
const timeLabel = (t: number) =>
  new Date(t).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })

const items = computed(() =>
  messages.value.map((m: ChatMessage, i) => {
    const prev = messages.value[i - 1]
    const repliedTo = m.replyTo ? messages.value.find((msg) => msg.id === m.replyTo) : null
    return {
      m,
      repliedTo,
      day: !prev || dayLabel(prev.createdAt) !== dayLabel(m.createdAt) ? dayLabel(m.createdAt) : '',
      head: !prev || prev.author !== m.author || dayLabel(prev.createdAt) !== dayLabel(m.createdAt),
    }
  }),
)

const banner = computed(() => {
  if (status.value === 'reconnecting') return 'Koneksi terputus. Menyambung ulang…'
  if (status.value === 'connecting') return 'Menyambungkan…'
  return ''
})

const atBottom = () => {
  const el = list.value
  return !el || el.scrollHeight - el.scrollTop - el.clientHeight < 80
}
function toBottom() {
  list.value?.scrollTo({ top: list.value.scrollHeight })
  unseen.value = 0
}

watch(
  () => messages.value.length,
  async (n, old) => {
    const mine = messages.value[n - 1]?.author === username.value
    const stick = atBottom() || mine || old === 0
    await nextTick()
    if (stick) toBottom()
    else unseen.value += n - old
  },
)

function join() {
  username.value = username.value.trim() || shuffle()
  joined.value = true
  connect(username.value)
}

function submit() {
  const text = draft.value.trim()
  if (text && send(text, replyTo.value ?? undefined)) {
    draft.value = ''
    replyTo.value = null
  }
}

function startReply(messageId: number) {
  replyTo.value = messageId
  selectedMessageId.value = null
}

function cancelReply() {
  replyTo.value = null
}

function selectMessage(messageId: number) {
  selectedMessageId.value = selectedMessageId.value === messageId ? null : messageId
}

function onEnter(e: KeyboardEvent) {
  if (e.shiftKey || e.isComposing) return
  e.preventDefault()
  submit()
}

onMounted(async () => {
  try {
    group.value = await getGroup(props.id)
    notFound.value = !group.value
  } catch {
    loadError.value = true
  }
})
</script>

<template>
  <UEmpty
    v-if="notFound || loadError"
    icon="i-lucide-triangle-alert"
    :title="notFound ? 'Group tidak ditemukan' : 'Gagal memuat group'"
    :actions="[{ label: 'Kembali ke daftar', to: '/', icon: 'i-lucide-arrow-left' }]"
  />
  <USkeleton v-else-if="!group" class="h-48 w-full" />

  <UCard v-else-if="!joined" class="mx-auto mt-8 w-full max-w-md">
    <template #header>
      <p class="text-sm text-muted">Masuk ke group</p>
      <h1 class="text-lg font-semibold">{{ group.name }}</h1>
    </template>
    <form class="space-y-4" @submit.prevent="join">
      <UFormField label="Nama kamu" help="Tanpa login. Nama disimpan di perangkat ini.">
        <UInput v-model="username" class="w-full" :maxlength="30" autofocus>
          <template #trailing>
            <UButton
              icon="i-lucide-dices"
              color="neutral"
              variant="link"
              size="sm"
              aria-label="Acak nama"
              @click="shuffle"
            />
          </template>
        </UInput>
      </UFormField>
      <div class="flex gap-2">
        <UButton to="/" color="neutral" variant="outline" icon="i-lucide-arrow-left">
          Kembali
        </UButton>
        <UButton type="submit" block>Masuk</UButton>
      </div>
    </form>
  </UCard>

  <div v-else class="flex h-[calc(100dvh-8.5rem)] min-h-0 flex-col gap-3">
    <div class="flex items-center gap-2">
      <UButton
        to="/"
        icon="i-lucide-arrow-left"
        color="neutral"
        variant="ghost"
        aria-label="Kembali"
      />
      <h1 class="flex-1 truncate font-semibold">{{ group.name }}</h1>
      <UBadge icon="i-lucide-circle" color="success" variant="subtle" :label="`${online} online`" />
    </div>

    <UAlert
      v-if="banner"
      color="warning"
      variant="subtle"
      icon="i-lucide-wifi-off"
      :title="banner"
      role="status"
    />

    <div class="relative min-h-0 flex-1">
      <div
        ref="list"
        class="h-full overflow-y-auto rounded-lg border border-default bg-muted/40 p-3"
        role="log"
        aria-live="polite"
        aria-label="Pesan"
        @scroll="atBottom() && (unseen = 0)"
      >
        <p v-if="!items.length" class="py-10 text-center text-sm text-muted">
          Belum ada pesan. Mulai percakapan!
        </p>
        <template v-for="{ m, repliedTo, day, head } in items" :key="m.id">
          <div v-if="day" class="my-3 flex justify-center">
            <UBadge :label="day" color="neutral" variant="subtle" size="sm" />
          </div>
          <div
            class="flex gap-2 group/message"
            :class="[m.author === username ? 'flex-row-reverse' : '', head ? 'mt-3' : 'mt-1']"
          >
            <span
              v-if="head"
              class="flex size-8 shrink-0 items-center justify-center rounded-full text-xs font-semibold text-white"
              :style="{ background: colorOf(m.author) }"
              aria-hidden="true"
            >
              {{ initials(m.author) }}
            </span>
            <span v-else class="size-8 shrink-0" />
            <div
              class="flex max-w-[80%] flex-col gap-1"
              :class="m.author === username ? 'items-end' : ''"
            >
              <span v-if="head" class="mb-0.5 text-xs text-muted">{{ m.author }}</span>
              <div
                v-if="repliedTo"
                class="mb-1 border-l-2 border-muted pl-2 text-xs"
                :class="m.author === username ? 'text-right' : ''"
              >
                <div class="font-semibold text-muted">{{ repliedTo.author }}</div>
                <div class="line-clamp-2 text-muted">{{ repliedTo.text }}</div>
              </div>
              <div class="flex items-end gap-2" :class="m.author === username ? 'flex-row-reverse' : ''">
                <div
                  class="relative flex max-w-full flex-col whitespace-pre-wrap break-words rounded-2xl px-3 py-2 text-sm cursor-pointer transition-all"
                  :class="
                    m.author === username
                      ? 'rounded-tr-sm bg-primary text-inverted'
                      : 'rounded-tl-sm bg-elevated'
                  "
                  @click="selectMessage(m.id)"
                >
                  {{ m.text }}
                </div>
                <UButton
                  v-if="joined && (selectedMessageId === m.id || (m.author === username && joined))"
                  color="neutral"
                  variant="ghost"
                  size="xs"
                  icon="i-lucide-reply"
                  aria-label="Balas"
                  @click.stop="startReply(m.id)"
                />
              </div>
              <time class="text-[10px] text-muted">{{ timeLabel(m.createdAt) }}</time>
            </div>
          </div>
        </template>
      </div>
      <UButton
        v-if="unseen"
        class="absolute bottom-3 left-1/2 -translate-x-1/2 shadow"
        size="sm"
        icon="i-lucide-arrow-down"
        :label="`${unseen} pesan baru`"
        @click="toBottom"
      />
    </div>

    <form class="relative flex items-end gap-2" @submit.prevent="submit">
      <div v-if="replyTo" class="absolute -top-14 left-0 right-0 flex items-center gap-2 rounded-t-lg border border-b-0 border-default bg-muted/40 px-3 py-2">
        <div class="flex-1 text-xs">
          <div class="font-semibold text-muted">
            {{ messages.find((m) => m.id === replyTo)?.author }}
          </div>
          <div class="line-clamp-1 text-muted">{{ messages.find((m) => m.id === replyTo)?.text }}</div>
        </div>
        <UButton
          color="neutral"
          variant="ghost"
          size="xs"
          icon="i-lucide-x"
          aria-label="Batalkan balas"
          @click="cancelReply"
        />
      </div>
      <UTextarea
        v-model="draft"
        class="flex-1"
        :rows="1"
        autoresize
        :maxrows="5"
        :maxlength="2000"
        placeholder="Tulis pesan… (Enter kirim, Shift+Enter baris baru)"
        aria-label="Pesan"
        @keydown.enter="onEnter"
      />
      <UButton
        type="submit"
        icon="i-lucide-send"
        aria-label="Kirim"
        :disabled="status !== 'open' || !draft.trim()"
      />
    </form>
  </div>
</template>
