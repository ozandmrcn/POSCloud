import type { InputHTMLAttributes } from 'react'

interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string
}

export function Input({ label, id, className = '', ...props }: InputProps) {
  return (
    <label className="flex flex-col gap-1.5 text-sm font-medium" htmlFor={id}>
      <span>{label}</span>
      <input
        id={id}
        className={`rounded-card border-border bg-surface text-foreground min-h-11 w-full border px-3 text-base font-normal focus:outline-2 focus:outline-offset-0 ${className}`}
        {...props}
      />
    </label>
  )
}
