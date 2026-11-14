// Shared UI kit — every page composes these. PageFrame is the one true page shell.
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
}

export function Icon({ name, size = 17 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d={ICONS[name]} />
    </svg>
  )
}

// ── page registry: one entry per page ──
export const NAV_ITEMS = [
  { path: '/', label: 'Find my match', icon: 'target' },
  { path: '/stories', label: 'Mentor stories', icon: 'book' },
  { path: '/reporter', label: 'Submit a data change', icon: 'pen' },
  { path: '/admin', label: 'Edit moderation', icon: 'shield' },
  { path: '/users', label: 'User administration', icon: 'users' },
]

export function Nav({ active }) {
  return (
    <nav className="mainnav">
      {NAV_ITEMS.map((it) => (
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
  return (
    <div className="shell">
      <header className="topbar">
        <a className="logo brand-link" href="/" aria-label="Admission Finder home">
          <Icon name="target" size={18} /> Admission Finder
        </a>
        <Nav active={active} />
        <button
          className="clear-data"
          onClick={onClear}
          title="Debug: wipe localStorage and restart the demo"
        >
          <Icon name="trash" size={14} /> Clear data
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

// ── shared demo-state helpers (localStorage statefulness for the demo) ──
export function readStore(key, fallback = '[]') {
  try { return JSON.parse(localStorage.getItem(key) || fallback) } catch { return [] }
}
export function writeStore(key, value) {
  localStorage.setItem(key, JSON.stringify(value))
}
export function seedIfEmpty(key, rows) {
  if (!localStorage.getItem(key)) writeStore(key, rows)
}
export function clearDemoStores() {
  ;['hult_demo_edits', 'hult_demo_users', 'hult_demo_stories', 'hult_demo_unis'].forEach((k) => localStorage.removeItem(k))
}
