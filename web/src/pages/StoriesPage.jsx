import { useEffect, useState } from 'react'
import { Card, readStore, seedIfEmpty } from '../components/ui'

const DEMO_KEY = 'hult_demo_stories'
const FILTERS = [
  ['', 'All stories'],
  ['second_timer', 'Second-timer experiences'],
  ['scholarship', 'Scholarship wins'],
  ['engineering', 'Engineering'],
  ['medical', 'Medical'],
  ['business', 'Business'],
]

function seedDemo() {
  seedIfEmpty(DEMO_KEY, [
    { name: 'Tanvir H.', uni: 'BUET, CSE ’24', tags: ['engineering', 'scholarship'], quote: 'I scored 128 and thought BUET was done. My senior told me about the second round shift — 3 marks was all I needed. Nobody tells you the cut moves every year.' },
    { name: 'Nusrat J.', uni: 'NSU, EEE ’25', tags: ['scholarship', 'business'], quote: 'Private university felt impossible for us. I qualified for a 50% merit waiver and didn’t know until a friend mentioned it — nobody from my school even applied.' },
    { name: 'Rakib M.', uni: 'DMC, MBBS ’23', tags: ['medical', 'second_timer'], quote: 'Second attempt, and everyone acted like it was shameful. Medical admission doesn’t care about your first score — only this year’s one. I got in.' },
    { name: 'Sadia K.', uni: 'RUET, Civil ’26', tags: ['engineering', 'second_timer'], quote: 'I paid 400k at a private university for one year before I learned RUET accepts second timers with a small penalty. Ask about the penalty rule before you pay anything.' },
    { name: 'Imran S.', uni: 'BRAC, BBA ’25', tags: ['business', 'scholarship'], quote: 'The waiver had a CGPA retention clause — keep 3.5 or lose it. My cousin lost his. Know the fine print before, not after.' },
  ])
}

export default function StoriesPage() {
  const [filter, setFilter] = useState('')
  const [items, setItems] = useState(null)

  useEffect(() => { render() }, [filter])

  async function render() {
    seedDemo()
    let list = readStore(DEMO_KEY)
    try {
      const r = await fetch('/api/stories')
      if (r.ok) {
        const data = await r.json()
        const arr = Array.isArray(data) ? data : data.stories || []
        if (arr.length) {
          list = arr.map((s) => ({
            name: s.name || 'Senior',
            uni: [s.university, s.department].filter(Boolean).join(', '),
            tags: [s.is_second_timer ? 'second_timer' : null].filter(Boolean),
            quote: s.story_summary || s.story || '',
          }))
          writeStoreSafe(list)
        }
      }
    } catch { /* API down -> local */ }
    setItems(filter ? list.filter((s) => (s.tags || []).includes(filter)) : list)
  }

  function writeStoreSafe(list) { localStorage.setItem(DEMO_KEY, JSON.stringify(list)) }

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
      {items === null ? (
        <Card className="muted-note">Loading…</Card>
      ) : items.length === 0 ? (
        <Card className="muted-note">No stories match this filter yet.</Card>
      ) : items.map((s, i) => (
        <Card key={i}>
          <div className="who">
            <div className="avatar">{initials(s.name)}</div>
            <div>
              <div className="name">{s.name}</div>
              <div className="meta">{s.uni}</div>
            </div>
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
