import { useEffect, useState } from 'react'
import { getStories } from './components/api'
import { getAuth, setAuth } from './components/ui'

const fmt = (n) => (n == null ? '—' : `৳${Number(n).toLocaleString('en-BD')}`)


function topScholarships(scholarships) {
  // dedupe by name+university, rank by waiver % desc, cap at 5
  const seen = new Set()
  return [...scholarships]
    .sort((a, b) => b.pct_tuition_waiver - a.pct_tuition_waiver)
    .filter((s) => {
      const k = s.name + '|' + s.university
      if (seen.has(k)) return false
      seen.add(k)
      return true
    })
    .slice(0, 5)
}

export default function Results({ result, onRestart }) {
  const { student_summary: s, matched_universities: unis } = result
  const eligible = unis.filter((u) => u.eligibility === 'eligible')
  const zero = eligible.length === 0
  const [auth, setAuthState] = useState(() => getAuth())
  const [copied, setCopied] = useState(false)
  const [dismissSave, setDismissSave] = useState(false)

  function copyLink() {
    if (!result.result_id) return
    const url = `${window.location.origin}/results/${result.result_id}`
    navigator.clipboard?.writeText(url).catch(() => {})
    setCopied(true)
    setTimeout(() => setCopied(false), 2500)
  }

  return (
    <div>
      {!auth?.token && !dismissSave && result.result_id && (
        <SaveResultsPrompt
          resultId={result.result_id}
          onSaved={(data) => { setAuth(data); setAuthState(data) }}
          onDismiss={() => setDismissSave(true)}
        />
      )}

      <div className="summary-row">
        <div className="card">
          <div className="prompt">Your total GPA</div>
          <div className="cost" style={{ color: 'var(--text)' }}>{s.calculated_total_gpa.toFixed(2)}</div>
        </div>
        {s.affordability_context && (
          <div className="card" style={{ flex: 3 }}>
            <div className="prompt">Your real cost range</div>
            <div style={{ fontWeight: 600 }}>
              {s.affordability_context.replace('Your estimated out-of-pocket ranges ', '')}
            </div>
          </div>
        )}
      </div>

      {s.show_mentorship_banner && (
        <div className="banner">
          <strong>💡 </strong>{s.banner_message}
          <MentorsStrip />
        </div>
      )}
      {s.excluded_second_timer_count && (
        <div className="notice" style={{ marginBottom: 16 }}>
          {s.excluded_second_timer_count} public university(ies) don't accept second timers —
          we've excluded them honestly.
        </div>
      )}

      {result.matched_scholarships.length > 0 && (
        <div className="card" style={{ border: '2px solid #6b5518' }}>
          <h2>🎉 You qualify for {result.matched_scholarships.length} scholarship(s) you might not have known about</h2>
          <p className="prompt" style={{ marginTop: 4 }}>
            Ranked by waiver value — the best offers first:
          </p>
          <div style={{ marginTop: 10, display: 'flex', flexDirection: 'column', gap: 6 }}>
            {topScholarships(result.matched_scholarships).map((sc, i) => (
              <div key={i} style={{ display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                <span>
                  <span className="chip gold">{sc.pct_tuition_waiver}% off</span>
                  <strong>{sc.name}</strong> at {sc.university}
                  <a href={sc.source_url} target="_blank" rel="noreferrer" style={{ color: '#7ab8ff', marginLeft: 8 }}>source ↗</a>
                </span>
              </div>
            ))}
            {result.matched_scholarships.length > 5 && (
              <p className="hint" style={{ marginTop: 6 }}>
                + {result.matched_scholarships.length - 5} more — see the per-university cards below for the
                waiver that applies to each.
              </p>
            )}
          </div>
        </div>
      )}

      {zero && (
        <div className="card">
          <h2>No eligible matches — yet</h2>
          <p className="prompt">
            Below are the closest universities with the exact gap for each. These are
            remediable, not walls. Check the mentorship stories above — seniors started here too.
          </p>
        </div>
      )}

      {unis.map((u) => <UniCard key={u.id} uni={u} />)}

      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginTop: 8 }}>
        <button className="btn ghost" onClick={onRestart}>← Start over</button>
        {result.result_id && (
          <button className="btn ghost" onClick={copyLink}>
            {copied ? '✓ Shareable link copied' : 'Copy shareable link'}
          </button>
        )}
      </div>
    </div>
  )
}

