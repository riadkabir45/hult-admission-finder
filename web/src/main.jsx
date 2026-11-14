import { StrictMode, useState } from 'react'
import { createRoot } from 'react-dom/client'
import Wizard from './components/Wizard.jsx'
import Landing from './Landing.jsx'
import { Nav, Icon } from './components/ui'
import Results from './Results.jsx'
import './index.css'
import './components/style.css'

function App() {
  const [result, setResult] = useState(null)
  const [started, setStarted] = useState(false)
  return (
    <div className="shell">
      <header className="topbar">
        <span className="logo">🎓 Admission Finder</span>
        <Nav active={started ? '/' : null} />
        <button
          className="clear-data"
          onClick={() => { localStorage.clear(); if (result) setResult(null); window.location.reload() }}
          title="Debug: wipe localStorage and restart the demo"
        >Clear data</button>
      </header>
      {result ? (
        <Results result={result} onRestart={() => setResult(null)} />
      ) : started ? (
        <Wizard onResult={setResult} />
      ) : (
        <Landing onStart={() => setStarted(true)} />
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
