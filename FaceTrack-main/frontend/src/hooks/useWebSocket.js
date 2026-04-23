import { useCallback, useEffect, useRef, useState } from 'react'

/**
 * useWebSocket — manages a WebSocket connection for the live camera page.
 *
 * @param {string} url  WebSocket URL, e.g. "ws://localhost:8000/ws/camera"
 * @param {Function} onMessage  called with parsed JSON whenever a message arrives
 */
export function useWebSocket(url, onMessage) {
  const wsRef = useRef(null)
  const onMessageRef = useRef(onMessage)
  const [connected, setConnected] = useState(false)

  // Keep callback ref fresh without re-creating connect/disconnect
  useEffect(() => {
    onMessageRef.current = onMessage
  }, [onMessage])

  const connect = useCallback(() => {
    if (wsRef.current?.readyState === WebSocket.OPEN) return

    const ws = new WebSocket(url)

    ws.onopen = () => setConnected(true)
    ws.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data)
        onMessageRef.current(data)
      } catch {
        // ignore malformed frames
      }
    }
    ws.onclose = () => setConnected(false)
    ws.onerror = () => setConnected(false)

    wsRef.current = ws
  }, [url])

  const disconnect = useCallback(() => {
    wsRef.current?.close()
    wsRef.current = null
  }, [])

  const sendFrame = useCallback((base64Jpeg) => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ frame: base64Jpeg }))
    }
  }, [])

  // Auto-cleanup on unmount
  useEffect(() => {
    return () => wsRef.current?.close()
  }, [])

  return { connect, disconnect, sendFrame, connected }
}
