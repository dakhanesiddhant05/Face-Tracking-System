import { useState } from 'react'
import { format, subDays } from 'date-fns'
import toast from 'react-hot-toast'
import { FileSpreadsheet, FileText, Lock } from 'lucide-react'
import { downloadExcel, downloadPdf, getStudents } from '../services/api'
import { useEffect } from 'react'

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
}

export default function ReportsPage() {
  const today = format(new Date(), 'yyyy-MM-dd')
  const weekAgo = format(subDays(new Date(), 7), 'yyyy-MM-dd')

  const [filters, setFilters] = useState({
    date_from: weekAgo,
    date_to: today,
    class_name: '',
  })
  const [classes, setClasses] = useState([])
  const [loading, setLoading] = useState({ excel: false, pdf: false })

  useEffect(() => {
    getStudents()
      .then((res) => {
        const cls = [...new Set(res.data.map((s) => s.class_name))].sort()
        setClasses(cls)
      })
      .catch(() => {})
  }, [])

  const handle = (e) => setFilters((f) => ({ ...f, [e.target.name]: e.target.value }))

  const params = {
    ...(filters.date_from && { date_from: filters.date_from }),
    ...(filters.date_to && { date_to: filters.date_to }),
    ...(filters.class_name && { class_name: filters.class_name }),
  }

  async function onExcel() {
    setLoading((l) => ({ ...l, excel: true }))
    try {
      const res = await downloadExcel(params)
      downloadBlob(res.data, `attendance_${today}.xlsx`)
      toast.success('Excel report downloaded')
    } catch {
      toast.error('Failed to generate Excel report')
    } finally {
      setLoading((l) => ({ ...l, excel: false }))
    }
  }

  async function onPdf() {
    setLoading((l) => ({ ...l, pdf: true }))
    try {
      const res = await downloadPdf(params)
      downloadBlob(res.data, `attendance_${today}.pdf`)
      toast.success('PDF report downloaded')
    } catch {
      toast.error('Failed to generate PDF report')
    } finally {
      setLoading((l) => ({ ...l, pdf: false }))
    }
  }

  return (
    <div className="p-6 space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-800">Reports</h1>
        <p className="text-gray-500 text-sm mt-0.5">Download attendance reports as Excel or PDF</p>
      </div>

      {/* Filter card */}
      <div className="bg-white rounded-xl border border-gray-100 shadow-sm p-6 max-w-xl">
        <h2 className="font-semibold text-gray-700 mb-4">Report Filters</h2>
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">From Date</label>
              <input type="date" name="date_from" value={filters.date_from} onChange={handle} />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">To Date</label>
              <input type="date" name="date_to" value={filters.date_to} onChange={handle} />
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Class (optional)</label>
            <select name="class_name" value={filters.class_name} onChange={handle}>
              <option value="">All Classes</option>
              {classes.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row gap-3 mt-6">
          <button
            onClick={onExcel}
            disabled={loading.excel}
            className="flex-1 flex items-center justify-center gap-2 py-2.5 bg-green-600
                       text-white rounded-lg font-semibold hover:bg-green-700 transition disabled:opacity-60"
          >
            {loading.excel ? (
              <span className="animate-spin w-4 h-4 border-2 border-white border-t-transparent rounded-full" />
            ) : (
              <FileSpreadsheet size={16} />
            )}
            Download Excel
          </button>
          <button
            onClick={onPdf}
            disabled={loading.pdf}
            className="flex-1 flex items-center justify-center gap-2 py-2.5 bg-red-600
                       text-white rounded-lg font-semibold hover:bg-red-700 transition disabled:opacity-60"
          >
            {loading.pdf ? (
              <span className="animate-spin w-4 h-4 border-2 border-white border-t-transparent rounded-full" />
            ) : (
              <FileText size={16} />
            )}
            Download PDF
          </button>
        </div>
      </div>

      {/* Info cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 max-w-2xl">
        {[
          { icon: FileSpreadsheet, title: 'Excel Report', desc: 'Color-coded rows, frozen header, all attendance columns including confidence scores.' },
          { icon: FileText, title: 'PDF Report', desc: 'Professional A4 landscape layout, suitable for printing and official records.' },
          { icon: Lock, title: 'Secure Download', desc: 'Reports are generated on-demand with your current filter settings and access level.' },
        ].map((item) => (
          <div key={item.title} className="bg-white rounded-xl border border-gray-100 shadow-sm p-4">
            <div className="mb-2 text-slate-700">
              <item.icon size={22} strokeWidth={2} />
            </div>
            <h3 className="font-semibold text-gray-800 text-sm">{item.title}</h3>
            <p className="text-xs text-gray-500 mt-1">{item.desc}</p>
          </div>
        ))}
      </div>
    </div>
  )
}
