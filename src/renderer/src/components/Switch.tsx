interface SwitchProps {
  label: string
  checked: boolean
  onChange: (checked: boolean) => void
  disabled?: boolean
}

export function Switch({ label, checked, onChange, disabled = false }: SwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className="flex min-h-11 w-full items-center justify-between gap-4 text-left disabled:opacity-50"
    >
      <span>{label}</span>
      <span
        aria-hidden="true"
        className={`flex h-7 w-12 shrink-0 items-center rounded-full p-1 transition-colors ${checked ? 'bg-primary justify-end' : 'bg-muted justify-start'}`}
      >
        <span className="bg-surface size-5 rounded-full" />
      </span>
    </button>
  )
}
