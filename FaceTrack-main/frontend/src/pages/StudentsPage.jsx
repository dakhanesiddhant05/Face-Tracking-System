import { useCallback, useEffect, useRef, useState } from 'react'
import Webcam from 'react-webcam'
import toast from 'react-hot-toast'
import { AlertTriangle, ArrowLeft, Camera, Check, CheckCircle2, ChevronRight, User, X } from 'lucide-react'
import {
  getStudents, createStudent, updateStudent, deleteStudent, enrollFaces, getClasses,
} from '../services/api'
import useStore from '../store/useStore'

// ── helpers ──────────────────────────────────────────────────────────────────

function dataURLtoBlob(dataUrl) {
  const arr = dataUrl.split(',')
  const mime = arr[0].match(/:(.*?);/)[1]
  const bstr = atob(arr[1])
  let n = bstr.length
  const u8 = new Uint8Array(n)
  while (n--) u8[n] = bstr.charCodeAt(n)
  return new Blob([u8], { type: mime })
}

const POSES = [
  { label: 'Look straight ahead',    sub: 'Face the camera directly'       },
  { label: 'Turn slightly left',      sub: 'Rotate your head ~15° left'     },
  { label: 'Turn slightly right',     sub: 'Rotate your head ~15° right'    },
  { label: 'Tilt chin slightly up',   sub: 'Raise your chin a little'       },
  { label: 'Tilt chin slightly down', sub: 'Lower your chin a little'       },
]

function qualityLabel(n) {
  if (n >= 5) return { text: 'Excellent accuracy', cls: 'text-green-600' }
  if (n >= 3) return { text: 'Good accuracy',      cls: 'text-blue-600'  }
  if (n >= 1) return { text: 'Fair accuracy',       cls: 'text-amber-600' }
  return { text: 'No captures yet', cls: 'text-gray-400' }
}

// ── StudentModal ──────────────────────────────────────────────────────────────

