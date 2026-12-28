/**
 * Điều khiển từ xa: nghe lệnh "next" từ Worker qua WebSocket.
 * Chỉ nối khi công tắc bật VÀ tab đang hiện; tắt thì không tốn request nào.
 */
import { getSettings } from './readingSettings.js'
import { getApiKey, WORKER_URL } from './auth.js'

const PING_MS = 60_000 // giữ kết nối; server tự trả "pong" mà không thức dậy

export function startRemoteControl(onNext) {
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

  function connect() {
    disconnect()
    const key = getApiKey()
    if (!wanted() || !key) return
    const bytes = String.fromCharCode(...new TextEncoder().encode(key))
    const encoded = btoa(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
    const url = `${WORKER_URL.replace(/^http/, 'ws').replace(/\/$/, '')}/_remote/ws`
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

  document.addEventListener('visibilitychange', connect)
  document.addEventListener('settings:remotechanged', connect)
  window.addEventListener('pagehide', disconnect)
  window.addEventListener('pageshow', (e) => e.persisted && connect())
  connect()
}
