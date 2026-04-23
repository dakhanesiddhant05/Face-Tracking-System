import { useCallback, useEffect, useState } from 'react'
import { format } from 'date-fns'
import toast from 'react-hot-toast'
import { Check, RefreshCw, X, XCircle } from 'lucide-react'
import { getAttendance, getClasses, getSessions, updateAttendance } from '../services/api'

export default function AttendancePage() {
  const [records, setRecords] = useState([])
  const [loading, setLoading] = useState(true)
  const [filters, setFilters] = useState({
    date_from: '',
    date_to: '',
    class_name: '',
    student_search: '',
    session: '',
  })
  const [classes, setClasses] = useState([])
  const [sessions, setSessions] = useState([])
  const [total, setTotal] = useState(0)

  useEffect(() => {
    getClasses().then(r => setClasses(r.data)).catch(() => {})
    getSessions().then(r => setSessions(r.data)).catch(() => {})
  }, [])

  const fetchRecords = useCallback(() => {
    setLoading(true)
    const params = {}
    if (filters.date_from) params.date_from = filters.date_from
    if (filters.date_to) params.date_to = filters.date_to
    if (filters.class_name) params.class_name = filters.class_name
    if (filters.student_search) params.student_search = filters.student_search
    if (filters.session) params.session = filters.session

    getAttendance(params)
      .then((res) => { setRecords(res.data); setTotal(res.data.length) })
      .catch(() => toast.error('Failed to load attendance'))
      .finally(() => setLoading(false))
  }, [filters])

  useEffect(() => {
    fetchRecords()
  }, [fetchRecords])

  async function toggleStatus(record) {
    const newStatus = record.status === 'present' ? 'absent' : 'present'
    try {
      await updateAttendance(record.id, { status: newStatus })
      toast.success(`Marked ${newStatus}`)
      fetchRecords()
    } catch {
      toast.error('Update failed')
    }
  }

  const handleFilter = (e) =>
    setFilters((f) => ({ ...f, [e.target.name]: e.target.value }))

  function clearFilters() {
    setFilters({ date_from: '', date_to: '', class_name: '', student_search: '', session: '' })
  }

  const hasFilters = Object.values(filters).some(Boolean)
  const presentCount = records.filter((r) => r.status === 'present').length

  return (
    <div className="p-6 space-y-5">
      <div className="flex items-start justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-800">Attendance</h1>
          <p className="text-gray-500 text-sm mt-0.5">
            {loading ? 'Loading…' : `${total} records — ${presentCount} present, ${total - presentCount} absent`}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {hasFilters && (
            <button
              onClick={clearFilters}
              className="flex items-center gap-1.5 px-3 py-1.5 text-sm text-gray-600 bg-white border border-gray-200 rounded-lg hover:bg-gray-50"
            >
              <X size={13} /> Clear filters
            </button>
          )}
          <button
            onClick={fetchRecords}
            className="flex items-center gap-1.5 px-3 py-1.5 text-sm text-white bg-indigo-500 rounded-lg hover:bg-indigo-600"
          >
            <RefreshCw size={13} /> Refresh
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-xl border border-gray-100 shadow-sm p-4">
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">From</label>
            <input type="date" name="date_from" value={filters.date_from} onChange={handleFilter} />
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">To</label>
            <input type="date" name="date_to" value={filters.date_to} onChange={handleFilter} />
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">Class</label>
            <select name="class_name" value={filters.class_name} onChange={handleFilter}>
              <option value="">All Classes</option>
              {classes.map((c) => <option key={c.id} value={c.name}>{c.name}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">Session</label>
            <select name="session" value={filters.session} onChange={handleFilter}>
              <option value="">All Sessions</option>
              {sessions.map((s) => (
                <option key={s.id} value={s.name}>{s.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">Student</label>
            <input
              type="text"
              name="student_search"
              value={filters.student_search}
              onChange={handleFilter}
              placeholder="Search name…"
            />
          </div>
        </div>
      </div>

      {/* Table */}
      <div className="bg-white rounded-xl border border-gray-100 shadow-sm overflow-hidden">
        {loading ? (
          <div className="flex items-center justify-center h-40">
            <div className="animate-spin rounded-full h-8 w-8 border-4 border-blue-500 border-t-transparent" />
          </div>
        ) : records.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-40 text-gray-400">
            <p className="font-medium">{hasFilters ? 'No records match your filters' : 'No attendance records yet'}</p>
            <p className="text-sm mt-1">{hasFilters ? 'Try clearing filters to see all records' : 'Go to Camera to mark attendance'}</p>
            {hasFilters && (
              <button onClick={clearFilters} className="mt-3 text-sm text-indigo-500 hover:underline">Clear all filters</button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 border-b border-gray-100">
                <tr>
                  <th className="text-left px-4 py-3 font-medium text-gray-600">Date</th>
                  <th className="text-left px-4 py-3 font-medium text-gray-600">Time</th>
                  <th className="text-left px-4 py-3 font-medium text-gray-600">Student</th>
                  <th className="text-left px-4 py-3 font-medium text-gray-600">Class</th>
                  <th className="text-left px-4 py-3 font-medium text-gray-600">Session</th>
                  <th className="text-left px-4 py-3 font-medium text-gray-600">Status</th>
                  <th className="text-left px-4 py-3 font-medium text-gray-600">Confidence</th>
                  <th className="text-left px-4 py-3 font-medium text-gray-600">Override</th>
                </tr>
              </thead>
              <tbody>
                {records.map((r) => (
                  <tr key={r.id} className="border-b border-gray-50 hover:bg-gray-50/50 transition">
                    <td className="px-4 py-3 text-gray-700">
                      {format(new Date(r.date + 'T00:00:00'), 'MMM d, yyyy')}
                    </td>
                    <td className="px-4 py-3 text-gray-500">
                      {r.time ? r.time.slice(0, 5) : '—'}
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-gray-800">{r.student?.name}</div>
                      <div className="text-xs text-gray-400">{r.student?.student_id}</div>
                    </td>
                    <td className="px-4 py-3 text-gray-600">{r.class_name}</td>
                    <td className="px-4 py-3 text-gray-500">{r.session || '—'}</td>
                    <td className="px-4 py-3">
                      <span className={r.status === 'present'
                        ? 'inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-green-100 text-green-700 text-xs font-semibold'
                        : 'inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-red-100 text-red-700 text-xs font-semibold'
                      }>
                        {r.status === 'present' ? <Check size={12} /> : <XCircle size={12} />}
                        {r.status.charAt(0).toUpperCase() + r.status.slice(1)}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-gray-500">
                      {r.confidence_score ? `${r.confidence_score.toFixed(1)}%` : 'Manual'}
                    </td>
                    <td className="px-4 py-3">
                      <button
                        onClick={() => toggleStatus(r)}
                        className={`px-3 py-1 text-xs font-medium rounded-lg transition ${
                          r.status === 'present'
                            ? 'text-red-600 bg-red-50 hover:bg-red-100'
                            : 'text-green-600 bg-green-50 hover:bg-green-100'
                        }`}
                      >
                        Mark {r.status === 'present' ? 'Absent' : 'Present'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  )
}
