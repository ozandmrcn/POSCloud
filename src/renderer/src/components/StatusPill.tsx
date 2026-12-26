import { CircleAlert, CircleCheck, LoaderCircle } from 'lucide-react'

import type { StatusTone } from '../../../shared/connection-status'

export type { StatusTone } from '../../../shared/connection-status'

const tones = {
  success: { Icon: CircleCheck, className: 'bg-success-soft text-success' },
  warning: { Icon: LoaderCircle, className: 'bg-warning-soft text-warning' },
  danger: { Icon: CircleAlert, className: 'bg-danger-soft text-danger' },
}

/** A status always shows words, a color and an icon together. */
export function StatusPill({ tone, label }: { tone: StatusTone; label: string }) {
  const { Icon, className } = tones[tone]

  return (
    <span
      role="status"
      data-tone={tone}
      className={`inline-flex items-center gap-2 rounded-full px-3 py-1 text-sm font-medium ${className}`}
    >
      <Icon aria-hidden="true" className="size-4 shrink-0" />
      {label}
    </span>
  )
}
