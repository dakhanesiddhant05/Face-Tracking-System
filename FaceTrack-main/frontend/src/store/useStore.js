import { create } from 'zustand'

const useStore = create((set) => ({
  // ── Auth ──────────────────────────────────────────────────────────────────
  user: null,
  token: localStorage.getItem('access_token'),

  setUser: (user) => set({ user }),
  setToken: (token) => {
    if (token) localStorage.setItem('access_token', token)
    else localStorage.removeItem('access_token')
    set({ token })
  },
  logout: () => {
    localStorage.removeItem('access_token')
    set({ user: null, token: null })
  },

  // ── Data ──────────────────────────────────────────────────────────────────
  students: [],
  analytics: null,

  setStudents: (students) => set({ students }),
  setAnalytics: (analytics) => set({ analytics }),
}))

export default useStore
