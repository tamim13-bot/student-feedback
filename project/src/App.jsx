import { useEffect, useRef, useState } from 'react'
import { BarChart3, CheckCircle2, FileSpreadsheet, Filter, LoaderCircle, MessageSquareText, RotateCcw, Send, Trash2, UploadCloud, Users, X } from 'lucide-react'
import { SentimentCharts } from './components/SentimentCharts.jsx'

const API = import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:5000/api'
const emptyStats = { totalCount: 0, averageConfidence: 0, sentimentBreakdown: { Positive: { count: 0, percentage: 0, averageConfidence: 0 }, Negative: { count: 0, percentage: 0, averageConfidence: 0 }, Neutral: { count: 0, percentage: 0, averageConfidence: 0 } }, courseBreakdown: [], teacherBreakdown: [] }
const inputClass = 'rounded-xl border border-slate-200 bg-white px-3 py-2.5 font-normal outline-none focus:border-indigo-400 focus:ring-4 focus:ring-indigo-100'

function MetricCard({ label, value, color = 'text-slate-900' }) {
  return <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><p className="text-sm font-medium text-slate-500">{label}</p><p className={`mt-2 text-3xl font-bold ${color}`}>{value}</p></article>
}

export default function App() {
  const [text, setText] = useState('')
  const [file, setFile] = useState(null)
  const [courseName, setCourseName] = useState('')
  const [teacherId, setTeacherId] = useState('')
  const [language, setLanguage] = useState('Bangla')
  const [filterCourse, setFilterCourse] = useState('')
  const [filterTeacher, setFilterTeacher] = useState('')
  const [stats, setStats] = useState(emptyStats)
  const [history, setHistory] = useState([])
  const [message, setMessage] = useState(null)
  const [loading, setLoading] = useState(true)
  const [analyzing, setAnalyzing] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [deleting, setDeleting] = useState(null)
  const inputRef = useRef(null)

  const showError = (error) => setMessage({ type: 'error', text: error instanceof Error ? error.message : 'Something went wrong.' })
  const metadata = () => {
    if (!courseName.trim() || !teacherId.trim()) {
      setMessage({ type: 'error', text: 'Course name and teacher ID are required to save the result.' })
      return null
    }
    return { courseName: courseName.trim(), teacherId: teacherId.trim(), language }
  }
  const query = (course = filterCourse, teacher = filterTeacher) => {
    const params = new URLSearchParams()
    if (course.trim()) params.set('courseName', course.trim())
    if (teacher.trim()) params.set('teacherId', teacher.trim())
    return params.toString()
  }
  const loadData = async (course, teacher) => {
    setLoading(true)
    try {
      const suffix = query(course, teacher)
      const [statsResponse, historyResponse] = await Promise.all([
        fetch(`${API}/sentiment/stats${suffix ? `?${suffix}` : ''}`),
        fetch(`${API}/sentiment/history?${suffix ? `${suffix}&` : ''}limit=100`),
      ])
      const statsPayload = await statsResponse.json()
      const historyPayload = await historyResponse.json()
      if (!statsResponse.ok || !statsPayload.success) throw new Error(statsPayload.error?.message ?? 'Could not load analytics.')
      if (!historyResponse.ok || !historyPayload.success) throw new Error(historyPayload.error?.message ?? 'Could not load history.')
      setStats(statsPayload.data); setHistory(historyPayload.data.items)
    } catch (error) { showError(error) } finally { setLoading(false) }
  }
  useEffect(() => { void loadData() }, [])

  const analyze = async (event) => {
    event.preventDefault()
    const details = metadata()
    if (!text.trim() || !details) return
    setAnalyzing(true); setMessage(null)
    try {
      const response = await fetch(`${API}/sentiment/analyze`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text, ...details }) })
      const payload = await response.json()
      if (!response.ok || !payload.success) throw new Error(payload.error?.message ?? 'Analysis failed.')
      setMessage({ type: 'success', text: `Saved: ${payload.data.label} (${Math.round(payload.data.confidence * 100)}% confidence).` })
      setText(''); await loadData()
    } catch (error) { showError(error) } finally { setAnalyzing(false) }
  }
  const chooseFile = (candidate) => {
    if (!candidate) return
    if (!/\.(csv|pdf)$/i.test(candidate.name)) return setMessage({ type: 'error', text: 'Please select a CSV or text-based PDF file.' })
    setFile(candidate); setMessage(null)
  }
  const upload = async () => {
    const details = metadata()
    if (!file || !details) return
    setUploading(true); setMessage(null)
    try {
      const data = new FormData(); data.append('file', file)
      Object.entries(details).forEach(([key, value]) => data.append(key, value))
      const response = await fetch(`${API}/sentiment/upload-file`, { method: 'POST', body: data })
      const payload = await response.json()
      if (!response.ok || !payload.success) throw new Error(payload.error?.message ?? 'File analysis failed.')
      const { processed, storedCount, failed, summary } = payload.data
      setMessage({ type: 'success', text: `${processed} analyzed, ${storedCount} saved${failed ? `, ${failed} failed` : ''}. Positive: ${summary.Positive}, Neutral: ${summary.Neutral}, Negative: ${summary.Negative}.` })
      setFile(null); await loadData()
    } catch (error) { showError(error) } finally { setUploading(false) }
  }
  const deleteOne = async (id) => {
    if (!window.confirm('Delete this feedback history item permanently?')) return
    setDeleting(id)
    try {
      const response = await fetch(`${API}/sentiment/history/${id}`, { method: 'DELETE' })
      const payload = await response.json()
      if (!response.ok || !payload.success) throw new Error(payload.error?.message ?? 'Delete failed.')
      setMessage({ type: 'success', text: 'History item deleted.' }); await loadData()
    } catch (error) { showError(error) } finally { setDeleting(null) }
  }
  const deleteTeacherCourse = async () => {
    if (!filterTeacher.trim() || !filterCourse.trim()) return setMessage({ type: 'error', text: 'Select both Teacher ID and Course name before deleting a group history.' })
    if (!window.confirm(`Delete all feedback for ${filterTeacher} in ${filterCourse}? This cannot be undone.`)) return
    setDeleting('group')
    try {
      const response = await fetch(`${API}/sentiment/history`, { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ teacherId: filterTeacher.trim(), courseName: filterCourse.trim() }) })
      const payload = await response.json()
      if (!response.ok || !payload.success) throw new Error(payload.error?.message ?? 'Delete failed.')
      setMessage({ type: 'success', text: `${payload.data.deleted} history item(s) deleted.` }); await loadData()
    } catch (error) { showError(error) } finally { setDeleting(null) }
  }
  const breakdown = stats.sentimentBreakdown

  return <main className="min-h-screen bg-slate-50 text-slate-900"><div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
    <header className="mb-8 flex items-center gap-4 rounded-3xl bg-gradient-to-br from-slate-950 to-indigo-950 px-6 py-7 text-white shadow-xl"><MessageSquareText size={28} /><div><p className="text-sm text-indigo-200">Student feedback intelligence</p><h1 className="text-2xl font-bold sm:text-3xl">Sentiment Dashboard</h1></div></header>
    {message && <div className={`mb-6 flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm ${message.type === 'success' ? 'border-emerald-200 bg-emerald-50 text-emerald-800' : 'border-rose-200 bg-rose-50 text-rose-800'}`}><span className="flex items-center gap-2">{message.type === 'success' ? <CheckCircle2 size={18} /> : <X size={18} />}{message.text}</span><button onClick={() => setMessage(null)} aria-label="Dismiss message"><X size={16} /></button></div>}
    <section className="mb-8 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><div className="mb-4 flex items-center gap-3"><Users className="text-indigo-600" /><div><h2 className="font-semibold">Feedback details</h2><p className="text-sm text-slate-500">Required to save results and update analytics.</p></div></div><div className="grid gap-4 md:grid-cols-3"><label className="grid gap-1.5 text-sm font-medium">Course name<input value={courseName} onChange={(event) => setCourseName(event.target.value)} placeholder="e.g. CSE 320" className={inputClass} /></label><label className="grid gap-1.5 text-sm font-medium">Teacher ID<input value={teacherId} onChange={(event) => setTeacherId(event.target.value)} placeholder="e.g. teacher-123" className={inputClass} /></label><label className="grid gap-1.5 text-sm font-medium">Language<select value={language} onChange={(event) => setLanguage(event.target.value)} className={inputClass}><option>Bangla</option><option>English</option><option>Mixed</option><option>Unknown</option></select></label></div></section>
    <section className="mb-8 grid gap-4 sm:grid-cols-2 xl:grid-cols-4"><MetricCard label="Total feedback" value={loading ? '—' : stats.totalCount} /><MetricCard label="Positive" value={loading ? '—' : breakdown.Positive.count} color="text-emerald-600" /><MetricCard label="Neutral" value={loading ? '—' : breakdown.Neutral.count} color="text-amber-600" /><MetricCard label="Negative" value={loading ? '—' : breakdown.Negative.count} color="text-rose-600" /></section>
    <section className="grid gap-6 lg:grid-cols-2"><form onSubmit={analyze} className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"><div className="mb-4 flex items-center gap-3"><MessageSquareText className="text-indigo-600" /><div><h2 className="font-semibold">Analyze one comment</h2><p className="text-sm text-slate-500">Bangla and English feedback supported</p></div></div><textarea value={text} onChange={(event) => setText(event.target.value)} maxLength={2000} placeholder="Example: স্যার খুব সুন্দরভাবে বিষয়গুলো বুঝিয়েছেন" className="min-h-36 w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3" /><div className="mt-3 flex justify-between"><span className="text-xs text-slate-400">{text.length}/2000</span><button disabled={analyzing} className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60">{analyzing ? <LoaderCircle className="animate-spin" size={17} /> : <Send size={17} />}{analyzing ? 'Analyzing...' : 'Analyze feedback'}</button></div></form>
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"><div className="mb-4 flex items-center gap-3"><FileSpreadsheet className="text-sky-600" /><div><h2 className="font-semibold">Analyze CSV or PDF file</h2><p className="text-sm text-slate-500">CSV: feedback/comment/text column. PDF: selectable text only.</p></div></div><button type="button" onClick={() => inputRef.current?.click()} onDragOver={(event) => event.preventDefault()} onDrop={(event) => { event.preventDefault(); chooseFile(event.dataTransfer.files[0]) }} className="flex w-full flex-col items-center rounded-2xl border-2 border-dashed border-slate-200 bg-slate-50 px-5 py-9 text-center hover:border-indigo-300"><UploadCloud className="mb-3 text-indigo-500" size={32} /><span className="font-medium">Drop a CSV or PDF here, or click to browse</span><span className="mt-1 text-xs text-slate-500">Maximum 10 MB</span></button><input ref={inputRef} className="hidden" type="file" accept=".csv,text/csv,.pdf,application/pdf" onChange={(event) => chooseFile(event.target.files?.[0])} />{file && <div className="mt-4 flex items-center justify-between gap-3 rounded-xl bg-slate-100 px-3 py-2.5 text-sm"><span className="truncate">{file.name}</span><button type="button" disabled={uploading} onClick={upload} className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-3 py-2 text-xs font-semibold text-white disabled:opacity-60">{uploading && <LoaderCircle className="animate-spin" size={14} />}{uploading ? 'Analyzing...' : 'Analyze file'}</button></div>}</section></section>
    <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"><div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between"><div className="flex items-center gap-3"><Filter className="text-violet-600" /><div><h2 className="font-semibold">Teacher and course history</h2><p className="text-sm text-slate-500">Filter all analytics and the latest 100 saved items.</p></div></div><div className="flex gap-2"><button onClick={() => { setFilterCourse(''); setFilterTeacher(''); void loadData('', '') }} className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-2 text-sm"><RotateCcw size={15} />Reset</button><button onClick={() => void loadData()} className="rounded-lg bg-indigo-600 px-3 py-2 text-sm font-medium text-white">Apply filter</button></div></div><div className="grid gap-3 md:grid-cols-2"><label className="grid gap-1 text-sm font-medium">Teacher ID filter<input value={filterTeacher} onChange={(event) => setFilterTeacher(event.target.value)} placeholder="All teachers" className={inputClass} /></label><label className="grid gap-1 text-sm font-medium">Course filter<input value={filterCourse} onChange={(event) => setFilterCourse(event.target.value)} placeholder="All courses" className={inputClass} /></label></div></section>
    <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"><div className="mb-4 flex items-center gap-3"><BarChart3 className="text-violet-600" /><div><h2 className="font-semibold">Teacher-wise analysis totals</h2><p className="text-sm text-slate-500">Separate Positive, Neutral, and Negative counts for every teacher.</p></div></div><div className="overflow-x-auto"><table className="min-w-full text-left text-sm"><thead className="border-b text-slate-500"><tr><th className="px-3 py-2">Teacher</th><th className="px-3 py-2">Courses</th><th className="px-3 py-2">Total</th><th className="px-3 py-2 text-emerald-700">Positive</th><th className="px-3 py-2 text-amber-700">Neutral</th><th className="px-3 py-2 text-rose-700">Negative</th><th className="px-3 py-2">Confidence</th></tr></thead><tbody>{stats.teacherBreakdown.length ? stats.teacherBreakdown.map((teacher) => <tr key={teacher.teacherId} className="border-b last:border-0"><td className="px-3 py-3 font-medium">{teacher.teacherId}</td><td className="px-3 py-3">{teacher.courseCount}</td><td className="px-3 py-3">{teacher.totalCount}</td><td className="px-3 py-3">{teacher.Positive}</td><td className="px-3 py-3">{teacher.Neutral}</td><td className="px-3 py-3">{teacher.Negative}</td><td className="px-3 py-3">{Math.round(teacher.averageConfidence * 100)}%</td></tr>) : <tr><td className="px-3 py-5 text-slate-500" colSpan="7">No teacher analytics found.</td></tr>}</tbody></table></div></section>
    <SentimentCharts stats={stats} />
    <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"><div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"><div><h2 className="font-semibold">Saved feedback history</h2><p className="text-sm text-slate-500">Delete one record, or delete the selected teacher-course group.</p></div><button disabled={deleting === 'group'} onClick={deleteTeacherCourse} className="inline-flex items-center gap-2 self-start rounded-lg bg-rose-600 px-3 py-2 text-sm font-medium text-white disabled:opacity-60"><Trash2 size={16} />Delete selected teacher-course history</button></div><div className="overflow-x-auto"><table className="min-w-full text-left text-sm"><thead className="border-b text-slate-500"><tr><th className="px-3 py-2">Date</th><th className="px-3 py-2">Teacher</th><th className="px-3 py-2">Course</th><th className="px-3 py-2">Feedback</th><th className="px-3 py-2">Result</th><th className="px-3 py-2">Action</th></tr></thead><tbody>{history.length ? history.map((item) => <tr key={item.id} className="border-b align-top last:border-0"><td className="whitespace-nowrap px-3 py-3 text-slate-500">{new Date(item.createdAt).toLocaleString()}</td><td className="px-3 py-3">{item.teacherId}</td><td className="px-3 py-3">{item.courseName}</td><td className="max-w-md px-3 py-3">{item.text}</td><td className="px-3 py-3"><span className={`font-medium ${item.sentimentLabel === 'Positive' ? 'text-emerald-700' : item.sentimentLabel === 'Negative' ? 'text-rose-700' : 'text-amber-700'}`}>{item.sentimentLabel}</span><br /><span className="text-xs text-slate-500">{Math.round(item.confidenceScore * 100)}%</span></td><td className="px-3 py-3"><button disabled={deleting === item.id} onClick={() => void deleteOne(item.id)} className="inline-flex items-center gap-1 rounded-lg border border-rose-200 px-2.5 py-1.5 text-xs font-medium text-rose-700 disabled:opacity-60"><Trash2 size={14} />Delete</button></td></tr>) : <tr><td className="px-3 py-5 text-slate-500" colSpan="6">No saved feedback found for this filter.</td></tr>}</tbody></table></div></section>
  </div></main>
}
