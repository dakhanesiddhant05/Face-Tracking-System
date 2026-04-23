import axios from 'axios'

// Call the backend directly on port 8000 — same host, same as the WebSocket URL.
// CORS on the backend allows all localhost origins so no proxy needed.
const API_BASE = `http://${window.location.hostname}:8000`

const api = axios.create({
  baseURL: API_BASE,
  timeout: 15000,
})

// Attach JWT token to every request
api.interceptors.request.use((config) => {
  const token = localStorage.getItem('access_token')
  if (token) {
    config.headers.Authorization = `Bearer ${token}`
  }
  return config
})

// Global 401 handler
api.interceptors.response.use(
  (res) => res,
  (err) => {
    if (err.response?.status === 401) {
      localStorage.removeItem('access_token')
      window.location.href = '/login'
    }
    return Promise.reject(err)
  }
)

export default api

// ── Auth ────────────────────────────────────────────────────────────────────
export const loginUser = (username, password) => {
  const params = new URLSearchParams()
  params.append('username', username)
  params.append('password', password)
  return api.post('/api/auth/login', params)
}
export const getMe = () => api.get('/api/auth/me')
export const registerUser = (data) => api.post('/api/auth/register', data)
export const registerFirstAdmin = (data) => api.post('/api/auth/register/first-admin', data)
export const getUsers = () => api.get('/api/auth/users')

// ── Students ────────────────────────────────────────────────────────────────
export const getStudents = (params) => api.get('/api/students', { params })
export const getStudent = (id) => api.get(`/api/students/${id}`)
export const createStudent = (formData) =>
  api.post('/api/students', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  })
export const updateStudent = (id, data) => api.put(`/api/students/${id}`, data)
export const deleteStudent = (id) => api.delete(`/api/students/${id}`)
export const updateStudentPhoto = (id, formData) =>
  api.post(`/api/students/${id}/photo`, formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  })
export const enrollFaces = (id, formData) =>
  api.post(`/api/students/${id}/enroll-faces`, formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  })

// ── Attendance ──────────────────────────────────────────────────────────────
export const getAttendance = (params) => api.get('/api/attendance', { params })
export const getTodayAttendance = (params) =>
  api.get('/api/attendance/today', { params })
export const processImage = (formData) =>
  api.post('/api/attendance/process-image', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  })
export const markDirect = (data) => api.post('/api/attendance/mark-direct', data)
export const updateAttendance = (id, data) => api.put(`/api/attendance/${id}`, data)

// ── Reports & Analytics ─────────────────────────────────────────────────────
export const getAnalytics = () => api.get('/api/reports/analytics')
export const downloadExcel = (params) =>
  api.get('/api/reports/download/excel', { params, responseType: 'blob' })
export const downloadPdf = (params) =>
  api.get('/api/reports/download/pdf', { params, responseType: 'blob' })

// ── Session Master ───────────────────────────────────────────────────────────
export const getSessions = (params) => api.get('/api/master/sessions', { params })
export const getActiveSession = () => api.get('/api/master/sessions/active-now')
export const createSession = (data) => api.post('/api/master/sessions', data)
export const updateSession = (id, data) => api.put(`/api/master/sessions/${id}`, data)
export const deleteSession = (id) => api.delete(`/api/master/sessions/${id}`)
export const getClasses = () => api.get('/api/master/classes')
export const createClass = (data) => api.post('/api/master/classes', data)
export const updateClass = (id, data) => api.put(`/api/master/classes/${id}`, data)
export const deleteClass = (id) => api.delete(`/api/master/classes/${id}`)
export const getSections = (classId) => api.get(`/api/master/classes/${classId}/sections`)
export const createSection = (classId, data) => api.post(`/api/master/classes/${classId}/sections`, { ...data, class_id: classId })
export const updateSection = (sectionId, data) => api.put(`/api/master/sections/${sectionId}`, data)
export const deleteSection = (sectionId) => api.delete(`/api/master/sections/${sectionId}`)

