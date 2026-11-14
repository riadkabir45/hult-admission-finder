import { useEffect, useState } from 'react'
import { Card, Button, readStore, writeStore, seedIfEmpty, authHeaders, fmtValue, FIELD_LABELS } from '../components/ui'

const DEMO_KEY = 'hult_demo_edits'

function seedDemo() {
  seedIfEmpty(DEMO_KEY, [
    { edit_id: 'L1', uni_key: 'buet', status: 'pending', diff_json: { before: { min_total_gpa: 10.0 }, changes: { min_total_gpa: 10.5 } }, source_url: 'https://buet.ac.bd/admission', note: '2026 circular update', approved_by: null },
    { edit_id: 'L2', uni_key: 'nsu', status: 'pending', diff_json: { before: { est_tuition_bdt: 480000 }, changes: { est_tuition_bdt: 520000 } }, source_url: 'https://nsu.ac.bd/fees', note: 'tuition revision', approved_by: null },
    { edit_id: 'L3', uni_key: 'brac', status: 'pending', diff_json: { before: { allows_second_timer: 1 }, changes: { allows_second_timer: 0 } }, source_url: 'https://brac.edu/admission-rules', note: 'second timers no longer allowed', approved_by: null },
    { edit_id: 'L4', uni_key: 'ruet', status: 'approved', diff_json: { before: { second_timer_penalty: 4 }, changes: { second_timer_penalty: 3 } }, source_url: 'https://ruet.ac.bd/admission', note: null, approved_by: 1 },
    { edit_id: 'L5', uni_key: 'dmc', status: 'rejected', diff_json: { before: { min_total_gpa: 9.0 }, changes: { min_total_gpa: 5.0 } }, source_url: 'https://dmc.edu/admission', note: 'rejected: source not official', approved_by: 1 },
  ])
}

function EditCard({ e, onAct }) {
  const [[field, newVal]] = Object.entries(e.diff_json.changes)
  const before = e.diff_json.before && field in e.diff_json.before ? e.diff_json.before[field] : null
  const label = FIELD_LABELS[field] || field
  const uni = e.uni_key || `uni #${e.uni_id}`
  const isPending = e.status === 'pending'

  return (
    <Card className="edit-card">
      <div className="edit-head">
        <code className="uni-tag">{uni}</code>
        <span className={`badge ${e.status}`}>{e.status}</span>
        {e.approved_by && !isPending && <span className="meta">by user #{e.approved_by}</span>}
        {isPending && (
          <div className="act-row">
            <Button onClick={() => onAct(e.edit_id, 'approve')}>Approve</Button>
            <Button variant="danger" onClick={() => onAct(e.edit_id, 'reject')}>Reject</Button>
          </div>
        )}
      </div>

      <div className="diff-line">
        <span className="diff-label">{label}</span>
        {before !== null ? (
          <>
            <span className="val old">{fmtValue(field, before)}</span>
            <span className="arrow">→</span>
          </>
        ) : (
          <span className="arrow">set to</span>
        )}
        <span className="val new">{fmtValue(field, newVal)}</span>
      </div>

      <div className="edit-foot">
        <a href={e.source_url} target="_blank" rel="noreferrer" className="src-link">
          official source ↗
        </a>
        {e.note && <span className="note">“{e.note}”</span>}
      </div>
    </Card>
  )
}

export default function ModerationPage() {
  const [status, setStatus] = useState('pending')
  const [items, setItems] = useState([])
  const [loaded, setLoaded] = useState(false)

  useEffect(() => { load() }, [status])

  async function load() {
    seedDemo()
    try {
      const r = await fetch('/api/edits?status=all', { headers: { ...authHeaders(), 'X-Role': 'admin' } })
      if (r.ok) {
        const remote = await r.json()
        const store = readStore(DEMO_KEY)
        const known = new Set(store.map((e) => String(e.edit_id)))
        for (const e of remote) if (!known.has(String(e.edit_id))) store.push(e)
        writeStore(DEMO_KEY, store)
      }
    } catch { /* API down -> local only */ }
    const all = readStore(DEMO_KEY)
    setItems(status === 'all' ? all : all.filter((e) => e.status === status))
    setLoaded(true)
  }

  function act(id, action) {
    const all = readStore(DEMO_KEY)
    for (const e of all) {
      if (String(e.edit_id) === String(id)) {
        e.status = action === 'approve' ? 'approved' : 'rejected'
        e.approved_by = 1
      }
    }
    writeStore(DEMO_KEY, all)
    load()
  }

  return (
    <div>
      <div className="page-head">
        <h1>Moderation</h1>
        <p className="sub">
          Reporter-submitted rule changes. Approving applies the change to the live matching engine.
        </p>
      </div>

      <div className="filter-row">
        {['pending', 'approved', 'rejected', 'all'].map((s) => (
          <button key={s} className={`chip-filter ${status === s ? 'active' : ''}`} onClick={() => setStatus(s)}>
            {s}
          </button>
        ))}
        <Button variant="ghost" onClick={load}>Refresh</Button>
      </div>

      {!loaded ? (
        <Card className="muted-note">Loading…</Card>
      ) : items.length === 0 ? (
        <Card className="muted-note">No edits in this state.</Card>
      ) : (
        items.map((e) => <EditCard key={e.edit_id} e={e} onAct={act} />)
      )}
    </div>
  )
}
