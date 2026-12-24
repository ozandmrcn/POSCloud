import type { ButtonHTMLAttributes } from 'react'

const variants = {
  primary: 'bg-primary text-primary-foreground hover:brightness-110',
  secondary: 'bg-beige text-foreground hover:brightness-95',
  ghost: 'text-foreground hover:bg-beige',
}

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: keyof typeof variants
}

export function Button({
  variant = 'primary',
  className = '',
  type = 'button',
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      className={`rounded-card inline-flex min-h-11 items-center justify-center gap-2 px-4 font-medium disabled:opacity-50 ${variants[variant]} ${className}`}
      {...props}
    />
  )
}
