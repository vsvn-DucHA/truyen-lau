/**
 * Điều khiển từ xa: nghe lệnh "next" từ Worker qua WebSocket.
 * Chỉ nối khi công tắc bật VÀ tab đang hiện; tắt thì không tốn request nào.
 */
import { getSettings } from './readingSettings.js'
import { getApiKey, WORKER_URL } from './auth.js'

const PING_MS = 60_000 // giữ kết nối; server tự trả "pong" mà không thức dậy
const ROOM_KEY = 'truyen_remote_room'

/** Mã phòng vĩnh viễn của trình duyệt này: phím tắt gửi kèm để chỉ điều khiển đúng máy này. */
export function getRemoteRoom() {
  let room = localStorage.getItem(ROOM_KEY)
  if (!room) localStorage.setItem(ROOM_KEY, (room = crypto.randomUUID()))
  return room
}

const remoteUrl = (path) =>
  `${WORKER_URL.replace(/\/$/, '')}/_remote/${path}?phong=${getRemoteRoom()}`

/** @param {() => boolean} onNext @param {string | null} nextUrl link chương tiếp, cho phím tắt "mở tab mới" */
export function startRemoteControl(onNext, nextUrl) {
  let ws = null
  let timer = null
  let delay = 1000

  const wanted = () => getSettings().remoteControl && document.visibilityState === 'visible'

  function disconnect() {
    clearTimeout(timer)
    clearInterval(timer)
    const old = ws
    ws = null
    old?.close()
  }

  // Tab nào đang hiện thì link chương tiếp của tab đó được lưu.
  function report(next) {
    const key = getApiKey()
    if (!key) return
    fetch(remoteUrl('pos'), {
      method: 'POST',
      headers: { 'x-api-key': key, 'Content-Type': 'application/json' },
      body: JSON.stringify({ next }),
    }).catch(() => {})
  }

  function refresh() {
    if (wanted()) report(nextUrl)
    connect()
  }

  function connect() {
    disconnect()
    const key = getApiKey()
    if (!wanted() || !key) return
    const bytes = String.fromCharCode(...new TextEncoder().encode(key))
    const encoded = btoa(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
    const url = remoteUrl('ws').replace(/^http/, 'ws')
    const socket = new WebSocket(url, ['remote', encoded])
    ws = socket
    socket.onopen = () => {
      delay = 1000
      timer = setInterval(() => socket.send('ping'), PING_MS)
    }
    socket.onmessage = (e) => {
      if (e.data !== 'next' || !wanted()) return
      disconnect() // một trang chỉ sang chương một lần
      if (!onNext()) connect()
    }
    socket.onclose = () => {
      if (ws !== socket) return // do mình chủ động đóng
      clearInterval(timer)
      timer = setTimeout(connect, delay)
      delay = Math.min(delay * 2, 30_000)
    }
  }

  document.addEventListener('visibilitychange', refresh)
  document.addEventListener('settings:remotechanged', () => {
    if (!getSettings().remoteControl) report(null) // tắt: xoá link đã lưu, giữ mã phòng
    refresh()
  })
  window.addEventListener('pagehide', disconnect)
  window.addEventListener('pageshow', (e) => e.persisted && refresh())
  refresh()
}
