import type { HTMLAttributes } from 'react'

export function Card({ className = '', ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={`rounded-card border-border bg-surface border p-4 ${className}`} {...props} />
  )
}
