import { useEffect, useState } from 'react'
import { Card, Button, authHeaders, getAuth, FIELD_LABELS, fmtValue } from '../components/ui'
import { getUniversities } from '../components/api'

const NUMERIC = ['min_total_gpa', 'min_ssc_gpa', 'min_hsc_gpa', 'second_timer_penalty', 'est_tuition_bdt']

export default function ReporterPage() {
  const [unis, setUnis] = useState([])
  const [uni, setUni] = useState('')
  const [field, setField] = useState('min_total_gpa')
  const [newVal, setNewVal] = useState('')
  const [note, setNote] = useState('')
  const [source, setSource] = useState('')
  const [error, setError] = useState('')
  const [ok, setOk] = useState('')
  const [mine, setMine] = useState([])
  const [authWarn, setAuthWarn] = useState('')

  useEffect(() => {
    getUniversities()
      .then((list) => {
        setUnis(list)
        if (list.length) setUni(list[0].key)
      })
      .catch(() => setError('Could not load universities from server.'))
    loadEdits()
  }, [])

  async function loadEdits() {
    if (!getAuth()?.token) {
      setAuthWarn('Log in as a reporter, moderator, or admin to submit and view edits.')
      setMine([])
      return
    }
    setAuthWarn('')
    try {
      const r = await fetch('/api/edits?status=all', { headers: authHeaders() })
      if (r.status === 401 || r.status === 403) {
        setAuthWarn('Your account role cannot submit edits (reporter, moderator, or admin required).')
        setMine([])
        return
      }
      if (r.ok) {
        const rows = await r.json()
        setMine(rows.slice(0, 8))
      }
    } catch { /* ignore */ }
  }

  async function submit() {
    setError(''); setOk('')
    if (!getAuth()?.token) {
      setError('Please log in as a reporter before submitting.'); return
    }
    if (!newVal.trim()) { setError('New value is required.'); return }
    if (!source.trim() || !/^https?:\/\//.test(source.trim())) {
      setError('An official source URL is required — edits without a source are rejected.'); return
    }
    let val
    if (field === 'allows_second_timer') {
      val = newVal === '1' || newVal.toLowerCase() === 'true' || newVal.toLowerCase() === 'yes' ? 1 : 0
    } else {
      val = parseFloat(newVal)
      if (isNaN(val)) { setError('Value must be a number for this field.'); return }
    }
    if (field === 'est_tuition_bdt' && (val < 0 || val > 2000000)) {
      setError('Tuition out of plausible range (0–2,000,000 BDT/year).'); return
    }
    if (NUMERIC.includes(field) && field !== 'est_tuition_bdt' && (val < 0 || val > 100)) {
      setError('Value out of plausible range (0–100).'); return
    }

    try {
      const r = await fetch('/api/edits', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders() },
        body: JSON.stringify({
          uni_key: uni,
          changes: { [field]: val },
          source_url: source.trim(),
          note: note.trim() || null,
        }),
      })
      const data = await r.json().catch(() => ({}))
      if (!r.ok) {
        setError(data.detail || `Submission failed (${r.status}).`)
        return
      }
      setNewVal(''); setNote(''); setSource('')
      setOk('✓ Submitted — a moderator will review it.')
      await loadEdits()
    } catch {
      setError('Could not reach the server.')
    }
  }

  return (
    <div>
      <div className="page-head">
        <h1>Reporter</h1>
        <p className="sub">
          Spotted outdated admission info? Submit the correction with an official source —
          a moderator reviews it before students see it.
        </p>
      </div>

      {authWarn && (
        <Card className="error-card">
          <p>{authWarn} <a href="/login" style={{ color: '#7ab8ff', marginLeft: 6 }}>Log in →</a></p>
        </Card>
      )}

      <Card>
        <p className="form-section">What is changing?</p>
        <div className="two">
          <div>
            <label htmlFor="uni">University</label>
            <select id="uni" value={uni} onChange={(e) => setUni(e.target.value)}>
              {unis.map((u) => <option key={u.key} value={u.key}>{u.name} ({u.key})</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="field">Field</label>
            <select id="field" value={field} onChange={(e) => setField(e.target.value)}>
              {Object.entries(FIELD_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="newval">New value</label>
            <input id="newval" value={newVal} onChange={(e) => setNewVal(e.target.value)}
                   placeholder={field === 'est_tuition_bdt' ? '520000' : field === 'allows_second_timer' ? 'yes / no' : 'e.g. 10.5'} />
          </div>
        </div>

        <p className="form-section">Proof</p>
        <label htmlFor="source">Official source URL</label>
        <input id="source" value={source} onChange={(e) => setSource(e.target.value)}
               placeholder="https://buet.ac.bd/admission" />
        <label htmlFor="note">Note for the moderator (optional)</label>
        <input id="note" value={note} onChange={(e) => setNote(e.target.value)}
               placeholder="why is this changing?" />

        <div className="err">{error}</div>
        <div className="submit-row">
          <span className="ok-msg">{ok}</span>
          <Button onClick={submit}>Submit for review</Button>
        </div>
      </Card>

      <Card>
        <p className="form-section">Recent submissions</p>
        {mine.length === 0 ? (
          <p className="muted-note">No submissions yet — your corrections will appear here with their review status.</p>
        ) : (
          <div className="sub-list">
            {mine.slice(0, 6).map((e) => {
              const [f, v] = Object.entries(e.diff_json.changes)[0]
              const before = e.diff_json.before && f in e.diff_json.before ? e.diff_json.before[f] : null
              return (
                <div key={e.edit_id} className="sub-row">
                  <span className="sub-uni">{e.uni_key}</span>
                  <span className="sub-line">
                    <span className="sub-field">{FIELD_LABELS[f] || f}</span>
                    {before !== null && <span className="val old">{fmtValue(f, before)}</span>}
                    {before !== null && <span className="arrow">→</span>}
                    <span className="val new">{fmtValue(f, v)}</span>
                  </span>
                  <span className={`badge ${e.status}`}>{e.status}</span>
                </div>
              )
            })}
          </div>
        )}
      </Card>
    </div>
  )
}
