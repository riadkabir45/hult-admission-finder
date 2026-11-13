import { StrictMode, useState } from 'react'
import { createRoot } from 'react-dom/client'
import Wizard from './components/Wizard.jsx'
import Results from './Results.jsx'
import './index.css'
import './components/style.css'

function App() {
  const [result, setResult] = useState(null)
  return (
    <div className="shell">
      <header className="topbar">
        <span className="logo">🎓 Admission Finder</span>
        <nav className="mainnav">
          <a href="/" className={result ? '' : 'active'}>Find my match</a>
          <a href="/stories.html">Stories</a>
          <a href="/reporter.html">Reporter</a>
          <a href="/admin.html">Moderation</a>
          <a href="/users.html">Administration</a>
        </nav>
        <button
          className="clear-data"
          onClick={() => { localStorage.clear(); if (result) setResult(null); window.location.reload() }}
          title="Debug: wipe localStorage and restart the demo"
        >Clear data</button>
      </header>
      {result ? (
        <Results result={result} onRestart={() => setResult(null)} />
      ) : (
        <Wizard onResult={setResult} />
      )}
      <footer className="foot">
        Every number on this page traces to an official source. Data is verified against
        admission circulars — check the stamp on each card.
      </footer>
    </div>
  )
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
