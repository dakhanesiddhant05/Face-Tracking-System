import { useEffect, useState } from 'react'
import toast from 'react-hot-toast'
import { Clock, Pencil, Plus, Trash2, Zap, School } from 'lucide-react'
import { getSessions, createSession, updateSession, deleteSession, getClasses } from '../services/api'
import useStore from '../store/useStore'

const TYPE_LABELS = { shift: 'Shift', period: 'Period' }
const TYPE_COLORS = {
  shift:  'bg-purple-100 text-purple-700',
  period: 'bg-blue-100 text-blue-700',
}

const EMPTY_FORM = {
  name: '',
  session_type: 'period',
  start_time: '',
  end_time: '',
  is_active: true,
  class_id: '',
}

function fmt(t) {
  // "HH:MM:SS" → "HH:MM AM/PM"
  if (!t) return '—'
  const [h, m] = t.split(':').map(Number)
  const ampm = h >= 12 ? 'PM' : 'AM'
  const h12  = h % 12 || 12
  return `${h12}:${String(m).padStart(2, '0')} ${ampm}`
}

export default function SessionMasterPage() {
  const { user } = useStore()
  const isAdmin = user?.role === 'admin'

  const [sessions, setSessions]   = useState([])
  const [classes, setClasses]     = useState([])
  const [loading, setLoading]     = useState(true)
  const [form, setForm]           = useState(EMPTY_FORM)
  const [editingId, setEditingId] = useState(null)
  const [saving, setSaving]       = useState(false)
  const [activeNow, setActiveNow] = useState(null)   // which session is active right now

  async function fetchSessions() {
    try {
      const res = await getSessions()
      setSessions(res.data)
    } catch {
      toast.error('Failed to load sessions')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchSessions()
    getClasses().then(r => setClasses(r.data)).catch(() => {})
  }, [])

  // Re-compute active-now every 30 s
  function computeActiveNow(list) {
    const now = new Date()
    const hhmm = now.getHours() * 60 + now.getMinutes()
    const active = list.find((s) => {
      if (!s.is_active) return false
      const [sh, sm] = s.start_time.split(':').map(Number)
      const [eh, em] = s.end_time.split(':').map(Number)
      return hhmm >= sh * 60 + sm && hhmm <= eh * 60 + em
    })
    setActiveNow(active?.id ?? null)
  }

  useEffect(() => {
    fetchSessions()
  }, [])

  useEffect(() => {
    computeActiveNow(sessions)
    const id = setInterval(() => computeActiveNow(sessions), 30_000)
    return () => clearInterval(id)
  }, [sessions])

  function handleField(e) {
    const { name, value, type, checked } = e.target
    setForm(f => ({ ...f, [name]: type === 'checkbox' ? checked : value }))
  }

  function startEdit(s) {
    setEditingId(s.id)
    setForm({
      name:         s.name,
      session_type: s.session_type,
      start_time:   s.start_time.slice(0, 5),
      end_time:     s.end_time.slice(0, 5),
      is_active:    s.is_active,
      class_id:     s.class_id ? String(s.class_id) : '',
    })
  }

  function cancelEdit() {
    setEditingId(null)
    setForm(EMPTY_FORM)
  }

  async function handleSubmit(e) {
    e.preventDefault()
    if (!form.start_time || !form.end_time) {
      toast.error('Start and end time are required')
      return
    }
    if (form.start_time >= form.end_time) {
      toast.error('Start time must be before end time')
      return
    }
    setSaving(true)
    try {
      const payload = {
        ...form,
        start_time: form.start_time + ':00',
        end_time:   form.end_time   + ':00',
        class_id:   form.class_id ? Number(form.class_id) : null,
      }
      if (editingId) {
        await updateSession(editingId, payload)
        toast.success('Session updated')
      } else {
        await createSession(payload)
        toast.success('Session created')
      }
      cancelEdit()
      fetchSessions()
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Error saving session')
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete(id) {
    if (!window.confirm('Delete this session?')) return
    try {
      await deleteSession(id)
      toast.success('Session deleted')
      fetchSessions()
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Error deleting session')
    }
  }

  async function handleToggle(s) {
    try {
      await updateSession(s.id, { is_active: !s.is_active })
      fetchSessions()
    } catch {
      toast.error('Update failed')
    }
  }

  const shifts  = sessions.filter(s => s.session_type === 'shift')
  const periods = sessions.filter(s => s.session_type === 'period')

  if (loading) return (
    <div className="flex items-center justify-center h-full">
      <p className="text-slate-500">Loading…</p>
    </div>
  )

  return (
    <div className="p-6 max-w-4xl mx-auto">
      <h1 className="text-2xl font-bold text-slate-800 mb-1">Session Master</h1>
      <p className="text-slate-500 text-sm mb-6">
        Define shifts and class periods with time windows. The system auto-detects the active session.
      </p>

      {/* Add / Edit form */}
      {isAdmin && (
        <form
          onSubmit={handleSubmit}
          className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm mb-8 space-y-4"
        >
          <h2 className="font-semibold text-slate-700 text-sm">
            {editingId ? 'Edit Session' : 'New Session'}
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {/* Name */}
            <div className="lg:col-span-2">
              <label className="block text-xs font-medium text-slate-600 mb-1">Session Name</label>
              <input
                type="text"
                name="name"
                value={form.name}
                onChange={handleField}
                placeholder="e.g. Morning Shift, Mathematics"
                required
                className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm
                           focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            {/* Type */}
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Type</label>
              <select
                name="session_type"
                value={form.session_type}
                onChange={handleField}
                className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm
                           focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="period">Period (Class 1, 2…)</option>
                <option value="shift">Shift (Morning, Eve…)</option>
              </select>
            </div>

            {/* Class */}
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Class (optional)</label>
              <select
                name="class_id"
                value={form.class_id}
                onChange={handleField}
                className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm
                           focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="">— All / None —</option>
                {classes.map(c => (
                  <option key={c.id} value={String(c.id)}>{c.name}</option>
                ))}
              </select>
            </div>

            {/* Active toggle */}
            <div className="flex items-end pb-1">
              <label className="flex items-center gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  name="is_active"
                  checked={form.is_active}
                  onChange={handleField}
                  className="w-4 h-4 rounded accent-blue-600"
                />
                <span className="text-sm text-slate-700">Active</span>
              </label>
            </div>

            {/* Start time */}
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Start Time</label>
              <input
                type="time"
                name="start_time"
                value={form.start_time}
                onChange={handleField}
                required
                className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm
                           focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            {/* End time */}
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">End Time</label>
              <input
                type="time"
                name="end_time"
                value={form.end_time}
                onChange={handleField}
                required
                className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm
                           focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>

          <div className="flex gap-3">
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 bg-blue-600 text-white text-sm font-semibold rounded-lg
                         hover:bg-blue-700 disabled:opacity-50 flex items-center gap-2"
            >
              <Plus size={15} />
              {saving ? 'Saving…' : editingId ? 'Update Session' : 'Add Session'}
            </button>
            {editingId && (
              <button
                type="button"
                onClick={cancelEdit}
                className="px-4 py-2 bg-slate-100 text-slate-700 text-sm rounded-lg hover:bg-slate-200"
              >
                Cancel
              </button>
            )}
          </div>
        </form>
      )}

      {sessions.length === 0 ? (
        <div className="text-center py-16 text-slate-400">
          <Clock size={40} className="mx-auto mb-3 opacity-30" />
          <p>No sessions defined yet.</p>
        </div>
      ) : (
        <div className="space-y-8">
          {[{ label: 'Shifts', list: shifts }, { label: 'Periods', list: periods }].map(({ label, list }) =>
            list.length === 0 ? null : (
              <div key={label}>
                <h3 className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-3">{label}</h3>
                <div className="space-y-2">
                  {list.map(s => {
                    const isNow = s.id === activeNow
                    return (
                      <div
                        key={s.id}
                        className={`bg-white border rounded-xl px-4 py-3 flex items-center gap-4 shadow-sm transition
                          ${isNow ? 'border-green-400 ring-1 ring-green-300' : 'border-slate-200'}`}
                      >
                        {/* Active-now badge */}
                        {isNow && (
                          <span className="flex items-center gap-1 text-xs font-semibold text-green-600 shrink-0">
                            <Zap size={12} /> Now
                          </span>
                        )}

                        {/* Name + type + class */}
                        <div className="flex-1 min-w-0">
                          <span className="font-semibold text-slate-800 mr-2">{s.name}</span>
                          <span className={`text-xs font-medium px-2 py-0.5 rounded-full ${TYPE_COLORS[s.session_type]}`}>
                            {TYPE_LABELS[s.session_type]}
                          </span>
                          {s.class_name && (
                            <span className="ml-2 inline-flex items-center gap-1 text-xs font-medium px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">
                              <School size={10} /> {s.class_name}
                            </span>
                          )}
                        </div>

                        {/* Time window */}
                        <div className="flex items-center gap-1.5 text-sm text-slate-600 shrink-0">
                          <Clock size={14} className="text-slate-400" />
                          {fmt(s.start_time)} – {fmt(s.end_time)}
                        </div>

                        {/* Active toggle */}
                        <button
                          onClick={() => handleToggle(s)}
                          disabled={!isAdmin}
                          title={s.is_active ? 'Deactivate' : 'Activate'}
                          className={`w-10 h-5 rounded-full transition-colors relative shrink-0 ${
                            s.is_active ? 'bg-green-500' : 'bg-slate-300'
                          } ${!isAdmin ? 'cursor-default' : 'cursor-pointer'}`}
                        >
                          <span
                            className={`absolute top-0.5 w-4 h-4 bg-white rounded-full shadow transition-all ${
                              s.is_active ? 'left-5' : 'left-0.5'
                            }`}
                          />
                        </button>

                        {/* Actions */}
                        {isAdmin && (
                          <div className="flex gap-1 shrink-0">
                            <button
                              onClick={() => startEdit(s)}
                              className="p-1.5 rounded-lg text-slate-500 hover:bg-blue-50 hover:text-blue-600"
                            >
                              <Pencil size={14} />
                            </button>
                            <button
                              onClick={() => handleDelete(s.id)}
                              className="p-1.5 rounded-lg text-slate-500 hover:bg-red-50 hover:text-red-600"
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        )}
                      </div>
                    )
                  })}
                </div>
              </div>
            )
          )}
        </div>
      )}
    </div>
  )
}
