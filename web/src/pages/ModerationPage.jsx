import { useEffect, useState } from 'react'
import { Card, Button, readStore, writeStore, seedIfEmpty, authHeaders } from '../components/ui'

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

export default function ModerationPage() {
  const [status, setStatus] = useState('pending')
  const [items, setItems] = useState([])

  useEffect(() => { load() }, [status])

  async function load() {
    seedDemo()
    // Merge API rows into the localStorage store (API is the initial source;
    // ALL state transitions happen in localStorage to simulate statefulness w/o db)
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

  function clearData() {
    localStorage.removeItem(DEMO_KEY)
    load()
  }

  return (
    <div>
      <div className="page-head">
        <h1>Moderation — university data edits</h1>
        <p className="sub">
          Reporter-submitted rule changes. Approving applies the change to the live matching engine.
        </p>
      </div>

      <div className="filter-row">
        <label htmlFor="status">Status filter:</label>
        <select id="status" value={status} onChange={(e) => setStatus(e.target.value)}>
          {['pending', 'approved', 'rejected', 'all'].map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
        <Button variant="ghost" onClick={load}>Refresh</Button>
      </div>

      {items.length === 0 ? (
        <Card className="muted-note">No edits in this state.</Card>
      ) : items.map((e) => (
        <Card key={e.edit_id}>
          <div className="who">
            Edit #{String(e.edit_id)} — {e.uni_key || `uni #${e.uni_id}`} — {e.status}
            {e.approved_by ? ` (approved by user #${e.approved_by})` : ''}
          </div>
          <div className="diff">
            Before: <code>{e.diff_json.before ? JSON.stringify(e.diff_json.before) : '(current engine value)'}</code>
          </div>
          <div className="diff">After: <code>{JSON.stringify(e.diff_json.changes)}</code></div>
          <div className="src">Source: {e.source_url || '— (no source!)'}</div>
          {e.note ? <div className="src">Note: {e.note}</div> : null}
          {e.status === 'pending' && (
            <div className="act-row">
              <Button onClick={() => act(e.edit_id, 'approve')}>Approve</Button>{' '}
              <Button variant="danger" onClick={() => act(e.edit_id, 'reject')}>Reject</Button>
            </div>
          )}
        </Card>
      ))}
    </div>
  )
}
