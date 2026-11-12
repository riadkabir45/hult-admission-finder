import { useEffect, useState } from 'react'
import { getFormConfig, submitMatch } from './api'

export default function Wizard({ onResult }) {
  const [config, setConfig] = useState(null)
  const [answers, setAnswers] = useState({})
  const [step, setStep] = useState(0)
  const [error, setError] = useState(null)
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    getFormConfig().then(setConfig).catch((e) => setError(e.message))
  }, [])

  if (error) return <ErrorCard message={error} />
  if (!config) return <LoadingCard />

  const visibleSteps = config.steps.filter((s) => !s.branch_dep || s.branch_dep === branchOf(answers))
  const current = visibleSteps[step]
  const isLast = step === visibleSteps.length - 1
  const canAdvance = current && current.fields.every((f) => {
    const v = answers[f.field_name]
    const optional = f.validation_rules?.required === false
    if (optional) return true
    // dropdowns with an explicit "no preference" empty option count as answered
    if (f.field_type === 'dropdown' && f.options?.some((o) => o.value === '')) {
      return true
    }
    return v !== undefined && v !== '' && !(Array.isArray(v) && v.length === 0)
  })

  function branchOf(a) {
    if (a.institution_type) return a.institution_type.toLowerCase()
    return null
  }

  async function handleNext() {
    if (!isLast) return setStep(step + 1)
    setLoading(true)
    setError(null)
    try {
      const result = await submitMatch(buildPayload(answers))
      onResult(result)
    } catch (e) {
      setError(e.message)
      setLoading(false)
    }
  }

  return (
    <div className="w-full max-w-2xl">
      {/* progress */}
      <div className="mb-8 flex gap-2">
        {visibleSteps.map((_, i) => (
          <div key={i} className={`h-1.5 flex-1 rounded-full transition-colors ${i <= step ? 'bg-gold-400' : 'bg-navy-700'}`} />
        ))}
      </div>

      <p className="mb-2 text-sm font-medium tracking-wide text-gold-400 uppercase">
        Step {step + 1} of {visibleSteps.length}
      </p>
      <h2 className="mb-2 text-3xl font-bold text-white">{current.title}</h2>
      <p className="mb-8 text-ink-300">{current.prompt}</p>

      <div className="space-y-8">
        {current.fields.map((f) => (
          <div key={f.field_id}>
            <Field field={f} answers={answers} setAnswers={setAnswers} />
            {/* fixed-height slot: hint appears/disappears WITHOUT shifting layout */}
            <div className="hint-slot">
              <FieldRequirement field={f} answers={answers} />
            </div>
          </div>
        ))}
      </div>

      {error && <p className="mt-4 rounded-lg bg-rose-500/10 px-4 py-2 text-rose-300">{error}</p>}

      <div className="mt-8 flex justify-between">
        <button
          onClick={() => setStep(Math.max(0, step - 1))}
          disabled={step === 0}
          className="rounded-xl px-5 py-2.5 text-ink-300 transition hover:text-white disabled:opacity-30"
        >
          Back
        </button>
        <button
          onClick={handleNext}
          disabled={!canAdvance || loading}
          className="rounded-xl bg-gold-400 px-6 py-2.5 font-semibold text-navy-950 shadow-lg shadow-gold-500/20 transition hover:bg-gold-500 disabled:opacity-40"
        >
          {loading ? 'Checking…' : isLast ? 'Find my matches' : 'Continue'}
        </button>
      </div>
    </div>
  )
}

function buildPayload(a) {
  return {
    ssc_gpa: Number(a.ssc_gpa),
    hsc_gpa: Number(a.hsc_gpa),
    attempt_status: a.attempt_status,
    track: a.track,
    institution_type: a.institution_type,
    preferred_locations: a.preferred_locations || [],
    target_unit: a.target_unit || null,
    family_income_bracket: a.family_income_bracket || null,
  }
}

