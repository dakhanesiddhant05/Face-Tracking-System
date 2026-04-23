import { useEffect, useState } from 'react'
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend,
  PieChart, Pie, Cell, ResponsiveContainer,
} from 'recharts'
import { format } from 'date-fns'
import { getAnalytics } from '../services/api'
import useStore from '../store/useStore'

const COLORS = ['#22c55e', '#ef4444']

function StatCard({ label, value, sub, color }) {
  const bg = {
    blue: 'bg-blue-50 text-blue-700',
    green: 'bg-green-50 text-green-700',
    red: 'bg-red-50 text-red-700',
    purple: 'bg-purple-50 text-purple-700',
  }[color] || 'bg-gray-50 text-gray-700'

  return (
    <div className="bg-white rounded-xl border border-gray-100 shadow-sm p-5">
      <p className="text-sm font-medium text-gray-500">{label}</p>
      <p className={`text-3xl font-bold mt-1 ${bg.split(' ')[1]}`}>{value}</p>
      {sub && <p className="text-xs text-gray-400 mt-1">{sub}</p>}
    </div>
  )
}

export default function DashboardPage() {
  const { analytics, setAnalytics } = useStore()
  const [loading, setLoading] = useState(!analytics)

  useEffect(() => {
    getAnalytics()
      .then((res) => setAnalytics(res.data))
      .catch(() => {})
      .finally(() => setLoading(false))
  }, [setAnalytics])

  if (loading) {
    return (
      <div className="flex items-center justify-center h-full">
        <div className="animate-spin rounded-full h-10 w-10 border-4 border-blue-500 border-t-transparent" />
      </div>
    )
  }

  const a = analytics
  const today = format(new Date(), 'EEEE, MMMM d yyyy')
  const pieData = a
    ? [
        { name: 'Present', value: a.today_present },
        { name: 'Absent', value: a.today_absent },
      ]
    : []

  return (
    <div className="p-6 space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold text-gray-800">Dashboard</h1>
        <p className="text-gray-500 text-sm mt-0.5">{today}</p>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          label="Total Students"
          value={a?.total_students ?? '—'}
          color="blue"
        />
        <StatCard
          label="Present Today"
          value={a?.today_present ?? '—'}
          sub="marked present"
          color="green"
        />
        <StatCard
          label="Absent Today"
          value={a?.today_absent ?? '—'}
          sub="not marked"
          color="red"
        />
        <StatCard
          label="Overall Attendance"
          value={a ? `${a.overall_attendance_pct}%` : '—'}
          sub="all time"
          color="purple"
        />
      </div>

      {/* Charts row */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Weekly Trend */}
        <div className="lg:col-span-2 bg-white rounded-xl border border-gray-100 shadow-sm p-5">
          <h2 className="text-base font-semibold text-gray-700 mb-4">
            Weekly Trend (Last 7 Days)
          </h2>
          <ResponsiveContainer width="100%" height={240}>
            <BarChart data={a?.weekly_trend || []} barSize={20}>
              <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
              <XAxis
                dataKey="date"
                tickFormatter={(v) => format(new Date(v + 'T00:00:00'), 'EEE')}
                tick={{ fontSize: 12 }}
              />
              <YAxis tick={{ fontSize: 12 }} />
              <Tooltip
                formatter={(value, name) => [value, name === 'present' ? 'Present' : 'Absent']}
                labelFormatter={(v) => format(new Date(v + 'T00:00:00'), 'MMM d')}
              />
              <Legend />
              <Bar dataKey="present" fill="#22c55e" radius={[4, 4, 0, 0]} />
              <Bar dataKey="absent" fill="#f87171" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>

        {/* Today's Pie */}
        <div className="bg-white rounded-xl border border-gray-100 shadow-sm p-5 flex flex-col">
          <h2 className="text-base font-semibold text-gray-700 mb-4">Today's Summary</h2>
          {(a?.today_present ?? 0) + (a?.today_absent ?? 0) === 0 ? (
            <div className="flex-1 flex items-center justify-center text-gray-400 text-sm">
              No attendance taken today
            </div>
          ) : (
            <>
              <ResponsiveContainer width="100%" height={160}>
                <PieChart>
                  <Pie
                    data={pieData}
                    cx="50%"
                    cy="50%"
                    innerRadius={45}
                    outerRadius={70}
                    dataKey="value"
                    paddingAngle={4}
                  >
                    {pieData.map((_, i) => (
                      <Cell key={i} fill={COLORS[i]} />
                    ))}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
              <div className="mt-2 space-y-1">
                {pieData.map((item, i) => (
                  <div key={i} className="flex items-center justify-between text-sm">
                    <span className="flex items-center gap-2">
                      <span
                        className="w-3 h-3 rounded-full inline-block"
                        style={{ background: COLORS[i] }}
                      />
                      {item.name}
                    </span>
                    <span className="font-semibold">{item.value}</span>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      </div>

      {/* Class Stats */}
      {a?.class_stats && Object.keys(a.class_stats).length > 0 && (
        <div className="bg-white rounded-xl border border-gray-100 shadow-sm p-5">
          <h2 className="text-base font-semibold text-gray-700 mb-4">Class-wise Attendance</h2>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-gray-500 border-b border-gray-100">
                  <th className="pb-2 font-medium">Class</th>
                  <th className="pb-2 font-medium text-right">Total Records</th>
                  <th className="pb-2 font-medium text-right">Present</th>
                  <th className="pb-2 font-medium text-right">Attendance %</th>
                  <th className="pb-2 font-medium">Progress</th>
                </tr>
              </thead>
              <tbody>
                {Object.entries(a.class_stats).map(([cn, stats]) => (
                  <tr key={cn} className="border-b border-gray-50">
                    <td className="py-2.5 font-medium text-gray-800">{cn}</td>
                    <td className="py-2.5 text-right text-gray-600">{stats.total}</td>
                    <td className="py-2.5 text-right text-green-600 font-medium">{stats.present}</td>
                    <td className="py-2.5 text-right font-semibold">{stats.pct}%</td>
                    <td className="py-2.5 w-36">
                      <div className="h-2 bg-gray-100 rounded-full overflow-hidden">
                        <div
                          className="h-full rounded-full bg-blue-500"
                          style={{ width: `${stats.pct}%` }}
                        />
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  )
}