function StudentModal({ student, onClose, onSaved }) {
  const isEdit = !!student

  // Step 1 state
  const [form, setForm] = useState(isEdit
    ? { student_id: student.student_id, name: student.name, class_name: student.class_name, section: student.section }
    : { student_id: '', name: '', class_name: '', section: '' }
  )
  const [classes, setClasses] = useState([])

  // Step 2 state
  const [step, setStep] = useState('details')        // 'details' | 'camera'
  const [captures, setCaptures] = useState(Array(POSES.length).fill(null))
  const [poseIdx, setPoseIdx]   = useState(0)
  const [camReady, setCamReady] = useState(false)
  const [saving, setSaving]     = useState(false)
  const webcamRef = useRef(null)

  useEffect(() => {
    getClasses().then(r => setClasses(r.data)).catch(() => {})
  }, [])

  const selectedClass = classes.find(c => c.name === form.class_name)
  const sections      = selectedClass ? selectedClass.sections : []

  function handleField(e) {
    const { name, value } = e.target
    if (name === 'class_name') setForm(f => ({ ...f, class_name: value, section: '' }))
    else setForm(f => ({ ...f, [name]: value }))
  }

  function handleCapture() {
    const dataUrl = webcamRef.current?.getScreenshot({ width: 640, height: 640 })
    if (!dataUrl) return
    const updated = [...captures]
    updated[poseIdx] = { dataUrl, blob: dataURLtoBlob(dataUrl) }
    setCaptures(updated)
    if (poseIdx < POSES.length - 1) setPoseIdx(poseIdx + 1)
  }

  const capturedCount = captures.filter(Boolean).length
  const quality       = qualityLabel(capturedCount)

  async function handleSave(skipFaces = false) {
    setSaving(true)
    try {
      let dbId
      if (isEdit) {
        await updateStudent(student.id, { name: form.name, class_name: form.class_name, section: form.section })
        dbId = student.id
      } else {
        const fd = new FormData()
        fd.append('student_id', form.student_id)
        fd.append('name',       form.name)
        fd.append('class_name', form.class_name)
        fd.append('section',    form.section)
        const res = await createStudent(fd)
        dbId = res.data.id
      }

      if (!skipFaces && capturedCount > 0) {
        const fd = new FormData()
        captures.filter(Boolean).forEach((c, i) => fd.append('photos', c.blob, `pose_${i}.jpg`))
        await enrollFaces(dbId, fd)
      }

      toast.success(isEdit ? 'Student updated' : 'Student added')
      onSaved()
      onClose()
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Error saving student')
    } finally {
      setSaving(false)
    }
  }

  // ── Step 1: Details ────────────────────────────────────────────────────────
  if (step === 'details') {
    return (
      <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
        <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md">
          <div className="flex items-center justify-between p-5 border-b border-gray-100">
            <div>
              <h2 className="text-lg font-semibold">{isEdit ? 'Edit Student' : 'Add Student'}</h2>
              <p className="text-xs text-gray-400 mt-0.5">Step 1 of 2 — Student details</p>
            </div>
            <button onClick={onClose} className="text-gray-400 hover:text-gray-600"><X size={20} /></button>
          </div>

          <form onSubmit={e => { e.preventDefault(); setStep('camera') }} className="p-5 space-y-4">
            {!isEdit && (
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Student ID</label>
                <input type="text" name="student_id" value={form.student_id} onChange={handleField}
                  placeholder="e.g. STU001" required />
              </div>
            )}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Full Name</label>
              <input type="text" name="name" value={form.name} onChange={handleField}
                placeholder="First Last" required />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Class</label>
                <select name="class_name" value={form.class_name} onChange={handleField} required>
                  <option value="">Select class</option>
                  {classes.map(c => <option key={c.id} value={c.name}>{c.name}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Section</label>
                <select name="section" value={form.section} onChange={handleField} required disabled={!form.class_name}>
                  <option value="">Select section</option>
                  {sections.map(s => <option key={s.id} value={s.name}>{s.name}</option>)}
                </select>
              </div>
            </div>
            <div className="flex gap-3 pt-2">
              <button type="button" onClick={onClose}
                className="flex-1 py-2 border border-gray-300 rounded-lg text-sm font-medium text-gray-700 hover:bg-gray-50">
                Cancel
              </button>
              <button type="submit"
                className="flex-1 py-2 bg-blue-600 text-white rounded-lg text-sm font-semibold hover:bg-blue-700
                           flex items-center justify-center gap-2">
                Next: Enroll Face <ChevronRight size={16} />
              </button>
            </div>
          </form>
        </div>
      </div>
    )
  }

  // ── Step 2: Camera enrollment ──────────────────────────────────────────────
  const pose = POSES[poseIdx]
  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg">

        {/* Header */}
        <div className="flex items-center justify-between p-5 border-b border-gray-100">
          <div>
            <h2 className="text-lg font-semibold">Face Enrollment</h2>
            <p className="text-xs text-gray-400 mt-0.5">
              Step 2 of 2 — Capture {POSES.length} angles for best accuracy
            </p>
          </div>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600"><X size={20} /></button>
        </div>

        <div className="p-5 space-y-4">

          {/* Progress bar */}
          <div className="flex items-center gap-3">
            <div className="flex-1 bg-gray-100 rounded-full h-2 overflow-hidden">
              <div
                className="h-2 rounded-full transition-all duration-300 bg-blue-500"
                style={{ width: `${(capturedCount / POSES.length) * 100}%` }}
              />
            </div>
            <span className={`text-xs font-semibold ${quality.cls}`}>{quality.text}</span>
          </div>

          {/* Webcam feed */}
          <div className="relative bg-gray-900 rounded-xl overflow-hidden" style={{ aspectRatio: '4/3' }}>
            <Webcam
              ref={webcamRef}
              screenshotFormat="image/jpeg"
              videoConstraints={{ width: 640, height: 480, facingMode: 'user' }}
              onUserMedia={() => setCamReady(true)}
              onUserMediaError={() => toast.error('Camera access denied. Please allow camera permission.')}
              className="w-full h-full object-cover"
              mirrored
            />
            {/* Oval face guide */}
            <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
              <div className="w-44 h-56 border-[3px] border-white/50 rounded-full shadow-[0_0_0_9999px_rgba(0,0,0,0.35)]" />
            </div>
            {/* Pose label */}
            <div className="absolute bottom-3 left-1/2 -translate-x-1/2 bg-black/60 backdrop-blur-sm
                            text-white text-sm font-medium px-4 py-1.5 rounded-full whitespace-nowrap">
              {pose.label}
            </div>
          </div>

          {/* Angle thumbnails */}
          <div className="flex justify-center gap-2">
            {POSES.map((p, i) => (
              <button
                key={i}
                onClick={() => setPoseIdx(i)}
                title={p.label}
                className={`relative w-14 h-14 rounded-lg overflow-hidden border-2 transition-all ${
                  i === poseIdx   ? 'border-blue-500 ring-2 ring-blue-200' :
                  captures[i]     ? 'border-green-400' : 'border-gray-200'
                }`}
              >
                {captures[i] ? (
                  <>
                    <img src={captures[i].dataUrl} className="w-full h-full object-cover" alt={p.label} />
                    <div className="absolute inset-0 bg-green-500/25 flex items-center justify-center">
                      <Check size={14} className="text-white drop-shadow" />
                    </div>
                  </>
                ) : (
                  <div className="w-full h-full flex items-center justify-center bg-gray-100 text-xs text-gray-400 font-semibold">
                    {i + 1}
                  </div>
                )}
              </button>
            ))}
          </div>

          {/* Hint text */}
          <p className="text-center text-sm text-gray-500">{pose.sub}</p>

          {/* Action buttons */}
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setStep('details')}
              className="py-2 px-3 border border-gray-300 rounded-lg text-sm text-gray-700 hover:bg-gray-50
                         flex items-center gap-1.5 shrink-0"
            >
              <ArrowLeft size={15} /> Back
            </button>

            <button
              type="button"
              onClick={handleCapture}
              disabled={!camReady}
              className="flex-1 py-2 bg-blue-600 text-white rounded-lg text-sm font-semibold
                         hover:bg-blue-700 disabled:opacity-50 flex items-center justify-center gap-2"
            >
              <Camera size={16} />
              {captures[poseIdx] ? 'Retake' : 'Capture'}
            </button>

            {isEdit && (
              <button
                type="button"
                onClick={() => handleSave(true)}
                disabled={saving}
                className="py-2 px-3 border border-gray-300 rounded-lg text-sm text-gray-600
                           hover:bg-gray-50 disabled:opacity-50 shrink-0"
              >
                Skip
              </button>
            )}

            <button
              type="button"
              onClick={() => handleSave(false)}
              disabled={capturedCount === 0 || saving}
              className={`flex-1 py-2 rounded-lg text-sm font-semibold text-white
                          flex items-center justify-center gap-2 disabled:opacity-50 transition-colors ${
                            capturedCount === POSES.length ? 'bg-green-600 hover:bg-green-700' : 'bg-blue-600 hover:bg-blue-700'
                          }`}
            >
              {saving ? 'Saving…' : (
                <><Check size={15} /> Save {capturedCount > 0 ? `(${capturedCount}/${POSES.length})` : ''}</>
              )}
            </button>
          </div>

          <p className="text-center text-xs text-gray-400">
            Click thumbnails above to retake any angle · {POSES.length - capturedCount} remaining
          </p>
        </div>
      </div>
    </div>
  )
}

