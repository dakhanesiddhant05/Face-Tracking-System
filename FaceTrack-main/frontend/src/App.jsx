import { useEffect } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { Toaster } from 'react-hot-toast'
import { getMe } from './services/api'
import useStore from './store/useStore'
import ProtectedRoute from './components/Layout/ProtectedRoute'
import Sidebar from './components/Layout/Sidebar'
import LoginPage from './pages/LoginPage'
import DashboardPage from './pages/DashboardPage'
import StudentsPage from './pages/StudentsPage'
import AttendancePage from './pages/AttendancePage'
import CameraPage from './pages/CameraPage'
import ReportsPage from './pages/ReportsPage'
import ClassSectionPage from './pages/ClassSectionPage'
import SessionMasterPage from './pages/SessionMasterPage'

function AppShell({ children }) {
  return (
    <div className="flex h-screen overflow-hidden bg-gray-50">
      <Sidebar />
      <main className="flex-1 overflow-y-auto">
        {children}
      </main>
    </div>
  )
}

export default function App() {
  const { token, setUser } = useStore()

  useEffect(() => {
    if (token) {
      getMe().then((res) => setUser(res.data)).catch(() => {})
    }
  }, [token, setUser])

  return (
    <BrowserRouter>
      <Toaster position="top-right" toastOptions={{ duration: 3500 }} />
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route
          path="/"
          element={
            <ProtectedRoute>
              <AppShell>
                <DashboardPage />
              </AppShell>
            </ProtectedRoute>
          }
        />
        <Route
          path="/students"
          element={
            <ProtectedRoute>
              <AppShell>
                <StudentsPage />
              </AppShell>
            </ProtectedRoute>
          }
        />
        <Route
          path="/attendance"
          element={
            <ProtectedRoute>
              <AppShell>
                <AttendancePage />
              </AppShell>
            </ProtectedRoute>
          }
        />
        <Route
          path="/camera"
          element={
            <ProtectedRoute>
              <AppShell>
                <CameraPage />
              </AppShell>
            </ProtectedRoute>
          }
        />
        <Route
          path="/reports"
          element={
            <ProtectedRoute>
              <AppShell>
                <ReportsPage />
              </AppShell>
            </ProtectedRoute>
          }
        />
        <Route
          path="/master/class-section"
          element={
            <ProtectedRoute>
              <AppShell>
                <ClassSectionPage />
              </AppShell>
            </ProtectedRoute>
          }
        />
        <Route
          path="/master/sessions"
          element={
            <ProtectedRoute>
              <AppShell>
                <SessionMasterPage />
              </AppShell>
            </ProtectedRoute>
          }
        />
        <Route
          path="/master/sessions"
          element={
            <ProtectedRoute>
              <AppShell>
                <SessionMasterPage />
              </AppShell>
            </ProtectedRoute>
          }
        />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  )
}
