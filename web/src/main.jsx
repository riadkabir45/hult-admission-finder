import { StrictMode, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { PageFrame, clearDemoStores } from './components/ui'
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
  '/stories': { active: '/stories', render: () => <StoriesPage /> },
  '/reporter': { active: '/reporter', render: () => <ReporterPage /> },
  '/admin': { active: '/admin', render: () => <ModerationPage /> },
  '/users': { active: '/users', render: () => <UsersPage /> },
  '/login': { active: null, render: () => <LoginPage /> },
}

function App() {
  const [result, setResult] = useState(null)
  const [started, setStarted] = useState(false)
  const path = window.location.pathname.replace(/\.html$/, '').replace(/\/+$/, '') || '/'
  const route = ROUTES[path] || ROUTES['/']

  return (
    <PageFrame
      active={route.active}
      onClear={() => { localStorage.clear(); clearDemoStores(); window.location.href = '/' }}
    >
      {route.render({ result, setResult, started, setStarted })}
    </PageFrame>
  )
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
