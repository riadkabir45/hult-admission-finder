import { useEffect, useState } from 'react'
import { Card, Button, readStore, writeStore, seedIfEmpty, authHeaders, getAuth, FIELD_LABELS, fmtValue } from '../components/ui'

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
      if (isNaN(val)) { setError('Value must be a number for this field.'); return }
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
    setMine(readStore('hult_demo_edits').slice(0, 8))
    if (getAuth()?.token) {
      fetch('/api/edits', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders() },
        body: JSON.stringify({ uni_key: uni, changes: { [field]: val }, source_url: source.trim(), note: note.trim() || null }),
      }).catch(() => {})
    }
    setNewVal(''); setNote(''); setSource('')
    setOk('✓ Submitted — a moderator will review it.')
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

      <Card>
        <p className="form-section">What is changing?</p>
        <div className="two">
          <div>
            <label htmlFor="uni">University</label>
            <select id="uni" value={uni} onChange={(e) => setUni(e.target.value)}>
              {unis.map((u) => <option key={u} value={u}>{u}</option>)}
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
        <p className="form-section">My recent submissions</p>
        {mine.length === 0 ? (
          <p className="muted-note">No submissions yet — your corrections will appear here with their review status.</p>
        ) : (
          <div className="sub-list">
            {mine.slice(0, 6).map((e) => {
              const [f, v] = Object.entries(e.diff_json.changes)[0]
              const before = e.diff_json.before && f in e.diff_json.before ? e.diff_json.before[f] : null
              return (
                <div key={e.edit_id} className="sub-row">
                  <code className="sub-uni">{e.uni_key}</code>
                  <div className="sub-change">
                    <span className="sub-field">{FIELD_LABELS[f] || f}</span>
                    <span className="sub-vals">
                      {before !== null && <span className="val old">{fmtValue(f, before)}</span>}
                      {before !== null && <span className="arrow">→</span>}
                      <span className="val new">{fmtValue(f, v)}</span>
                    </span>
                  </div>
                  <span className={`badge ${e.status}`}>{e.status}</span>
                </div>
              )
            })}
            {mine.length > 6 && <p className="hint">+{mine.length - 6} older submissions</p>}
          </div>
        )}
      </Card>
    </div>
  )
}
