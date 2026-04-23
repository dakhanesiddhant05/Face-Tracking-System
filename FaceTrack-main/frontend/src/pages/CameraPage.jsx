import { useCallback, useEffect, useRef, useState } from 'react'
import Webcam from 'react-webcam'
import toast from 'react-hot-toast'
import { AlertTriangle, CheckCircle2, Play, Square, Zap } from 'lucide-react'
import { markDirect } from '../services/api'
import { useWebSocket } from '../hooks/useWebSocket'

const WS_URL = `ws://${window.location.hostname}:8000/ws/camera`
const FRAME_INTERVAL_MS = 300
const MIN_CONFIDENCE = 80

export default function CameraPage() {
  const webcamRef = useRef(null)
  const canvasRef = useRef(null)
  const intervalRef = useRef(null)

  const [faces, setFaces] = useState([])
  const [streaming, setStreaming] = useState(false)
  // markedIds: { [db_id]: { time, session, class_name } }
  const [markedIds, setMarkedIds] = useState({})
  const markedIdsRef = useRef({})     // always-current mirror for use in effects/callbacks
  // markingIds: Set of db_ids currently in-flight
  const [markingIds, setMarkingIds] = useState(new Set())
  const markingIdsRef = useRef(new Set()) // always-current mirror

  // ── Draw bounding boxes ──────────────────────────────────────────────────
  const drawFaces = useCallback((faceList) => {
    const canvas = canvasRef.current
    const video = webcamRef.current?.video
    if (!canvas || !video) return
    canvas.width = video.videoWidth || 640
    canvas.height = video.videoHeight || 480
    const ctx = canvas.getContext('2d')
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    faceList.forEach((face) => {
      const { top, right, bottom, left } = face.location
      ctx.strokeStyle = '#22c55e'
      ctx.lineWidth = 2
      ctx.strokeRect(left, top, right - left, bottom - top)
      const label = `${face.name} (${face.confidence}%)`
      ctx.font = '13px sans-serif'
      const textW = ctx.measureText(label).width
      ctx.fillStyle = 'rgba(34,197,94,0.85)'
      ctx.fillRect(left, top - 22, textW + 10, 22)
      ctx.fillStyle = '#fff'
      ctx.fillText(label, left + 5, top - 6)
    })
  }, [])

  const onMessage = useCallback((data) => {
    if (data.faces) {
      setFaces(data.faces)
      drawFaces(data.faces)
    }
  }, [drawFaces])

  const { connect, disconnect, sendFrame, connected } = useWebSocket(WS_URL, onMessage)

  function startStream() {
    connect()
    setStreaming(true)
    setTimeout(() => {
      intervalRef.current = setInterval(() => {
        const screenshot = webcamRef.current?.getScreenshot()
        if (!screenshot) return
        sendFrame(screenshot.split(',')[1])
      }, FRAME_INTERVAL_MS)
    }, 500)
  }

  function stopStream() {
    clearInterval(intervalRef.current)
    disconnect()
    setStreaming(false)
    setFaces([])
    markedIdsRef.current = {}
    setMarkedIds({})
    markingIdsRef.current = new Set()
    setMarkingIds(new Set())
    const ctx = canvasRef.current?.getContext('2d')
    if (ctx) ctx.clearRect(0, 0, canvasRef.current.width, canvasRef.current.height)
  }

  useEffect(() => {
    return () => { clearInterval(intervalRef.current); disconnect() }
  }, [disconnect])

  // ── Auto-mark: fires for every confident face not yet marked/in-flight ───
  // Uses refs (not state) as guards so there's never a stale-closure duplicate
  useEffect(() => {
    if (!streaming) return
    faces.forEach((f) => {
      if (
        f.confidence >= MIN_CONFIDENCE &&
        !markedIdsRef.current[f.db_id] &&
        !markingIdsRef.current.has(f.db_id)
      ) {
        markFace(f)
      }
    })
  }, [faces]) // eslint-disable-line react-hooks/exhaustive-deps
  // ─────────────────────────────────────────────────────────────────────────

  // ── Mark a single face ───────────────────────────────────────────────────
  async function markFace(face) {
    const dbId = face.db_id
    // Guard with ref FIRST — prevents duplicate calls from stale closures
    if (markedIdsRef.current[dbId] || markingIdsRef.current.has(dbId)) return
    markingIdsRef.current = new Set([...markingIdsRef.current, dbId])
    setMarkingIds(new Set(markingIdsRef.current))
    try {
      const res = await markDirect({
        faces: [{ db_id: dbId, student_id: face.student_id, name: face.name, confidence: face.confidence }],
      })
      const r = res.data.recognized[0]
      const nowStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      if (!r) { toast.error('No response from server'); return }
      if (r.no_active_session) {
        // Block retries for 60 s — use a sentinel value so auto-mark stops spamming
        markedIdsRef.current = { ...markedIdsRef.current, [dbId]: { noSession: true } }
        setMarkedIds({ ...markedIdsRef.current })
        toast.error(`No active session for ${r.name}`, { id: `no-session-${dbId}`, duration: 5000 })
        // Auto-unblock after 60 s so it retries if a session is created
        setTimeout(() => {
          delete markedIdsRef.current[dbId]
          setMarkedIds({ ...markedIdsRef.current })
        }, 60000)
        return
      }
      const info = { time: nowStr, session: r.session_name, class_name: r.class_name }
      markedIdsRef.current = { ...markedIdsRef.current, [dbId]: info }
      setMarkedIds({ ...markedIdsRef.current })
      if (r.already_marked) {
        toast.success(`${r.name} already marked today`)
      } else {
        toast.success(
          `${r.name} — ${r.class_name}${r.session_name ? ' · ' + r.session_name : ''}`,
          { duration: 4000 }
        )
      }
    } catch (err) {
      console.error('[mark-direct]', err)
      const detail = err.response?.data?.detail
      const msg = Array.isArray(detail)
        ? detail.map(d => d.msg).join(', ')
        : detail || (err.response?.status ? `Server error ${err.response.status}` : 'Network error — check backend')
      toast.error(msg)
    } finally {
      markingIdsRef.current.delete(dbId)
      markingIdsRef.current = new Set(markingIdsRef.current)
      setMarkingIds(new Set(markingIdsRef.current))
    }
  }

  // ── Mark all visible >=80% faces at once ─────────────────────────────────
  async function markAll() {
    const eligible = faces.filter(
      f => f.confidence >= MIN_CONFIDENCE && !markedIds[f.db_id] && !markingIds.has(f.db_id)
    )
    if (!eligible.length) { toast('No new faces to mark'); return }
    await Promise.all(eligible.map(f => markFace(f)))
  }

  const eligibleCount = faces.filter(
    f => f.confidence >= MIN_CONFIDENCE && !markedIds[f.db_id] && !markingIds.has(f.db_id)
  ).length

  return (
    <div className="p-6 space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-gray-800">Live Camera</h1>
        <p className="text-gray-500 text-sm mt-0.5">Face recognition — mark attendance manually</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Camera panel */}
        <div className="lg:col-span-2 space-y-4">
          <div className="bg-white rounded-xl border border-gray-100 shadow-sm p-4">
            <div className="flex items-center gap-3 flex-wrap">
              {!streaming ? (
                <button
                  onClick={startStream}
                  className="px-5 py-2 bg-green-600 text-white rounded-lg text-sm font-semibold hover:bg-green-700 flex items-center gap-2"
                >
                  <Play size={14} />
                  Start Camera
                </button>
              ) : (
                <button
                  onClick={stopStream}
                  className="px-5 py-2 bg-red-500 text-white rounded-lg text-sm font-semibold hover:bg-red-600 flex items-center gap-2"
                >
                  <Square size={14} />
                  Stop
                </button>
              )}

              {streaming && eligibleCount > 0 && (
                <button
                  onClick={markAll}
                  className="px-5 py-2 bg-indigo-600 text-white rounded-lg text-sm font-semibold hover:bg-indigo-700 flex items-center gap-2"
                >
                  <Zap size={14} />
                  Mark All ({eligibleCount})
                </button>
              )}

              <div className="ml-auto flex items-center gap-2">
                <span className={`w-2 h-2 rounded-full ${connected ? 'bg-green-400' : 'bg-gray-300'}`} />
                <span className="text-xs text-gray-500">
                  {connected ? 'Connected' : 'Disconnected'}
                </span>
              </div>
            </div>
          </div>

          {/* Video + Canvas overlay */}
          <div className="relative bg-black rounded-xl overflow-hidden" style={{ aspectRatio: '4/3' }}>
            <Webcam
              ref={webcamRef}
              screenshotFormat="image/jpeg"
              screenshotQuality={0.8}
              videoConstraints={{ width: 640, height: 480, facingMode: 'user' }}
              className="w-full h-full object-cover"
            />
            <canvas
              ref={canvasRef}
              className="absolute inset-0 w-full h-full pointer-events-none"
            />
            {!streaming && (
              <div className="absolute inset-0 flex items-center justify-center bg-black/30">
                <p className="text-white text-sm font-medium">Click Start Camera to begin</p>
              </div>
            )}
          </div>
        </div>

        {/* Side panel */}
        <div className="space-y-4">
          <div className="bg-white rounded-xl border border-gray-100 shadow-sm p-4">
            <h3 className="font-semibold text-gray-700 mb-3 flex items-center gap-2">
              Detected Faces
              {streaming && (
                <span className="inline-flex items-center gap-1 text-xs font-normal text-green-600">
                  <span className="w-1.5 h-1.5 rounded-full bg-green-500 animate-pulse" />
                  live
                </span>
              )}
            </h3>

            {faces.length === 0 ? (
              <p className="text-gray-400 text-sm">
                {streaming ? 'No faces detected' : 'Start camera to detect faces'}
              </p>
            ) : (
              <ul className="space-y-3">
                {faces.map((f, i) => {
                  const marked = markedIds[f.db_id]
                  const marking = markingIds.has(f.db_id)
                  const noSession = marked?.noSession
                  const canMark = f.confidence >= MIN_CONFIDENCE && !marked && !marking
                  return (
                    <li
                      key={i}
                      className={`rounded-lg border p-3 transition-colors duration-300 ${
                        noSession
                          ? 'bg-amber-50 border-amber-200'
                          : marked
                          ? 'bg-green-50 border-green-200'
                          : canMark
                          ? 'bg-white border-gray-200'
                          : 'bg-gray-50 border-gray-100'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex-1 min-w-0">
                          <p className="font-semibold text-gray-800 text-sm">{f.name}</p>
                          {f.class_name && (
                            <p className="text-xs text-slate-500 mt-0.5">{f.class_name}</p>
                          )}
                          {noSession ? (
                            <p className="text-xs text-amber-600 font-medium mt-1 flex items-center gap-1">
                              <AlertTriangle size={10} />
                              No active session
                            </p>
                          ) : marked ? (
                            <p className="text-xs text-green-700 font-medium mt-1 flex items-center gap-1">
                              <CheckCircle2 size={10} />
                              {marked.class_name}{marked.session ? ' · ' + marked.session : ''} · {marked.time}
                            </p>
                          ) : marking ? (
                            <p className="text-xs text-indigo-500 animate-pulse mt-1">Marking…</p>
                          ) : f.confidence < MIN_CONFIDENCE ? (
                            <p className="text-xs text-amber-500 mt-1">Low confidence</p>
                          ) : null}
                        </div>
                        <div className="flex flex-col items-end gap-2 shrink-0">
                          <span className={`text-xs px-2 py-0.5 rounded-full font-bold ${
                            noSession
                              ? 'bg-amber-100 text-amber-700'
                              : marked
                              ? 'bg-green-100 text-green-700'
                              : f.confidence >= MIN_CONFIDENCE
                              ? 'bg-green-100 text-green-700'
                              : f.confidence >= 70
                              ? 'bg-yellow-100 text-yellow-700'
                              : 'bg-red-100 text-red-500'
                          }`}>
                            {f.confidence}%
                          </span>
                          {canMark && (
                            <button
                              onClick={() => markFace(f)}
                              className="text-xs px-3 py-1 bg-indigo-600 text-white rounded-md font-semibold hover:bg-indigo-700 active:scale-95 transition-transform"
                            >
                              Mark
                            </button>
                          )}
                          {marked && (
                            <span className="text-xs text-green-600 font-semibold flex items-center gap-0.5">
                              <CheckCircle2 size={11} /> Done
                            </span>
                          )}
                        </div>
                      </div>
                    </li>
                  )
                })}
              </ul>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