export default function StudentsPage() {
  const { user } = useStore()
  const [students, setStudents] = useState([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [classFilter, setClassFilter] = useState('')
  const [masterClasses, setMasterClasses] = useState([])
  const [modalStudent, setModalStudent] = useState(undefined) // undefined = closed, null = new, obj = edit
  const [deleting, setDeleting] = useState(null)

  useEffect(() => {
    getClasses().then((res) => setMasterClasses(res.data)).catch(() => {})
  }, [])

  const fetchStudents = useCallback(() => {
    setLoading(true)
    getStudents({ search: search || undefined, class_name: classFilter || undefined })
      .then((res) => setStudents(res.data))
      .catch(() => toast.error('Failed to load students'))
      .finally(() => setLoading(false))
  }, [search, classFilter])

  useEffect(() => { fetchStudents() }, [fetchStudents])

  async function onDelete(id) {
    if (!window.confirm('Delete this student? This cannot be undone.')) return
    setDeleting(id)
    try {
      await deleteStudent(id)
      toast.success('Student deleted')
      fetchStudents()
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Delete failed')
    } finally {
      setDeleting(null)
    }
  }

  return (
    <div className="p-6 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-800">Students</h1>
          <p className="text-gray-500 text-sm mt-0.5">{students.length} registered</p>
        </div>
        <button
          onClick={() => setModalStudent(null)}
          className="inline-flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg text-sm font-semibold hover:bg-blue-700"
        >
          + Add Student
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-3">
        <input
          type="text"
          placeholder="Search by name…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="sm:w-64"
        />
        <select value={classFilter} onChange={(e) => setClassFilter(e.target.value)} className="sm:w-40">
          <option value="">All Classes</option>
          {masterClasses.map((c) => <option key={c.id} value={c.name}>{c.name}</option>)}
        </select>
      </div>

      {/* Table */}
      <div className="bg-white rounded-xl border border-gray-100 shadow-sm overflow-hidden">
        {loading ? (
          <div className="flex items-center justify-center h-40">
            <div className="animate-spin rounded-full h-8 w-8 border-4 border-blue-500 border-t-transparent" />
          </div>
        ) : students.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-40 text-gray-400">
            <p className="text-lg">No students found</p>
            <p className="text-sm mt-1">Add a student to get started</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 border-b border-gray-100">
                <tr>
                  <th className="text-left px-4 py-3 font-medium text-gray-600">Photo</th>
                  <th className="text-left px-4 py-3 font-medium text-gray-600">Student ID</th>
                  <th className="text-left px-4 py-3 font-medium text-gray-600">Name</th>
                  <th className="text-left px-4 py-3 font-medium text-gray-600">Class</th>
                  <th className="text-left px-4 py-3 font-medium text-gray-600">Section</th>
                  <th className="text-left px-4 py-3 font-medium text-gray-600">Face</th>
                  <th className="text-left px-4 py-3 font-medium text-gray-600">Actions</th>
                </tr>
              </thead>
              <tbody>
                {students.map((s) => (
                  <tr key={s.id} className="border-b border-gray-50 hover:bg-gray-50/50 transition">
                    <td className="px-4 py-3">
                      {s.photo_path ? (
                        <img src={s.photo_path} alt={s.name}
                          className="w-10 h-10 rounded-full object-cover border border-gray-200" />
                      ) : (
                        <div className="w-10 h-10 rounded-full bg-gray-100 flex items-center justify-center text-gray-400 text-lg">
                          <User size={18} />
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3 font-mono text-gray-700">{s.student_id}</td>
                    <td className="px-4 py-3 font-medium text-gray-800">{s.name}</td>
                    <td className="px-4 py-3 text-gray-600">{s.class_name}</td>
                    <td className="px-4 py-3 text-gray-600">{s.section}</td>
                    <td className="px-4 py-3">
                      {s.photo_path ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-green-100 text-green-700 text-xs font-medium">
                          <CheckCircle2 size={12} />
                          Encoded
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-yellow-100 text-yellow-700 text-xs font-medium">
                          <AlertTriangle size={12} />
                          No photo
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => setModalStudent(s)}
                          className="px-3 py-1 text-xs font-medium text-blue-600 bg-blue-50 rounded-lg hover:bg-blue-100"
                        >
                          Edit
                        </button>
                        {user?.role === 'admin' && (
                          <button
                            onClick={() => onDelete(s.id)}
                            disabled={deleting === s.id}
                            className="px-3 py-1 text-xs font-medium text-red-600 bg-red-50 rounded-lg hover:bg-red-100 disabled:opacity-50"
                          >
                            {deleting === s.id ? '…' : 'Delete'}
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {modalStudent !== undefined && (
        <StudentModal
          student={modalStudent}
          onClose={() => setModalStudent(undefined)}
          onSaved={fetchStudents}
        />
      )}
    </div>
  )
}
