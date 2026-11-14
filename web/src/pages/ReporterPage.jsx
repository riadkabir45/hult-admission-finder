import { useEffect, useState } from 'react'
import { Card, Button, readStore, writeStore, seedIfEmpty, authHeaders, getAuth } from '../components/ui'

const FIELDS = {
  min_total_gpa: 'Minimum total GPA',
  min_ssc_gpa: 'Minimum SSC GPA',
  min_hsc_gpa: 'Minimum HSC GPA',
  allows_second_timer: 'Allows second timers',
  second_timer_penalty: 'Second-timer penalty',
  est_tuition_bdt: 'Estimated tuition (BDT/year)',
}
const NUMERIC = ['min_total_gpa', 'min_ssc_gpa', 'min_hsc_gpa', 'second_timer_penalty', 'est_tuition_bdt']
const DEMO_UNIS = ['buet', 'ruet', 'cuet', 'kuet', 'dmc', 'nsu', 'brac', 'iub', 'aiub', 'ulab', 'metropolitan']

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

  useEffect(() => {
    seedIfEmpty('hult_demo_unis', DEMO_UNIS)
    const list = readStore('hult_demo_unis')
    setUnis(list)
    setUni(list[0] || '')
    setMine(readStore('hult_demo_edits').slice(0, 8))
  }, [])

  function submit() {
    setError(''); setOk('')
    if (!newVal.trim()) { setError('New value is required.'); return }
    if (!source.trim() || !/^https?:\/\//.test(source.trim())) {
      setError('An official source URL is required — edits without a source are rejected.'); return
    }
    let val
    if (field === 'allows_second_timer') {
      val = newVal === '1' || newVal.toLowerCase() === 'true' ? 1 : 0
    } else {
      val = parseFloat(newVal)
      if (isNaN(val)) { setError(`Value must be a number for ${FIELDS[field]}.`); return }
    }
    if (field === 'est_tuition_bdt' && (val < 0 || val > 2000000)) {
      setError('Tuition out of plausible range (0–2,000,000 BDT/year).'); return
    }
    if (NUMERIC.includes(field) && field !== 'est_tuition_bdt' && (val < 0 || val > 100)) {
      setError('Value out of plausible range (0–100).'); return
    }
    const edit = {
      edit_id: 'R' + Date.now().toString(36), uni_key: uni, status: 'pending',
      diff_json: { changes: { [field]: val } }, source_url: source.trim(),
      note: note.trim() || null, approved_by: null,
    }
    const store = readStore('hult_demo_edits')
    writeStore('hult_demo_edits', [edit, ...store])
    // when logged in, also push to the real moderation API
    if (getAuth()?.token) {
      fetch('/api/edits', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders() },
        body: JSON.stringify({ uni_key: uni, changes: { [field]: val }, source_url: source.trim(), note: note.trim() || null }),
      }).catch(() => {})
    }
    setMine(readStore('hult_demo_edits').slice(0, 8))
    setNewVal(''); setNote(''); setSource('')
    setOk('✓ Submitted — a moderator will review it.')
  }

  const fmt = (v) => (field === 'est_tuition_bdt' && typeof v === 'number' ? v.toLocaleString() : v)

  return (
    <div>
      <div className="page-head">
        <h1>Reporter — Submit a change</h1>
        <p className="sub">
          Spotted outdated admission info? Submit the correction with an official source.
          Every edit is reviewed by a moderator before it reaches students.
        </p>
      </div>

      <Card>
        <div className="two">
          <div>
            <label className="req" htmlFor="uni">University</label>
            <select id="uni" value={uni} onChange={(e) => setUni(e.target.value)}>
              {unis.map((u) => <option key={u} value={u}>{u}</option>)}
            </select>
          </div>
          <div>
            <label className="req" htmlFor="field">Field</label>
            <select id="field" value={field} onChange={(e) => setField(e.target.value)}>
              {Object.entries(FIELDS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </div>
        </div>
        <div className="two">
          <div>
            <label className="req" htmlFor="newval">New value</label>
            <input id="newval" value={newVal} onChange={(e) => setNewVal(e.target.value)} placeholder="e.g. 10.5" />
          </div>
          <div>
            <label htmlFor="note">Note (optional)</label>
            <input id="note" value={note} onChange={(e) => setNote(e.target.value)} placeholder="why is this changing?" />
          </div>
        </div>
        <label className="req" htmlFor="source">Official source URL</label>
        <input id="source" value={source} onChange={(e) => setSource(e.target.value)} placeholder="https://buet.ac.bd/admission" />
        <div className="err">{error}</div>
        <Button onClick={submit}>Submit for review</Button>{' '}
        <span className="ok-msg">{ok}</span>
      </Card>

      <Card>
        <strong>My recent submissions</strong>
        <table>
          <thead><tr><th>Uni</th><th>Change</th><th>Status</th></tr></thead>
          <tbody>
            {mine.length === 0 ? (
              <tr><td colSpan="3" className="muted-note">No submissions yet.</td></tr>
            ) : mine.map((e) => {
              const [f, v] = Object.entries(e.diff_json.changes)[0]
              return (
                <tr key={e.edit_id}>
                  <td><code>{e.uni_key}</code></td>
                  <td>{FIELDS[f] || f} → <strong>{typeof v === 'number' ? v.toLocaleString() : v}</strong></td>
                  <td><span className={`badge ${e.status}`}>{e.status}</span></td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </Card>
    </div>
  )
}
