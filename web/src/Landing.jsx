import { Icon } from './components/ui'

export default function Landing({ onStart }) {
  return (
    <div className="landing">
      <section className="hero card">
        <p className="eyebrow">Built for students with no counselor</p>
        <h1>
          Which university can you <em>actually</em> get into — and what will it really cost?
        </h1>
        <p className="sub">
          Enter your SSC and HSC GPA. In two minutes you'll see which universities you're
          eligible for, which scholarships and tuition waivers you qualify for without knowing it,
          and what you'd actually pay after the waivers.
        </p>
        <button className="btn cta" onClick={onStart}>
          Check my eligibility — 2 minutes
        </button>
        <div className="hero-links">
          <a href="/stories.html"><Icon name="book" /> Seniors' stories</a>
        </div>
      </section>

      <div className="value-row">
        <div className="card value">
          <h3>Your real eligibility</h3>
          <p>
            Every university's GPA rules, second-timer policies and subject requirements —
            checked against your scores, not guessed.
          </p>
        </div>
        <div className="card value">
          <h3>Scholarships you didn't know about</h3>
          <p>
            Merit and need-based waivers matched to your profile — including the fine print
            (CGPA retention, duration caps) that surprises students later.
          </p>
        </div>
        <div className="card value">
          <h3>What you'd actually pay</h3>
          <p>
            Sticker price minus every waiver you qualify for — the real out-of-pocket number
            your family plans around.
          </p>
        </div>
      </div>

      <p className="foot">
        Every number traces to an official source and is moderated before it reaches you.
      </p>
    </div>
  )
}
