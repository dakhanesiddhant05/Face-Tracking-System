import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import toast from 'react-hot-toast'
import { Eye } from 'lucide-react'
import { loginUser, registerFirstAdmin } from '../services/api'
import useStore from '../store/useStore'

export default function LoginPage() {
  const navigate = useNavigate()
  const { setToken, setUser } = useStore()
  const [form, setForm] = useState({ username: '', password: '' })
  const [loading, setLoading] = useState(false)
  const [showSetup, setShowSetup] = useState(false)
  const [setupForm, setSetupForm] = useState({
    username: '',
    email: '',
    password: '',
    role: 'admin',
  })

  const handle = (e) => setForm({ ...form, [e.target.name]: e.target.value })
  const handleSetup = (e) =>
    setSetupForm({ ...setupForm, [e.target.name]: e.target.value })

  async function onLogin(e) {
    e.preventDefault()
    setLoading(true)
    try {
      const res = await loginUser(form.username, form.password)
      setToken(res.data.access_token)
      const { getMe } = await import('../services/api')
      const me = await getMe()
      setUser(me.data)
      navigate('/')
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Login failed')
    } finally {
      setLoading(false)
    }
  }

  async function onSetup(e) {
    e.preventDefault()
    setLoading(true)
    try {
      await registerFirstAdmin(setupForm)
      toast.success('Admin account created! Please log in.')
      setShowSetup(false)
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Setup failed')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-blue-600 to-indigo-700 px-4">
      <div className="w-full max-w-md">
        {/* Logo */}
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-white/20 backdrop-blur mb-4">
            <Eye size={30} className="text-white" />
          </div>
          <h1 className="text-3xl font-bold text-white">FaceTrack</h1>
          <p className="text-blue-200 mt-1">Smart Attendance System</p>
        </div>

        <div className="bg-white rounded-2xl shadow-xl p-8">
          {!showSetup ? (
            <>
              <h2 className="text-xl font-semibold text-gray-800 mb-6">Sign in</h2>
              <form onSubmit={onLogin} className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Username
                  </label>
                  <input
                    type="text"
                    name="username"
                    value={form.username}
                    onChange={handle}
                    placeholder="Enter username"
                    required
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Password
                  </label>
                  <input
                    type="password"
                    name="password"
                    value={form.password}
                    onChange={handle}
                    placeholder="••••••••"
                    required
                  />
                </div>
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-2.5 px-4 bg-blue-600 text-white font-semibold rounded-lg
                             hover:bg-blue-700 transition disabled:opacity-60 disabled:cursor-not-allowed mt-2"
                >
                  {loading ? 'Signing in…' : 'Sign in'}
                </button>
              </form>
              <p className="text-center mt-4 text-sm text-gray-500">
                First time?{' '}
                <button
                  onClick={() => setShowSetup(true)}
                  className="text-blue-600 hover:underline font-medium"
                >
                  Create admin account
                </button>
              </p>
            </>
          ) : (
            <>
              <h2 className="text-xl font-semibold text-gray-800 mb-2">
                Create First Admin
              </h2>
              <p className="text-sm text-gray-500 mb-5">
                This option is only available when no users exist.
              </p>
              <form onSubmit={onSetup} className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Username</label>
                  <input
                    type="text"
                    name="username"
                    value={setupForm.username}
                    onChange={handleSetup}
                    placeholder="admin"
                    required
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Email</label>
                  <input
                    type="email"
                    name="email"
                    value={setupForm.email}
                    onChange={handleSetup}
                    placeholder="admin@school.edu"
                    required
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Password</label>
                  <input
                    type="password"
                    name="password"
                    value={setupForm.password}
                    onChange={handleSetup}
                    placeholder="••••••••"
                    required
                  />
                </div>
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-2.5 px-4 bg-green-600 text-white font-semibold rounded-lg
                             hover:bg-green-700 transition disabled:opacity-60"
                >
                  {loading ? 'Creating…' : 'Create Admin Account'}
                </button>
              </form>
              <button
                onClick={() => setShowSetup(false)}
                className="mt-3 text-sm text-gray-500 hover:text-gray-700 w-full text-center"
              >
                ← Back to login
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
