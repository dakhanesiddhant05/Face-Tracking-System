import { NavLink, useNavigate } from 'react-router-dom'
import {
  LayoutDashboard,
  Camera,
  ClipboardCheck,
  Users,
  FolderOpen,
  School,
  Clock,
  Eye,
  LogOut,
} from 'lucide-react'
import useStore from '../../store/useStore'

const NAV = [
  { to: '/', label: 'Dashboard', Icon: LayoutDashboard, exact: true },
  { to: '/camera', label: 'Camera', Icon: Camera },
  { to: '/attendance', label: 'Attendance', Icon: ClipboardCheck },
  { to: '/students', label: 'Students', Icon: Users },
  { to: '/reports', label: 'Reports', Icon: FolderOpen },
  { to: '/master/class-section', label: 'Class & Section', Icon: School },
  { to: '/master/sessions', label: 'Sessions', Icon: Clock },
]

export default function Sidebar() {
  const { user, logout } = useStore()
  const navigate = useNavigate()

  function handleLogout() {
    logout()
    navigate('/login')
  }

  return (
    <aside className="flex flex-col w-60 min-h-screen bg-slate-800 text-white shrink-0">
      {/* Logo */}
      <div className="px-5 py-5 border-b border-slate-700">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-blue-500 flex items-center justify-center shrink-0">
            <Eye size={18} />
          </div>
          <div>
            <h1 className="font-bold text-white text-base leading-tight">FaceTrack</h1>
            <p className="text-slate-400 text-xs">Smart Attendance</p>
          </div>
        </div>
      </div>

      {/* Navigation */}
      <nav className="flex-1 px-3 py-4 space-y-1">
        {NAV.map(({ to, label, Icon, exact }) => (
          <NavLink
            key={to}
            to={to}
            end={exact}
            className={({ isActive }) =>
              `flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition ${
                isActive
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-300 hover:bg-slate-700 hover:text-white'
              }`
            }
          >
            <Icon size={16} className="shrink-0" />
            {label}
          </NavLink>
        ))}
      </nav>

      {/* User section */}
      <div className="px-3 py-4 border-t border-slate-700">
        {user && (
          <div className="flex items-center gap-3 px-3 py-2 mb-2">
            <div className="w-8 h-8 rounded-full bg-blue-500 flex items-center justify-center text-sm font-bold shrink-0">
              {user.username.charAt(0).toUpperCase()}
            </div>
            <div className="min-w-0">
              <p className="text-sm font-medium text-white truncate">{user.username}</p>
              <p className={`text-xs capitalize ${user.role === 'admin' ? 'text-purple-300' : 'text-blue-300'}`}>
                {user.role}
              </p>
            </div>
          </div>
        )}
        <button
          onClick={handleLogout}
          className="w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm text-slate-300
                     hover:bg-red-600 hover:text-white transition"
        >
          <LogOut size={16} className="shrink-0" />
          Sign out
        </button>
      </div>
    </aside>
  )
}
