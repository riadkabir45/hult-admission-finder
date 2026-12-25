import { useState } from 'react'
import { Card, Button, setAuth } from '../components/ui'

export default function LoginPage() {
  const [mode, setMode] = useState('login')
  const [username, setUsername] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [role, setRole] = useState('customer')
  const [error, setError] = useState('')

  async function submit(e) {
    e.preventDefault()
    setError('')
    const params = new URLSearchParams(window.location.search)
    const resultId = params.get('result_id') || undefined
    const url = mode === 'login' ? '/api/auth/login' : '/api/auth/register'
    const body = mode === 'login'
      ? { username, password, result_id: resultId }
      : { username, email, password, role, result_id: resultId }
    try {
      const r = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      const data = await r.json()
      if (!r.ok) { setError(data.detail || 'Something went wrong'); return }
      setAuth(data)
      window.location.href = resultId ? `/results/${resultId}` : '/'
    } catch (err) {
      setError('Could not reach the server.')
    }
  }

  return (
    <div className="auth-wrap">
      <Card>
        <div className="auth-tabs">
          <button className={`tab ${mode === 'login' ? 'active' : ''}`} onClick={() => { setMode('login'); setError('') }}>
            Log in
          </button>
          <button className={`tab ${mode === 'register' ? 'active' : ''}`} onClick={() => { setMode('register'); setError('') }}>
            Register
          </button>
        </div>

        <form onSubmit={submit}>
          <label htmlFor="username">Username</label>
          <input id="username" value={username} onChange={(e) => setUsername(e.target.value)} required />

          {mode === 'register' && (
            <>
              <label htmlFor="email">Email</label>
              <input id="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
              <label htmlFor="role">I am a…</label>
              <select id="role" value={role} onChange={(e) => setRole(e.target.value)}>
                <option value="customer">Student — find my matches</option>
                <option value="reporter">Reporter — submit university data corrections</option>
              </select>
              <p className="hint">
                Moderator and admin roles are granted by an administrator after review —
                they can't be self-assigned.
              </p>
            </>
          )}

          <label htmlFor="password">Password</label>
          <input id="password" type="password" value={password} onChange={(e) => setPassword(e.target.value)}
                 required minLength={mode === 'register' ? 6 : 1} />

          <div className="err">{error}</div>
          <Button className="auth-btn" onClick={submit} type="submit">
            {mode === 'login' ? 'Log in' : 'Create account'}
          </Button>
        </form>
      </Card>
      <p className="foot">
        Demo note: seeded accounts (admin, moderator_nusrat, reporter_tanvir, student_rifat)
        use <code>demo123</code> as their password.
      </p>
    </div>
  )
}
