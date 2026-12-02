import { Bar, BarChart, Cell, Legend, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'

const COLORS = { Positive: '#10b981', Negative: '#f43f5e', Neutral: '#f59e0b' }

export function SentimentCharts({ stats }) {
  const pieData = Object.entries(stats.sentimentBreakdown).map(([name, value]) => ({ name, value: value.count }))
  const hasData = stats.totalCount > 0

  return <section className="mt-6 grid gap-6 xl:grid-cols-2">
    <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
      <div className="mb-4"><h2 className="font-semibold">Overall sentiment distribution</h2><p className="text-sm text-slate-500">Positive, Negative, and Neutral feedback</p></div>
      {hasData ? <div className="h-72" role="img" aria-label="Pie chart showing overall feedback sentiment distribution"><ResponsiveContainer width="100%" height="100%"><PieChart><Pie data={pieData} dataKey="value" nameKey="name" cx="50%" cy="50%" innerRadius={58} outerRadius={92} paddingAngle={3}>{pieData.map((entry) => <Cell key={entry.name} fill={COLORS[entry.name]} />)}</Pie><Tooltip formatter={(value, name) => [`${value} feedback`, name]} /><Legend /></PieChart></ResponsiveContainer></div> : <p className="grid h-72 place-items-center text-center text-sm text-slate-500">No saved feedback is available yet.</p>}
    </article>
    <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
      <div className="mb-4"><h2 className="font-semibold">Sentiment by course</h2><p className="text-sm text-slate-500">Top courses by saved feedback volume</p></div>
      {stats.courseBreakdown?.length ? <div className="h-72" role="img" aria-label="Bar chart comparing sentiment totals by course"><ResponsiveContainer width="100%" height="100%"><BarChart data={stats.courseBreakdown} margin={{ top: 8, right: 8, left: -20, bottom: 4 }}><XAxis dataKey="courseName" tick={{ fontSize: 12 }} interval={0} angle={-20} textAnchor="end" height={54} /><YAxis allowDecimals={false} /><Tooltip /><Legend /><Bar dataKey="Positive" stackId="sentiment" fill={COLORS.Positive} radius={[3, 3, 0, 0]} /><Bar dataKey="Neutral" stackId="sentiment" fill={COLORS.Neutral} /><Bar dataKey="Negative" stackId="sentiment" fill={COLORS.Negative} radius={[3, 3, 0, 0]} /></BarChart></ResponsiveContainer></div> : <p className="grid h-72 place-items-center text-center text-sm text-slate-500">Course chart will appear after feedback is saved with course metadata.</p>}
    </article>
  </section>
}
