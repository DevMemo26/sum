import { useEffect, useState } from 'react'
import axios from 'axios'

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || '',
})

interface ScheduleSlot {
  id: string
  dayOfWeek: number
  startTime: number
  endTime: number
}

interface Section {
  id: string
  code: string
  professor: string
  schedules: ScheduleSlot[]
}

interface Course {
  id: string
  name: string
  code: string
  sections: Section[]
}

interface Combination {
  id: string
  name: string
  code: string
  section: {
    id: string
    code: string
    professor: string
    schedules: ScheduleSlot[]
  }
}

const DAYS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo']
const COLORS = [
  'bg-indigo-500',
  'bg-emerald-500',
  'bg-rose-500',
  'bg-amber-500',
  'bg-sky-500',
  'bg-fuchsia-500',
  'bg-lime-600',
  'bg-orange-500',
  'bg-cyan-500',
  'bg-pink-500',
]

const HOUR_START = 7
const HOUR_END = 22

function formatHour(value: number) {
  const h = Math.floor(value)
  const m = Math.round((value - h) * 60)
  return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}`
}

function parseHour(str: string) {
  const [h, m] = str.split(':').map(Number)
  return (h ?? 0) + ((m ?? 0) / 60)
}

export default function App() {
  const [courses, setCourses] = useState<Course[]>([])
  const [combinations, setCombinations] = useState<Combination[][]>([])
  const [currentComboIdx, setCurrentComboIdx] = useState(0)
  const [activeTab, setActiveTab] = useState<'courses' | 'combinations'>('courses')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const [newCourseName, setNewCourseName] = useState('')
  const [newCourseCode, setNewCourseCode] = useState('')

  const [expandedCourse, setExpandedCourse] = useState<string | null>(null)
  const [newSectionCode, setNewSectionCode] = useState<Record<string, string>>({})
  const [newSectionProf, setNewSectionProf] = useState<Record<string, string>>({})
  const [scheduleDrafts, setScheduleDrafts] = useState<Record<string, ScheduleSlot[]>>({})

  useEffect(() => {
    loadCourses()
  }, [])

  async function loadCourses() {
    try {
      const res = await api.get<Course[]>('/api/courses')
      setCourses(res.data)
    } catch (err) {
      setError('No se pudo cargar los cursos. Asegúrate que el backend esté corriendo.')
    }
  }

  async function addCourse() {
    if (!newCourseName.trim() || !newCourseCode.trim()) return
    try {
      const res = await api.post<Course>('/api/courses', {
        name: newCourseName.trim(),
        code: newCourseCode.trim().toUpperCase(),
      })
      setCourses([...courses, res.data])
      setNewCourseName('')
      setNewCourseCode('')
    } catch (err) {
      setError('Error creando curso. Revisa que el código no esté repetido.')
    }
  }

  async function deleteCourse(id: string) {
    try {
      await api.delete(`/api/courses/${id}`)
      setCourses(courses.filter((c) => c.id !== id))
    } catch (err) {
      setError('Error eliminando curso')
    }
  }

  function getDraft(courseId: string): ScheduleSlot[] {
    return scheduleDrafts[courseId] ?? []
  }

  function addScheduleDraft(courseId: string) {
    const draft = getDraft(courseId)
    setScheduleDrafts({
      ...scheduleDrafts,
      [courseId]: [
        ...draft,
        { id: crypto.randomUUID(), dayOfWeek: 0, startTime: 8, endTime: 10 },
      ],
    })
  }

  function updateDraftField(
    courseId: string,
    idx: number,
    field: 'dayOfWeek' | 'startTime' | 'endTime',
    value: number
  ) {
    const draft = [...getDraft(courseId)]
    const item = { ...draft[idx]! }
    item[field] = value
    draft[idx] = item
    setScheduleDrafts({ ...scheduleDrafts, [courseId]: draft })
  }

  function removeDraft(courseId: string, idx: number) {
    const draft = getDraft(courseId).filter((_, i) => i !== idx)
    setScheduleDrafts({ ...scheduleDrafts, [courseId]: draft })
  }

  async function addSection(courseId: string) {
    const code = (newSectionCode[courseId] ?? '').trim()
    const professor = (newSectionProf[courseId] ?? '').trim()
    if (!code || !professor) {
      setError('Ingresa código de sección y profesor')
      return
    }
    const schedules = getDraft(courseId).map((s) => ({
      dayOfWeek: s.dayOfWeek,
      startTime: s.startTime,
      endTime: s.endTime,
    }))
    if (schedules.length === 0) {
      setError('Agrega al menos un horario para la sección')
      return
    }
    try {
      const res = await api.post<Section>(`/api/courses/${courseId}/sections`, {
        code,
        professor,
        schedules,
      })
      setCourses(
        courses.map((c) =>
          c.id === courseId ? { ...c, sections: [...c.sections, res.data] } : c
        )
      )
      setNewSectionCode({ ...newSectionCode, [courseId]: '' })
      setNewSectionProf({ ...newSectionProf, [courseId]: '' })
      setScheduleDrafts({ ...scheduleDrafts, [courseId]: [] })
    } catch (err) {
      setError('Error creando sección')
    }
  }

  async function deleteSection(courseId: string, sectionId: string) {
    try {
      await api.delete(`/api/sections/${sectionId}`)
      setCourses(
        courses.map((c) =>
          c.id === courseId
            ? { ...c, sections: c.sections.filter((s) => s.id !== sectionId) }
            : c
        )
      )
    } catch (err) {
      setError('Error eliminando sección')
    }
  }

  async function generateCombinations() {
    setLoading(true)
    setError(null)
    try {
      const res = await api.get('/api/combinations', { params: { limit: 100 } })
      setCombinations(res.data.combinations)
      setCurrentComboIdx(0)
      if (res.data.combinations.length === 0) {
        setError(
          res.data.message ||
            'No se encontraron combinaciones sin choques. Revisa los horarios de las secciones.'
        )
      } else {
        setActiveTab('combinations')
      }
    } catch (err) {
      setError('Error generando combinaciones')
    } finally {
      setLoading(false)
    }
  }

  const currentCombo = combinations[currentComboIdx]
  const courseColorMap = new Map<string, string>()
  if (currentCombo) {
    currentCombo.forEach((entry, i) => {
      courseColorMap.set(entry.id, COLORS[i % COLORS.length]!)
    })
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="bg-gradient-to-r from-indigo-600 to-sky-600 text-white shadow-lg">
        <div className="max-w-7xl mx-auto px-6 py-8">
          <h1 className="text-3xl font-bold mb-2">📚 Generador de Horarios</h1>
          <p className="opacity-90">
            Ingresa tus cursos con sus secciones y genera todas las combinaciones posibles sin
            choques de horario.
          </p>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-6 py-8">
        {error && (
          <div className="mb-6 bg-rose-50 border border-rose-200 text-rose-700 px-4 py-3 rounded-lg flex justify-between items-center">
            <span>{error}</span>
            <button
              onClick={() => setError(null)}
              className="text-rose-500 hover:text-rose-700 font-bold ml-4"
            >
              ✕
            </button>
          </div>
        )}

        <div className="flex gap-2 mb-6 border-b border-slate-200">
          <button
            onClick={() => setActiveTab('courses')}
            className={`px-6 py-3 font-semibold border-b-2 transition ${
              activeTab === 'courses'
                ? 'border-indigo-600 text-indigo-600'
                : 'border-transparent text-slate-500 hover:text-slate-700'
            }`}
          >
            📖 Cursos y Secciones ({courses.length})
          </button>
          <button
            onClick={() => setActiveTab('combinations')}
            className={`px-6 py-3 font-semibold border-b-2 transition ${
              activeTab === 'combinations'
                ? 'border-indigo-600 text-indigo-600'
                : 'border-transparent text-slate-500 hover:text-slate-700'
            }`}
          >
            ✨ Combinaciones ({combinations.length})
          </button>
        </div>

        <div className="mb-6 flex justify-end">
          <button
            onClick={generateCombinations}
            disabled={loading || courses.length === 0}
            className="bg-gradient-to-r from-indigo-600 to-sky-600 text-white px-6 py-3 rounded-lg font-semibold shadow hover:shadow-lg transition disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {loading ? '⏳ Generando...' : '🔮 Generar Combinaciones'}
          </button>
        </div>

        {activeTab === 'courses' && (
          <>
            <section className="bg-white rounded-xl shadow p-6 mb-8 border border-slate-200">
              <h2 className="text-xl font-bold mb-4 text-slate-800">➕ Agregar nuevo curso</h2>
              <div className="grid grid-cols-1 md:grid-cols-4 gap-4 items-end">
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">
                    Nombre del curso
                  </label>
                  <input
                    type="text"
                    value={newCourseName}
                    onChange={(e) => setNewCourseName(e.target.value)}
                    placeholder="Ej: Cálculo I"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Código</label>
                  <input
                    type="text"
                    value={newCourseCode}
                    onChange={(e) => setNewCourseCode(e.target.value)}
                    placeholder="Ej: MA101"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none"
                  />
                </div>
                <div className="md:col-span-2">
                  <button
                    onClick={addCourse}
                    className="w-full md:w-auto bg-emerald-600 text-white px-6 py-2 rounded-lg font-semibold hover:bg-emerald-700 transition"
                  >
                    Agregar curso
                  </button>
                </div>
              </div>
            </section>

            <div className="grid grid-cols-1 gap-6">
              {courses.length === 0 && (
                <div className="bg-white rounded-xl shadow p-12 text-center border border-slate-200">
                  <p className="text-4xl mb-4">🎓</p>
                  <p className="text-slate-500 text-lg">
                    Aún no tienes cursos. Agrega tu primer curso arriba.
                  </p>
                </div>
              )}
              {courses.map((course) => (
                <div
                  key={course.id}
                  className="bg-white rounded-xl shadow border border-slate-200 overflow-hidden"
                >
                  <div
                    className="p-5 flex justify-between items-center bg-gradient-to-r from-slate-50 to-white cursor-pointer"
                    onClick={() =>
                      setExpandedCourse(expandedCourse === course.id ? null : course.id)
                    }
                  >
                    <div>
                      <h3 className="text-lg font-bold text-slate-800">
                        <span className="bg-indigo-100 text-indigo-700 px-2 py-0.5 rounded mr-2 text-sm">
                          {course.code}
                        </span>
                        {course.name}
                      </h3>
                      <p className="text-sm text-slate-500 mt-1">
                        {course.sections.length} secciones registradas
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={(e) => {
                          e.stopPropagation()
                          deleteCourse(course.id)
                        }}
                        className="text-rose-500 hover:text-rose-700 px-3 py-1 rounded hover:bg-rose-50 text-sm font-semibold"
                      >
                        🗑 Eliminar
                      </button>
                      <span className="text-slate-400 text-xl">
                        {expandedCourse === course.id ? '▲' : '▼'}
                      </span>
                    </div>
                  </div>

                  {expandedCourse === course.id && (
                    <div className="p-5 border-t border-slate-200 space-y-6">
                      <section className="bg-slate-50 rounded-lg p-4 border border-slate-200">
                        <h4 className="font-semibold text-slate-700 mb-3">
                          ➕ Agregar nueva sección a este curso
                        </h4>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
                          <div>
                            <label className="block text-sm font-medium text-slate-700 mb-1">
                              Código de sección
                            </label>
                            <input
                              type="text"
                              value={newSectionCode[course.id] ?? ''}
                              onChange={(e) =>
                                setNewSectionCode({
                                  ...newSectionCode,
                                  [course.id]: e.target.value,
                                })
                              }
                              placeholder="Ej: A1, B2, 501"
                              className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none"
                            />
                          </div>
                          <div>
                            <label className="block text-sm font-medium text-slate-700 mb-1">
                              Profesor
                            </label>
                            <input
                              type="text"
                              value={newSectionProf[course.id] ?? ''}
                              onChange={(e) =>
                                setNewSectionProf({
                                  ...newSectionProf,
                                  [course.id]: e.target.value,
                                })
                              }
                              placeholder="Ej: Dr. Pérez"
                              className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none"
                            />
                          </div>
                        </div>

                        <div className="mb-4">
                          <div className="flex justify-between items-center mb-2">
                            <label className="block text-sm font-medium text-slate-700">
                              Horarios de la sección
                            </label>
                            <button
                              onClick={() => addScheduleDraft(course.id)}
                              className="text-xs bg-indigo-100 text-indigo-700 px-3 py-1 rounded hover:bg-indigo-200 font-semibold"
                            >
                              + Agregar horario
                            </button>
                          </div>
                          <div className="space-y-2">
                            {getDraft(course.id).length === 0 && (
                              <p className="text-slate-400 text-sm italic">
                                Aún no hay horarios agregados.
                              </p>
                            )}
                            {getDraft(course.id).map((s, idx) => (
                              <div
                                key={idx}
                                className="grid grid-cols-4 gap-2 items-center bg-white p-2 rounded border border-slate-200"
                              >
                                <select
                                  value={s.dayOfWeek}
                                  onChange={(e) =>
                                    updateDraftField(
                                      course.id,
                                      idx,
                                      'dayOfWeek',
                                      Number(e.target.value)
                                    )
                                  }
                                  className="px-2 py-1 border border-slate-300 rounded text-sm"
                                >
                                  {DAYS.map((d, i) => (
                                    <option key={i} value={i}>
                                      {d}
                                    </option>
                                  ))}
                                </select>
                                <input
                                  type="time"
                                  value={formatHour(s.startTime)}
                                  onChange={(e) =>
                                    updateDraftField(
                                      course.id,
                                      idx,
                                      'startTime',
                                      parseHour(e.target.value)
                                    )
                                  }
                                  className="px-2 py-1 border border-slate-300 rounded text-sm"
                                />
                                <input
                                  type="time"
                                  value={formatHour(s.endTime)}
                                  onChange={(e) =>
                                    updateDraftField(
                                      course.id,
                                      idx,
                                      'endTime',
                                      parseHour(e.target.value)
                                    )
                                  }
                                  className="px-2 py-1 border border-slate-300 rounded text-sm"
                                />
                                <button
                                  onClick={() => removeDraft(course.id, idx)}
                                  className="text-rose-500 hover:text-rose-700 text-sm font-semibold"
                                >
                                  ✕ Eliminar
                                </button>
                              </div>
                            ))}
                          </div>
                        </div>

                        <button
                          onClick={() => addSection(course.id)}
                          className="bg-indigo-600 text-white px-5 py-2 rounded-lg font-semibold hover:bg-indigo-700 transition"
                        >
                          Guardar sección
                        </button>
                      </section>

                      <section>
                        <h4 className="font-semibold text-slate-700 mb-3">
                          📋 Secciones existentes
                        </h4>
                        {course.sections.length === 0 ? (
                          <p className="text-slate-400 text-sm italic">
                            Este curso no tiene secciones aún.
                          </p>
                        ) : (
                          <div className="grid grid-cols-1 gap-3">
                            {course.sections.map((section) => (
                              <div
                                key={section.id}
                                className="p-4 border border-slate-200 rounded-lg bg-white"
                              >
                                <div className="flex justify-between items-start mb-2">
                                  <div>
                                    <span className="font-bold text-indigo-700">
                                      Sección {section.code}
                                    </span>
                                    <span className="text-slate-600 ml-3">
                                      👨‍🏫 {section.professor}
                                    </span>
                                  </div>
                                  <button
                                    onClick={() => deleteSection(course.id, section.id)}
                                    className="text-rose-500 hover:text-rose-700 text-sm font-semibold"
                                  >
                                    🗑
                                  </button>
                                </div>
                                <div className="flex flex-wrap gap-2">
                                  {section.schedules.map((sch) => (
                                    <span
                                      key={sch.id}
                                      className="bg-slate-100 px-3 py-1 rounded text-sm text-slate-700"
                                    >
                                      {DAYS[sch.dayOfWeek]!}{' '}
                                      <span className="font-mono">
                                        {formatHour(sch.startTime)}-{formatHour(sch.endTime)}
                                      </span>
                                    </span>
                                  ))}
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </section>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </>
        )}

        {activeTab === 'combinations' && (
          <>
            {combinations.length === 0 ? (
              <div className="bg-white rounded-xl shadow p-12 text-center border border-slate-200">
                <p className="text-4xl mb-4">🧮</p>
                <p className="text-slate-500 text-lg">
                  Aún no hay combinaciones. Haz clic en "Generar Combinaciones" para empezar.
                </p>
              </div>
            ) : (
              <>
                <div className="bg-white rounded-xl shadow p-4 mb-6 border border-slate-200 flex flex-wrap justify-between items-center gap-4">
                  <div>
                    <p className="text-sm text-slate-500">Combinación</p>
                    <p className="text-2xl font-bold text-indigo-600">
                      {currentComboIdx + 1} <span className="text-slate-400 text-lg">/ {combinations.length}</span>
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <button
                      onClick={() => setCurrentComboIdx(0)}
                      disabled={currentComboIdx === 0}
                      className="px-3 py-2 border border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-40"
                    >
                      ⏮
                    </button>
                    <button
                      onClick={() => setCurrentComboIdx((i) => Math.max(0, i - 1))}
                      disabled={currentComboIdx === 0}
                      className="px-3 py-2 border border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-40"
                    >
                      ◀ Anterior
                    </button>
                    <button
                      onClick={() =>
                        setCurrentComboIdx((i) => Math.min(combinations.length - 1, i + 1))
                      }
                      disabled={currentComboIdx === combinations.length - 1}
                      className="px-3 py-2 border border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-40"
                    >
                      Siguiente ▶
                    </button>
                    <button
                      onClick={() => setCurrentComboIdx(combinations.length - 1)}
                      disabled={currentComboIdx === combinations.length - 1}
                      className="px-3 py-2 border border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-40"
                    >
                      ⏭
                    </button>
                  </div>
                </div>

                {currentCombo && (
                  <>
                    <div className="bg-white rounded-xl shadow mb-6 border border-slate-200 overflow-hidden">
                      <div className="overflow-x-auto">
                        <table className="w-full text-sm border-collapse">
                          <thead>
                            <tr className="bg-slate-100">
                              <th className="p-2 border border-slate-200 w-20 sticky left-0 bg-slate-100 z-10">
                                Hora
                              </th>
                              {DAYS.slice(0, 6).map((d) => (
                                <th key={d} className="p-2 border border-slate-200 w-40 min-w-40">
                                  {d}
                                </th>
                              ))}
                            </tr>
                          </thead>
                          <tbody>
                            {Array.from({ length: HOUR_END - HOUR_START }).map((_, hourIdx) => {
                              const hour = HOUR_START + hourIdx
                              return (
                                <tr key={hourIdx} className="h-14">
                                  <td className="p-2 border border-slate-200 text-xs font-mono text-slate-600 sticky left-0 bg-white z-10 text-right">
                                    {formatHour(hour)}
                                  </td>
                                  {DAYS.slice(0, 6).map((_, dayIdx) => {
                                    const block = currentCombo.find((entry) =>
                                      entry.section.schedules.some(
                                        (s) =>
                                          s.dayOfWeek === dayIdx &&
                                          s.startTime <= hour &&
                                          hour + 1 <= s.endTime
                                      )
                                    )
                                    const isStart = block?.section.schedules.find(
                                      (s) =>
                                        s.dayOfWeek === dayIdx &&
                                        Math.abs(s.startTime - hour) < 0.01
                                    )
                                    const rowspan = isStart
                                      ? Math.round(
                                          (isStart.endTime - isStart.startTime) * 2
                                        )
                                      : 1
                                    if (block && !isStart) return null
                                    return (
                                      <td
                                        key={dayIdx}
                                        className="border border-slate-200 p-1 align-top"
                                        rowSpan={block ? Math.max(1, rowspan) : 1}
                                      >
                                        {block && (
                                          <div
                                            className={`h-full rounded-lg ${
                                              courseColorMap.get(block.id)
                                            } text-white p-2 shadow-sm`}
                                            style={{
                                              minHeight: Math.max(
                                                52,
                                                (isStart?.endTime! - isStart?.startTime!) *
                                                  52 -
                                                  6
                                              ),
                                            }}
                                          >
                                            <p className="font-bold text-xs leading-tight">
                                              {block.code}
                                            </p>
                                            <p className="text-[10px] opacity-90 leading-tight">
                                              {block.name}
                                            </p>
                                            <p className="text-[10px] opacity-80 mt-1">
                                              §{block.section.code} · {block.section.professor}
                                            </p>
                                          </div>
                                        )}
                                      </td>
                                    )
                                  })}
                                </tr>
                              )
                            })}
                          </tbody>
                        </table>
                      </div>
                    </div>

                    <div className="bg-white rounded-xl shadow p-5 border border-slate-200">
                      <h3 className="font-bold text-slate-800 mb-4">🧾 Resumen de cursos</h3>
                      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                        {currentCombo.map((entry) => (
                          <div
                            key={entry.id}
                            className="p-3 rounded-lg border border-slate-200 bg-white"
                          >
                            <div className="flex items-center gap-3 mb-2">
                              <div
                                className={`w-4 h-4 rounded ${courseColorMap.get(entry.id)}`}
                              ></div>
                              <div className="flex-1">
                                <p className="font-bold text-sm text-slate-800">
                                  {entry.code} · {entry.name}
                                </p>
                                <p className="text-xs text-slate-500">
                                  Sección <strong>{entry.section.code}</strong> ·{' '}
                                  {entry.section.professor}
                                </p>
                              </div>
                            </div>
                            <div className="flex flex-wrap gap-1 ml-7">
                              {entry.section.schedules.map((s, i) => (
                                <span
                                  key={i}
                                  className="bg-slate-50 text-slate-600 px-2 py-0.5 rounded text-xs"
                                >
                                  {DAYS[s.dayOfWeek]!}{' '}
                                  <span className="font-mono">
                                    {formatHour(s.startTime)}-{formatHour(s.endTime)}
                                  </span>
                                </span>
                              ))}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </>
                )}
              </>
            )}
          </>
        )}
      </main>

      <footer className="max-w-7xl mx-auto px-6 py-10 text-center text-slate-400 text-sm">
        Hecho para estudiantes de ingeniería 🛠
      </footer>
    </div>
  )
}