function Field({ field, answers, setAnswers }) {
  const value = answers[field.field_name]
  const set = (v) => setAnswers((prev) => ({ ...prev, [field.field_name]: v }))

  if (field.field_type === 'number_input') {
    const LABELS = {
      ssc_gpa: 'SSC GPA (out of 5.00)',
      hsc_gpa: 'HSC GPA (out of 5.00)',
    }
    return (
      <label className="block">
        <span className="mb-1.5 block text-sm font-medium text-ink-300">
          {LABELS[field.field_name] || field.field_name}
        </span>
        <input
          type="number" step="0.01" min={field.validation_rules?.min} max={field.validation_rules?.max}
          value={value ?? ''} onChange={(e) => set(e.target.value)}
          className="w-full rounded-xl border border-navy-700 bg-navy-900 px-4 py-3 text-lg text-white outline-none focus:border-gold-400"
        />
      </label>
    )
  }
  if (field.field_type === 'card_select') {
    const GROUPS = {
      attempt_status: 'Your attempt status',
      track: 'Which track do you want to study?',
      institution_type: 'Which type of institution?',
    }
    const title = GROUPS[field.field_name] || field.field_name
    return (
      <div>
        <p className="mb-2 text-sm font-semibold text-ink-300">{title}</p>
        <div className="grid gap-3 sm:grid-cols-1">
          {field.options.map((o) => (
            <button key={o.value} onClick={() => set(o.value)}
              className={`rounded-xl border px-5 py-4 text-left transition ${value === o.value ? 'border-gold-400 bg-gold-400/10' : 'border-navy-700 bg-navy-900 hover:border-navy-700/60 hover:bg-navy-800'}`}>
              <span className="font-medium text-white">{o.label}</span>
            </button>
          ))}
        </div>
      </div>
    )
  }
  if (field.field_type === 'multi_select') {
    const arr = value || []
    return (
      <div>
        <p className="hint">Multiple choice — pick as many as apply. Choose at least
          one (or "Anywhere"). Selected: {arr.length}</p>
        <div className="cards-multi">
          {field.options.map((o) => (
            <button key={o.value} type="button" aria-pressed={arr.includes(o.value)}
              onClick={() => set(arr.includes(o.value) ? arr.filter((x) => x !== o.value) : [...arr, o.value])}
              className={arr.includes(o.value) ? 'selected' : ''}>
              <span className="mark">{arr.includes(o.value) ? '✓' : '+'}</span>
              {o.label}
            </button>
          ))}
        </div>
        {arr.length === 0 && (
          <p className="hint-warn">Required: select at least one city to continue.</p>
        )}
      </div>
    )
  }

  // dropdown
  return (
    <label className="block">
      <select value={value ?? ''} onChange={(e) => set(e.target.value)}
        className="w-full rounded-xl border border-navy-700 bg-navy-900 px-4 py-3 text-white outline-none focus:border-gold-400">
        {field.options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </label>
  )
}


function fieldAnswered(f, answers) {
  const v = answers[f.field_name]
  const optional = f.validation_rules?.required === false
  if (optional) return true
  if (f.field_type === 'dropdown' && f.options?.some((o) => o.value === '')) return true
  if (v === undefined || v === '') return false
  if (Array.isArray(v)) return v.length > 0
  return true
}

function FieldRequirement({ field, answers }) {
  if (fieldAnswered(field, answers)) return null
  const what = {
    number_input: 'enter a value',
    card_select: 'choose one of the options above',
    multi_select: 'select at least one option',
    dropdown: 'pick an option',
  }[field.field_type] || 'answer this question'
  return <p className="hint-warn">Required: {what} to continue.</p>
}

function LoadingCard() {
  return <div className="animate-pulse text-ink-500">Loading form...</div>
}
function ErrorCard({ message }) {
  return <div className="rounded-xl bg-rose-500/10 px-6 py-4 text-rose-300">{message}</div>
}
