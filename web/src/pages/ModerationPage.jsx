import { useEffect, useState } from 'react'
import { Card, Button, authHeaders, fmtValue, FIELD_LABELS } from '../components/ui'

function EditCard({ e, onAct, busy }) {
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
            <Button disabled={busy} onClick={() => onAct(e.edit_id, 'approve')}>Approve</Button>
            <Button disabled={busy} variant="danger" onClick={() => onAct(e.edit_id, 'reject')}>Reject</Button>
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
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => { load() }, [status])

  async function load() {
    setError('')
    try {
      const r = await fetch(`/api/edits?status=${status}`, { headers: authHeaders() })
      if (r.status === 401 || r.status === 403) {
        setError('Moderator or admin login required to review edits.')
        setItems([])
        setLoaded(true)
        return
      }
      if (!r.ok) {
        const body = await r.json().catch(() => ({}))
        setError(body.detail || `Failed to load edits (${r.status}).`)
        setLoaded(true)
        return
      }
      setItems(await r.json())
    } catch {
      setError('Could not reach the server.')
    }
    setLoaded(true)
  }

  async function act(id, action) {
    setBusy(true)
    setError('')
    try {
      const r = await fetch(`/api/edits/${id}/${action}`, {
        method: 'POST',
        headers: authHeaders(),
      })
      if (!r.ok) {
        const body = await r.json().catch(() => ({}))
        setError(body.detail || `Action failed (${r.status}).`)
      } else {
        await load()
      }
    } catch {
      setError('Could not reach the server.')
    }
    setBusy(false)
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

      {error && (
        <Card className="error-card">
          <p>{error} <a href="/login" style={{ color: '#7ab8ff', marginLeft: 6 }}>Log in →</a></p>
        </Card>
      )}

      {!loaded ? (
        <Card className="muted-note">Loading…</Card>
      ) : !error && items.length === 0 ? (
        <Card className="muted-note">No edits in this state.</Card>
      ) : (
        items.map((e) => <EditCard key={e.edit_id} e={e} onAct={act} busy={busy} />)
      )}
    </div>
  )
}
