import { useEffect, useState } from 'react'
import { Card, Button, readStore, writeStore, seedIfEmpty, authHeaders } from '../components/ui'

const USERS_KEY = 'hult_demo_users'
const ROLES = ['customer', 'reporter', 'moderator', 'admin']

function seedDemo() {
  seedIfEmpty(USERS_KEY, [
    { user_id: 1, username: 'admin', email: 'admin@demo.bd', role: 'admin', is_active: true, locked: true },
    { user_id: 2, username: 'moderator_nusrat', email: 'nusrat@demo.bd', role: 'moderator', is_active: true },
    { user_id: 3, username: 'reporter_tanvir', email: 'tanvir@demo.bd', role: 'reporter', is_active: true },
    { user_id: 4, username: 'reporter_rakib', email: 'rakib@demo.bd', role: 'reporter', is_active: true },
    { user_id: 5, username: 'student_rifat', email: 'rifat@demo.bd', role: 'customer', is_active: true },
    { user_id: 6, username: 'spammer_khalek', email: 'khalek@demo.bd', role: 'customer', is_active: false },
  ])
}

export default function UsersPage() {
  const [users, setUsers] = useState([])
  const [note, setNote] = useState('')

  useEffect(() => { load() }, [])

  async function load() {
    let list = null
    try {
      const r = await fetch('/api/users', { headers: { ...authHeaders(), 'X-Role': 'admin' } })
      if (r.ok) {
        const remote = await r.json()
        if (remote.length) {
          list = remote.map((u) => ({
            ...u, is_active: !!u.is_active, locked: u.username === 'admin',
          }))
          writeStore(USERS_KEY, list)
        }
      }
    } catch { /* API down -> local */ }
    if (!list) { seedDemo(); list = readStore(USERS_KEY) }
    setUsers(list)
  }

  function localAct(id, mutate) {
    const list = readStore(USERS_KEY)
    for (const u of list) if (u.user_id === id) mutate(u)
    writeStore(USERS_KEY, list)
    setUsers(list)
  }

  const ban = (id) => localAct(id, (u) => { u.is_active = false })
  const unban = (id) => localAct(id, (u) => { u.is_active = true })
  const changeRole = (id, role) => {
    localAct(id, (u) => { u.role = role })
    setNote(role === 'admin' ? 'Promoted to admin — this user now has full control.' : '')
  }

  return (
    <div>
      <div className="page-head">
        <h1>Administration — users & roles</h1>
        <p className="sub">
          Ban abusive accounts, promote trusted reporters to moderators. Admin-only surface.
        </p>
      </div>

      {note && <p className="ok-msg">{note}</p>}
      {users.map((u) => (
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
      ))}
    </div>
  )
}
