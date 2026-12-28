import type { ReactNode } from 'react'

export function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-2">
      <h2 className="text-[11px] font-semibold tracking-wider text-slate-500 uppercase">{title}</h2>
      {children}
    </section>
  )
}

export function Chip({
  label,
  isOn,
  hiddenCount = 0,
  onToggle,
}: {
  label: string
  isOn: boolean
  /** Anime this filter keeps out of the graph while it is off. */
  hiddenCount?: number
  onToggle: () => void
}) {
  return (
    <button
      type="button"
      aria-pressed={isOn}
      onClick={onToggle}
      title={
        hiddenCount > 0
          ? `${String(hiddenCount)} anime${hiddenCount > 1 ? 's' : ''} masqué${hiddenCount > 1 ? 's' : ''}`
          : undefined
      }
      className={`rounded-full px-2 py-0.5 text-[11px] font-medium transition-colors ${
        isOn
          ? 'bg-blue-600 text-white hover:bg-blue-500'
          : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
      }`}
    >
      {label}
      {hiddenCount > 0 && <span className="ml-1 text-slate-400 tabular-nums">+{hiddenCount}</span>}
    </button>
  )
}

export function ChipGroup({ children }: { children: ReactNode }) {
  return <div className="flex flex-wrap gap-1.5">{children}</div>
}
