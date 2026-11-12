export default function Badge({ eligibility, tier }) {
  const isEligible = eligibility === 'eligible'
  const tierStyle = {
    Safety: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40',
    Match: 'bg-gold-400/15 text-gold-400 border-gold-400/40',
    Reach: 'bg-rose-500/15 text-rose-300 border-rose-500/40',
    Estimate: 'bg-ink-500/15 text-ink-300 border-ink-500/40',
  }[tier] || 'bg-ink-500/15 text-ink-300 border-ink-500/40'

  return (
    <div className="flex items-center gap-2">
      <span
        className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold border ${isEligible ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40' : 'bg-rose-500/15 text-rose-300 border-rose-500/40'}`}
      >
        <span className={`h-2 w-2 rounded-full ${isEligible ? 'bg-emerald-400' : 'bg-rose-400'}`} />
        {isEligible ? 'Eligible' : 'Not eligible'}
      </span>
      {isEligible && (
        <span className={`rounded-full px-3 py-1 text-xs font-semibold border ${tierStyle}`}>
          {tier}
        </span>
      )}
    </div>
  )
}
