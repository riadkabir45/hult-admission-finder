// Shared UI kit — every React page composes these, so spacing/looks stay consistent.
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

// ── Nav bar (shared with static pages' markup) ──
export const ICONS = {
  target: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Zm0 4a6 6 0 1 1 0 12 6 6 0 0 1 0-12Zm0 4a2 2 0 1 0 0 4 2 2 0 0 0 0-4Z',
  book: 'M4 4h7a3 3 0 0 1 3 3v13a2.5 2.5 0 0 0-2.5-2.5H4V4Zm16 0h-4a3 3 0 0 0-3 3v13a2.5 2.5 0 0 1 2.5-2.5H20V4Z',
  pen: 'M3 17.2V21h3.8L17.9 9.9l-3.8-3.8L3 17.2ZM20.7 7.1a1 1 0 0 0 0-1.4l-2.4-2.4a1 1 0 0 0-1.4 0L15 5.2l3.8 3.8 1.9-1.9Z',
  shield: 'M12 2 4 5v6c0 5 3.4 9.7 8 11 4.6-1.3 8-6 8-11V5l-8-3Zm0 4 4 1.5V11c0 3.4-1.7 6.6-4 7.9-2.3-1.3-4-4.5-4-7.9V7.5L12 6Z',
  users: 'M9 4a3.5 3.5 0 1 1 0 7 3.5 3.5 0 0 1 0-7Zm7.5 1a3 3 0 1 1 0 6 3 3 0 0 1 0-6ZM2 19c0-3 3.1-5 7-5s7 2 7 5v1H2v-1Zm15.5-4.5c2.5.4 4.5 1.9 4.5 4.5v1h-4.2c.1-.4.2-.9.2-1.5 0-1.6-.2-2.9-.5-4Z',
}

export function Icon({ name, size = 15 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d={ICONS[name]} />
    </svg>
  )
}

const NAV_ITEMS = [
  { href: '/', label: 'Find my match', icon: 'target' },
  { href: '/stories.html', label: 'Stories', icon: 'book' },
  { href: '/reporter.html', label: 'Reporter', icon: 'pen' },
  { href: '/admin.html', label: 'Moderation', icon: 'shield' },
  { href: '/users.html', label: 'Administration', icon: 'users' },
]

export function Nav({ active }) {
  return (
    <nav className="mainnav">
      {NAV_ITEMS.map((it) => (
        <a key={it.href} href={it.href} className={active === it.href ? 'active' : ''}>
          <Icon name={it.icon} /> {it.label}
        </a>
      ))}
    </nav>
  )
}
