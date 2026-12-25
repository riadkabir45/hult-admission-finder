// Shared UI kit — every page composes these. PageFrame is the one true page shell.
import { useEffect, useState } from 'react'
export function Card({ children, className = '' }) {
  return <div className={`card ${className}`}>{children}</div>
}

export function Button({ children, onClick, disabled, variant = 'primary', className = '' }) {
  const cls = variant === 'ghost' ? 'btn ghost' : variant === 'danger' ? 'btn danger' : 'btn'
  return (
    <button className={`${cls} ${className}`} onClick={onClick} disabled={disabled}>
      {children}
    </button>
  )
}

export function LoadingCard({ text = 'Loading…' }) {
  return <Card className="muted-note">{text}</Card>
}

export function ErrorCard({ message }) {
  return (
    <Card className="error-card">
      <p>{message}</p>
    </Card>
  )
}

// ── icons ──
export const ICONS = {
  target: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Zm0 4a6 6 0 1 1 0 12 6 6 0 0 1 0-12Zm0 4a2 2 0 1 0 0 4 2 2 0 0 0 0-4Z',
  book: 'M4 4h7a3 3 0 0 1 3 3v13a2.5 2.5 0 0 0-2.5-2.5H4V4Zm16 0h-4a3 3 0 0 0-3 3v13a2.5 2.5 0 0 1 2.5-2.5H20V4Z',
  pen: 'M3 17.2V21h3.8L17.9 9.9l-3.8-3.8L3 17.2ZM20.7 7.1a1 1 0 0 0 0-1.4l-2.4-2.4a1 1 0 0 0-1.4 0L15 5.2l3.8 3.8 1.9-1.9Z',
  shield: 'M12 2 4 5v6c0 5 3.4 9.7 8 11 4.6-1.3 8-6 8-11V5l-8-3Zm0 4 4 1.5V11c0 3.4-1.7 6.6-4 7.9-2.3-1.3-4-4.5-4-7.9V7.5L12 6Z',
  users: 'M9 4a3.5 3.5 0 1 1 0 7 3.5 3.5 0 0 1 0-7Zm7.5 1a3 3 0 1 1 0 6 3 3 0 0 1 0-6ZM2 19c0-3 3.1-5 7-5s7 2 7 5v1H2v-1Zm15.5-4.5c2.5.4 4.5 1.9 4.5 4.5v1h-4.2c.1-.4.2-.9.2-1.5 0-1.6-.2-2.9-.5-4Z',
  trash: 'M9 3h6l1 2h4v2H4V5h4l1-2Zm-3 6h12l-1 12a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2L6 9Zm4 3v7h2v-7h-2Zm4 0v7h2v-7h-2Z',
  person: 'M12 4a4 4 0 1 1 0 8 4 4 0 0 1 0-8Zm-8 16c0-3.3 3.6-5.5 8-5.5s8 2.2 8 5.5v1H4v-1Z',
  logout: 'M10 3h8a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-8v-2h8V5h-8V3Zm-.6 5.6L8 10H2v4h6l1.4 1.4L11 12l-1.6-1.4Z',
}

export function Icon({ name, size = 17 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d={ICONS[name]} />
    </svg>
  )
}

// ── page registry: one entry per page, gated by role ──
export const NAV_ITEMS = [
  { path: '/', label: 'Find my match', icon: 'target', roles: null },
  { path: '/stories', label: 'Mentor stories', icon: 'book', roles: null },
  { path: '/reporter', label: 'Submit a data change', icon: 'pen', roles: ['reporter', 'moderator', 'admin'] },
  { path: '/admin', label: 'Edit moderation', icon: 'shield', roles: ['moderator', 'admin'] },
  { path: '/users', label: 'User administration', icon: 'users', roles: ['admin'] },
]

export function canAccess(roles, userRole) {
  return !roles || (!!userRole && roles.includes(userRole))
}