function SaveResultsPrompt({ resultId, onSaved, onDismiss }) {
  const [mode, setMode] = useState('register')
  const [username, setUsername] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(e) {
    e.preventDefault()
    setError('')
    setBusy(true)
    const url = mode === 'login' ? '/api/auth/login' : '/api/auth/register'
    const body = mode === 'login'
      ? { username, password, result_id: resultId }
      : { username, email, password, role: 'customer', result_id: resultId }
    try {
      const r = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      const data = await r.json().catch(() => ({}))
      if (!r.ok) {
        setError(data.detail || 'Could not save results')
        setBusy(false)
        return
      }
      onSaved(data)
    } catch {
      setError('Could not reach the server.')
      setBusy(false)
    }
  }

  return (
    <div className="card" style={{ border: '1px solid #6b5518', marginBottom: 16 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
        <div>
          <h2 style={{ margin: 0 }}>Save your form & matches</h2>
          <p className="prompt" style={{ marginTop: 4 }}>
            Create a free account or log in to link this form and your matched universities/scholarships to your profile.
          </p>
        </div>
        <button className="btn ghost" onClick={onDismiss} aria-label="Dismiss">Skip</button>
      </div>

      <div className="auth-tabs" style={{ marginTop: 12 }}>
        <button type="button" className={`tab ${mode === 'register' ? 'active' : ''}`}
                onClick={() => { setMode('register'); setError('') }}>
          Register
        </button>
        <button type="button" className={`tab ${mode === 'login' ? 'active' : ''}`}
                onClick={() => { setMode('login'); setError('') }}>
          Log in
        </button>
      </div>

      <form onSubmit={submit} style={{ marginTop: 8 }}>
        <div className="two">
          <div>
            <label htmlFor="save-user">Username</label>
            <input id="save-user" value={username} onChange={(e) => setUsername(e.target.value)} required />
          </div>
          {mode === 'register' && (
            <div>
              <label htmlFor="save-email">Email</label>
              <input id="save-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
            </div>
          )}
          <div>
            <label htmlFor="save-pass">Password</label>
            <input id="save-pass" type="password" value={password} onChange={(e) => setPassword(e.target.value)}
                   required minLength={mode === 'register' ? 6 : 1} />
          </div>
        </div>
        {error && <div className="err">{error}</div>}
        <div style={{ marginTop: 10 }}>
          <button className="btn" type="submit" disabled={busy}>
            {busy ? 'Saving…' : mode === 'register' ? 'Create account & save results' : 'Log in & save results'}
          </button>
        </div>
      </form>
    </div>
  )
}

function UniCard({ uni }) {
  const eligible = uni.eligibility === 'eligible'
  return (
    <div className={`card uni-card ${uni.eligibility}`}>
      <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
        <div>
          <strong style={{ fontSize: '1.05rem' }}>{uni.name}</strong>
          <div className="prompt">{uni.city} · {uni.type}</div>
        </div>
        <div>
          <span className={`chip ${eligible ? 'green' : 'red'}`}>
            {eligible ? '✓ Eligible' : '✗ Not eligible'}
          </span>
          {eligible && uni.tier && (
            <span className={`chip ${uni.tier === 'Safety' ? 'green' : uni.tier === 'Reach' ? 'red' : 'gold'}`}>
              {uni.tier}
            </span>
          )}
        </div>
      </div>

      {eligible && uni.best_scholarship && (
        <div style={{ margin: '10px 0' }}>
          <span className="strike">{fmt(uni.sticker_tuition_bdt)}</span>
          <span className="cost">{fmt(uni.est_cost_after_waiver_bdt)}</span>
          <span style={{ color: 'var(--muted)' }}>
            {' '}/year with <strong>{uni.best_scholarship.name}</strong> ({uni.best_scholarship.pct_tuition_waiver}% off)
          </span>
        </div>
      )}
      {eligible && !uni.best_scholarship && (
        <div style={{ margin: '10px 0' }}>
          <span className="cost" style={{ color: 'var(--text)' }}>{fmt(uni.sticker_tuition_bdt)}</span>
          <span style={{ color: 'var(--muted)' }}> /year — no waiver matched</span>
        </div>
      )}

      {uni.second_timer_notice && <div className="notice">{uni.second_timer_notice}</div>}
      {eligible && uni.warnings.map((w, i) => <div key={i} className="warning">⚠ {w}</div>)}
      {uni.eligibility_reasons.map((r, i) => (
        <div key={i} className="notice">{r}</div>
      ))}
      {uni.subject_gaps.length > 0 && (
        <div className="notice">
          Subject gap: {uni.subject_gaps.map((g) => g.reason).join('; ')}
        </div>
      )}

      {uni.source_url && (
        <div style={{ color: 'var(--muted)', fontSize: '0.75rem', marginTop: 10 }}>
          Verified {uni.last_verified_at || '—'} ·
          <a href={uni.source_url} target="_blank" rel="noreferrer" style={{ color: '#7ab8ff' }}> official source ↗</a>
        </div>
      )}
    </div>
  )
}

function MentorsStrip() {
  const [stories, setStories] = useState([])
  useEffect(() => {
    getStories().then((rows) => setStories(rows.slice(0, 3))).catch(() => {})
  }, [])
  if (!stories.length) return null
  return (
    <div style={{ marginTop: 12, display: 'flex', gap: 10, flexWrap: 'wrap' }}>
      {stories.map((st) => (
        <div key={st.id} className="card" style={{ flex: 1, minWidth: 200, margin: 0, padding: 12 }}>
          <strong>{st.name}</strong>
          <div className="prompt">
            {st.university} · {st.department} · GPA {st.total_gpa.toFixed(1)}
            {st.is_second_timer ? ' · second timer' : ''}
          </div>
          <div style={{ fontSize: '0.82rem' }}>{st.story_summary}</div>
        </div>
      ))}
    </div>
  )
}
