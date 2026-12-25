import { useEffect, useState } from 'react'
import { Card } from '../components/ui'

const FILTERS = [
  ['', 'All stories'],
  ['second_timer', 'Second-timer experiences'],
  ['scholarship', 'Scholarship wins'],
  ['engineering', 'Engineering'],
  ['medical', 'Medical'],
  ['business', 'Business'],
]

export default function StoriesPage() {
  const [filter, setFilter] = useState('')
  const [items, setItems] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => { render() }, [filter])

  async function render() {
    setError('')
    try {
      const qs = filter === 'second_timer'
        ? '?second_timer=true'
        : filter
          ? `?track=${encodeURIComponent(filter)}`
          : ''
      const r = await fetch(`/api/stories${qs}`)
      if (!r.ok) {
        setError(`Could not load stories (${r.status}).`)
        setItems([])
        return
      }
      const arr = await r.json()
      setItems(arr.map((s) => ({
        name: s.name || 'Senior',
        uni: [s.university, s.department].filter(Boolean).join(', '),
        tags: s.tags || [s.is_second_timer ? 'second_timer' : null].filter(Boolean),
        quote: s.story_summary || '',
      })))
    } catch {
      setError('Could not reach the server.')
      setItems([])
    }
  }

  const initials = (name) => (name || '?').split(' ').map((w) => w[0]).slice(0, 2).join('').toUpperCase()

  return (
    <div>
      <div className="page-head">
        <h1>Mentor stories</h1>
        <p className="sub">Seniors who went through the same confusion — what they wish they had known.</p>
      </div>
      <select className="filter-select" value={filter} onChange={(e) => setFilter(e.target.value)}>
        {FILTERS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
      </select>
      {error && (
        <Card className="error-card"><p>{error}</p></Card>
      )}
      {items === null ? (
        <Card className="muted-note">Loading…</Card>
      ) : items.length === 0 ? (
        <Card className="muted-note">No stories match this filter yet.</Card>
      ) : items.map((s, i) => (
        <Card key={i}>
          <div className="who">
            <div className="avatar">{initials(s.name)}</div>
            <div className="name">{s.name}</div>
            <div className="grow" />
            <div className="meta">{s.uni}</div>
          </div>
          <p className="quote">“{s.quote}”</p>
          <div className="tags">
            {(s.tags || []).map((t) => (
              <span key={t} className={`tag ${t === 'scholarship' ? 'gold' : ''}`}>{t}</span>
            ))}
          </div>
        </Card>
      ))}
    </div>
  )
}