export function Nav({ active, role }) {
  const visible = NAV_ITEMS.filter((it) => canAccess(it.roles, role))
  return (
    <nav className="mainnav">
      {visible.map((it) => (
        <a
          key={it.path}
          href={it.path}
          title={it.label}
          aria-label={it.label}
          className={active === it.path ? 'active icon-only' : 'icon-only'}
        >
          <Icon name={it.icon} />
        </a>
      ))}
    </nav>
  )
}

// ── the centralized page frame every page renders inside ──
export function PageFrame({ active, children, onClear }) {
  const [user, setUser] = useState(getAuth()?.user || null)

  useEffect(() => {
    const sync = () => setUser(getAuth()?.user || null)
    window.addEventListener('hult-auth-change', sync)
    window.addEventListener('storage', sync)
    return () => {
      window.removeEventListener('hult-auth-change', sync)
      window.removeEventListener('storage', sync)
    }
  }, [])

  async function logout() {
    try {
      await fetch('/api/auth/logout', { method: 'POST', headers: authHeaders() })
    } catch { /* ignore */ }
    setAuth(null)
    setUser(null)
    window.location.href = '/'
  }

  return (
    <div className="shell">
      <header className="topbar">
        <a className="logo brand-link" href="/" aria-label="Admission Finder home">
          <Icon name="target" size={18} /> Admission Finder
        </a>
        <Nav active={active} role={user?.role || null} />
        {user ? (
          <span className="user-chip" title={`Logged in as ${user.username} (${user.role})`}>
            <span className={`badge b-${user.role}`}>{user.role}</span>
            {user.username}
            <button className="icon-btn" onClick={logout} title="Log out" aria-label="Log out">
              <Icon name="logout" size={14} />
            </button>
          </span>
        ) : (
          <a className="login-link" href="/login" title="Log in or register">
            <Icon name="person" size={15} /> Log in
          </a>
        )}
        <button
          className="clear-data"
          onClick={onClear}
          title="Debug: wipe localStorage and restart the demo"
          aria-label="Clear demo data"
        >
          <Icon name="trash" size={15} />
        </button>
      </header>
      <div className="page-anim" key={active}>{children}</div>
      <footer className="foot">
        Every number on this page traces to an official source. Data is verified against
        admission circulars — check the stamp on each card.
      </footer>
    </div>
  )
}

// ── auth state (localStorage token; sessions persisted in SQL auth_sessions) ──
export const AUTH_KEY = 'hult_auth'
export function getAuth() {
  try { return JSON.parse(localStorage.getItem(AUTH_KEY) || 'null') } catch { return null }
}
export function setAuth(auth) {
  if (auth) localStorage.setItem(AUTH_KEY, JSON.stringify(auth))
  else localStorage.removeItem(AUTH_KEY)
  window.dispatchEvent(new Event('hult-auth-change'))
}
export function authHeaders() {
  const a = getAuth()
  return a?.token ? { 'X-Auth-Token': a.token } : {}
}

// ── human-readable field labels & values (shared by reporter + moderation) ──
export const FIELD_LABELS = {
  min_total_gpa: 'Minimum total GPA',
  min_ssc_gpa: 'Minimum SSC GPA',
  min_hsc_gpa: 'Minimum HSC GPA',
  allows_second_timer: 'Allows second timers',
  second_timer_penalty: 'Second-timer penalty',
  est_tuition_bdt: 'Yearly tuition',
}
export const CURRENCY = '\u09F3'
export function fmtValue(field, v) {
  if (field === 'allows_second_timer') return v ? 'Yes' : 'No'
  if (field === 'est_tuition_bdt' && typeof v === 'number') return CURRENCY + v.toLocaleString('en-BD')
  return String(v)
}
export function fmtChange(changes, before) {
  return Object.entries(changes || {}).map(([f, v]) => {
    const label = FIELD_LABELS[f] || f
    const b = before && f in before ? fmtValue(f, before[f]) : null
    return b !== null ? `${label}: ${b} \u2192 ${fmtValue(f, v)}` : `${label}: ${fmtValue(f, v)}`
  }).join(' \u00B7 ')
}
