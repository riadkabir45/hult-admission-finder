import { StrictMode, useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { PageFrame, LoadingCard, ErrorCard, Card, canAccess, getAuth } from './components/ui'
import { getResult } from './components/api'
import Landing from './Landing.jsx'
import Wizard from './components/Wizard.jsx'
import Results from './Results.jsx'
import StoriesPage from './pages/StoriesPage.jsx'
import ReporterPage from './pages/ReporterPage.jsx'
import ModerationPage from './pages/ModerationPage.jsx'
import UsersPage from './pages/UsersPage.jsx'
import LoginPage from './pages/LoginPage.jsx'
import './index.css'
import './components/style.css'

function SavedResultPage({ resultId }) {
  const [result, setResult] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    getResult(resultId)
      .then(setResult)
      .catch(() => setError('Could not find this saved result. It may have been cleared.'))
  }, [resultId])

  if (error) return <ErrorCard message={error} />
  if (!result) return <LoadingCard text="Loading saved results…" />
  return <Results result={result} onRestart={() => { window.location.href = '/' }} />
}

// tiny router: each page is a sub-component; path decides which renders
const ROUTES = {
  '/': {
    active: '/',
    render: ({ result, setResult, started, setStarted }) =>
      result ? (
        <Results result={result} onRestart={() => setResult(null)} />
      ) : started ? (
        <Wizard onResult={setResult} />
      ) : (
        <Landing onStart={() => setStarted(true)} />
      ),
  },
  '/stories': { active: '/stories', roles: null, render: () => <StoriesPage /> },
  '/reporter': { active: '/reporter', roles: ['reporter', 'moderator', 'admin'], render: () => <ReporterPage /> },
  '/admin': { active: '/admin', roles: ['moderator', 'admin'], render: () => <ModerationPage /> },
  '/users': { active: '/users', roles: ['admin'], render: () => <UsersPage /> },
  '/login': { active: null, roles: null, render: () => <LoginPage /> },
}

function AccessDenied({ loggedIn }) {
  return (
    <Card className="error-card">
      <p>
        {loggedIn
          ? 'Your account does not have permission to view this page.'
          : 'Please log in with an authorized account to view this page.'}
        {!loggedIn && <a href="/login" style={{ color: '#7ab8ff', marginLeft: 8 }}>Log in →</a>}
      </p>
    </Card>
  )
}

function App() {
  const [result, setResult] = useState(null)
  const [started, setStarted] = useState(false)
  const path = window.location.pathname.replace(/\.html$/, '').replace(/\/+$/, '') || '/'
  const resultMatch = path.match(/^\/results\/([^/]+)$/)
  const route = ROUTES[path] || ROUTES['/']
  const auth = getAuth()
  const allowed = resultMatch ? true : canAccess(route.roles, auth?.user?.role || null)

  return (
    <PageFrame
      active={resultMatch ? '/' : route.active}
      onClear={() => { localStorage.clear(); window.location.href = '/' }}
    >
      {resultMatch ? (
        <SavedResultPage resultId={resultMatch[1]} />
      ) : !allowed ? (
        <AccessDenied loggedIn={!!auth?.token} />
      ) : (
        route.render({ result, setResult, started, setStarted })
      )}
    </PageFrame>
  )
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
