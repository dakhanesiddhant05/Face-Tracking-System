import { useEffect, useState } from 'react'
import toast from 'react-hot-toast'
import { School, Pencil, Trash2, Plus, X, ChevronDown, ChevronRight } from 'lucide-react'
import {
  getClasses,
  createClass,
  updateClass,
  deleteClass,
  createSection,
  updateSection,
  deleteSection,
} from '../services/api'
import useStore from '../store/useStore'

export default function ClassSectionPage() {
  const { user } = useStore()
  const isAdmin = user?.role === 'admin'

  const [classes, setClasses] = useState([])
  const [loading, setLoading] = useState(true)

  // class form
  const [classForm, setClassForm] = useState({ name: '' })
  const [editingClass, setEditingClass] = useState(null) // id

  // section form
  const [sectionForm, setSectionForm] = useState({ name: '', class_id: '' })
  const [editingSection, setEditingSection] = useState(null) // { id, class_id }

  // expanded class accordion
  const [expandedClass, setExpandedClass] = useState(null)

  async function fetchClasses() {
    try {
      const res = await getClasses()
      setClasses(res.data)
    } catch {
      toast.error('Failed to load classes')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { fetchClasses() }, [])

  // ── Class actions ──────────────────────────────────────────────────────────
  async function handleSaveClass(e) {
    e.preventDefault()
    if (!classForm.name.trim()) return
    try {
      if (editingClass) {
        await updateClass(editingClass, { name: classForm.name.trim() })
        toast.success('Class updated')
      } else {
        await createClass({ name: classForm.name.trim() })
        toast.success('Class created')
      }
      setClassForm({ name: '' })
      setEditingClass(null)
      fetchClasses()
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Error saving class')
    }
  }

  function startEditClass(cls) {
    setEditingClass(cls.id)
    setClassForm({ name: cls.name })
  }

  async function handleDeleteClass(id) {
    if (!window.confirm('Delete this class and all its sections?')) return
    try {
      await deleteClass(id)
      toast.success('Class deleted')
      fetchClasses()
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Error deleting class')
    }
  }

  // ── Section actions ────────────────────────────────────────────────────────
  async function handleSaveSection(e, classId) {
    e.preventDefault()
    if (!sectionForm.name.trim()) return
    try {
      if (editingSection) {
        await updateSection(editingSection.id, {
          name: sectionForm.name.trim(),
          class_id: editingSection.class_id,
        })
        toast.success('Section updated')
      } else {
        await createSection(classId, { name: sectionForm.name.trim() })
        toast.success('Section created')
      }
      setSectionForm({ name: '', class_id: '' })
      setEditingSection(null)
      fetchClasses()
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Error saving section')
    }
  }

  function startEditSection(sec) {
    setEditingSection({ id: sec.id, class_id: sec.class_id })
    setSectionForm({ name: sec.name, class_id: sec.class_id })
    setExpandedClass(sec.class_id)
  }

  async function handleDeleteSection(id) {
    if (!window.confirm('Delete this section?')) return
    try {
      await deleteSection(id)
      toast.success('Section deleted')
      fetchClasses()
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Error deleting section')
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center h-full">
        <p className="text-slate-500">Loading...</p>
      </div>
    )
  }

  return (
    <div className="p-6 max-w-4xl mx-auto">
      <h1 className="text-2xl font-bold text-slate-800 mb-1">Class & Section Master</h1>
      <p className="text-slate-500 text-sm mb-6">Manage classes and their sections</p>

      {/* Add / Edit Class Form */}
      {isAdmin && (
        <form
          onSubmit={handleSaveClass}
          className="flex gap-3 items-end mb-8 bg-white border border-slate-200 rounded-xl p-4 shadow-sm"
        >
          <div className="flex-1">
            <label className="block text-xs font-medium text-slate-600 mb-1">
              {editingClass ? 'Edit Class Name' : 'New Class Name'}
            </label>
            <input
              type="text"
              value={classForm.name}
              onChange={(e) => setClassForm({ name: e.target.value })}
              placeholder="e.g. Class 10"
              className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              required
            />
          </div>
          <button
            type="submit"
            className="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm font-medium hover:bg-blue-700 transition"
          >
            {editingClass ? 'Update Class' : 'Add Class'}
          </button>
          {editingClass && (
            <button
              type="button"
              onClick={() => { setEditingClass(null); setClassForm({ name: '' }) }}
              className="px-4 py-2 bg-slate-200 text-slate-700 rounded-lg text-sm font-medium hover:bg-slate-300 transition"
            >
              Cancel
            </button>
          )}
        </form>
      )}

      {/* Classes List */}
      {classes.length === 0 ? (
        <div className="text-center py-16 text-slate-400">
          <School size={40} className="mx-auto mb-3 opacity-40" />
          <p>No classes added yet.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {classes.map((cls) => {
            const isExpanded = expandedClass === cls.id
            const isEditingThisSection =
              editingSection && editingSection.class_id === cls.id

            return (
              <div
                key={cls.id}
                className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden"
              >
                {/* Class row */}
                <div className="flex items-center justify-between px-4 py-3">
                  <button
                    className="flex items-center gap-2 text-left font-semibold text-slate-800 hover:text-blue-600 transition flex-1"
                    onClick={() => setExpandedClass(isExpanded ? null : cls.id)}
                  >
                    {isExpanded ? <ChevronDown size={14} className="text-slate-400" /> : <ChevronRight size={14} className="text-slate-400" />}
                    {cls.name}
                    <span className="ml-2 text-xs font-normal text-slate-400">
                      {cls.sections.length} section{cls.sections.length !== 1 ? 's' : ''}
                    </span>
                  </button>
                  {isAdmin && (
                    <div className="flex gap-2 shrink-0">
                      <button
                        onClick={() => startEditClass(cls)}
                        className="text-xs px-3 py-1 rounded-lg bg-slate-100 text-slate-600 hover:bg-blue-100 hover:text-blue-700 transition flex items-center gap-1"
                      >
                        <Pencil size={12} /> Edit
                      </button>
                      <button
                        onClick={() => handleDeleteClass(cls.id)}
                        className="text-xs px-3 py-1 rounded-lg bg-slate-100 text-red-500 hover:bg-red-100 transition flex items-center gap-1"
                      >
                        <Trash2 size={12} /> Delete
                      </button>
                    </div>
                  )}
                </div>

                {/* Sections accordion */}
                {isExpanded && (
                  <div className="border-t border-slate-100 bg-slate-50 px-4 py-3">
                    {/* Section rows */}
                    {cls.sections.length === 0 ? (
                      <p className="text-sm text-slate-400 mb-3">No sections yet.</p>
                    ) : (
                      <div className="flex flex-wrap gap-2 mb-3">
                        {cls.sections.map((sec) => (
                          <div
                            key={sec.id}
                            className="flex items-center gap-2 bg-white border border-slate-200 rounded-lg px-3 py-1.5 text-sm"
                          >
                            <span className="font-medium text-slate-700">{sec.name}</span>
                            {isAdmin && (
                              <>
                                <button
                                  onClick={() => startEditSection(sec)}
                                  className="text-blue-500 hover:text-blue-700"
                                >
                                  <Pencil size={12} />
                                </button>
                                <button
                                  onClick={() => handleDeleteSection(sec.id)}
                                  className="text-red-400 hover:text-red-600"
                                >
                                  <X size={12} />
                                </button>
                              </>
                            )}
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Add / Edit Section Form */}
                    {isAdmin && (
                      <form
                        onSubmit={(e) => handleSaveSection(e, cls.id)}
                        className="flex gap-2 items-end"
                      >
                        <div>
                          <label className="block text-xs text-slate-500 mb-1">
                            {isEditingThisSection ? 'Edit Section' : 'Add Section'}
                          </label>
                          <input
                            type="text"
                            value={
                              (isEditingThisSection || (!editingSection && sectionForm.class_id === cls.id))
                                ? sectionForm.name
                                : ''
                            }
                            onChange={(e) =>
                              setSectionForm({ name: e.target.value, class_id: cls.id })
                            }
                            onFocus={() =>
                              !editingSection && setSectionForm((f) => ({ ...f, class_id: cls.id }))
                            }
                            placeholder="e.g. A"
                            className="border border-slate-300 rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 w-28"
                            required
                          />
                        </div>
                        <button
                          type="submit"
                          className="px-3 py-1.5 bg-blue-600 text-white rounded-lg text-sm hover:bg-blue-700 transition flex items-center gap-1"
                        >
                          {isEditingThisSection ? <><Pencil size={12} /> Update</> : <><Plus size={12} /> Add</>}
                        </button>
                        {isEditingThisSection && (
                          <button
                            type="button"
                            onClick={() => {
                              setEditingSection(null)
                              setSectionForm({ name: '', class_id: '' })
                            }}
                            className="px-3 py-1.5 bg-slate-200 text-slate-700 rounded-lg text-sm hover:bg-slate-300 transition"
                          >
                            Cancel
                          </button>
                        )}
                      </form>
                    )}
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
