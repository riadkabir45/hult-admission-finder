import { useEffect, useState } from 'react'
import { Card, Button, authHeaders } from '../components/ui'

const ROLES = ['customer', 'reporter', 'moderator', 'admin']

export default function UsersPage() {
  const [users, setUsers] = useState([])
  const [loaded, setLoaded] = useState(false)
  const [error, setError] = useState('')
  const [note, setNote] = useState('')

  useEffect(() => { load() }, [])

  async function load() {
    setError('')
    try {
      const r = await fetch('/api/users', { headers: authHeaders() })
      if (r.status === 401 || r.status === 403) {
        setError('Admin login required to manage users.')
        setUsers([])
        setLoaded(true)
        return
      }
      if (!r.ok) {
        const body = await r.json().catch(() => ({}))
        setError(body.detail || `Failed to load users (${r.status}).`)
        setLoaded(true)
        return
      }
      const remote = await r.json()
      setUsers(remote.map((u) => ({
        ...u,
        is_active: !!u.is_active,
        locked: u.user_id === 1 || u.username === 'admin',
      })))
    } catch {
      setError('Could not reach the server.')
    }
    setLoaded(true)
  }

  async function apiAct(url, body) {
    setError('')
    setNote('')
    try {
      const r = await fetch(url, {
        method: 'POST',
        headers: {
          ...(body ? { 'Content-Type': 'application/json' } : {}),
          ...authHeaders(),
        },
        body: body ? JSON.stringify(body) : undefined,
      })
      const data = await r.json().catch(() => ({}))
      if (!r.ok) {
        setError(data.detail || `Action failed (${r.status}).`)
        return null
      }
      setUsers((prev) => prev.map((u) => (
        u.user_id === data.user_id
          ? { ...data, is_active: !!data.is_active, locked: data.user_id === 1 || data.username === 'admin' }
          : u
      )))
      return data
    } catch {
      setError('Could not reach the server.')
      return null
    }
  }

  const ban = (id) => apiAct(`/api/users/${id}/ban`)
  const unban = (id) => apiAct(`/api/users/${id}/unban`)
  const changeRole = async (id, role) => {
    const res = await apiAct(`/api/users/${id}/role`, { role })
    if (res && role === 'admin') {
      setNote('Promoted to admin — this user now has full control.')
    }
  }

  return (
    <div>
      <div className="page-head">
        <h1>Administration — users & roles</h1>
        <p className="sub">
          Ban abusive accounts, promote trusted reporters to moderators. Admin-only surface.
        </p>
      </div>

      {error && (
        <Card className="error-card">
          <p>{error} <a href="/login" style={{ color: '#7ab8ff', marginLeft: 6 }}>Log in →</a></p>
        </Card>
      )}
      {note && <p className="ok-msg">{note}</p>}

      {!loaded ? (
        <Card className="muted-note">Loading…</Card>
      ) : (
        users.map((u) => (
          <Card key={u.user_id}>
            <div className="row">
              <div className="avatar">{u.username.slice(0, 2).toUpperCase()}</div>
              <div>
                <div className="name">{u.username}</div>
                <div className="email">{u.email}</div>
              </div>
              <div className="grow" />
              {!u.is_active && <span className="badge b-banned">BANNED</span>}
              <select
                value={u.role} disabled={u.locked}
                onChange={(e) => changeRole(u.user_id, e.target.value)}
              >
                {ROLES.map((r) => <option key={r} value={r}>{r}</option>)}
              </select>
              {!u.locked && (u.is_active ? (
                <Button variant="danger" onClick={() => ban(u.user_id)}>Ban</Button>
              ) : (
                <Button onClick={() => unban(u.user_id)}>Unban</Button>
              ))}
            </div>
            {u.locked && <p className="hint">Primary admin account — cannot be banned or demoted.</p>}
          </Card>
        ))
      )}
    </div>
  )
}
