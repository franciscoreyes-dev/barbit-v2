import type React from 'react'
import { cva, type VariantProps } from 'class-variance-authority'
import { Hint } from './hint'
import { cn } from '@/lib/utils'

export const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 rounded-xl text-sm font-semibold transition-colors disabled:not-aria-busy:bg-slate-100 disabled:not-aria-busy:text-slate-500 disabled:not-aria-busy:shadow-none',
  {
    variants: {
      variant: {
        default: 'cobalt-action bg-blue-600 text-white shadow-[0_3px_8px_#304ffe1f] hover:bg-blue-700',
        outline: 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50',
        ghost: 'hover:bg-slate-100 text-slate-700',
        destructive: 'bg-red-600 text-white hover:bg-red-700',
      },
      size: {
        default: 'min-h-11 px-4 py-2',
        sm: 'min-h-10 px-3 text-sm',
        lg: 'min-h-14 rounded-2xl px-6 py-3 text-base',
        icon: 'size-11',
      },
    },
    defaultVariants: { variant: 'default', size: 'default' },
  }
)

interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {}

export function Button({ className, variant, size, title, ...props }: ButtonProps) {
  const button = <button className={cn(buttonVariants({ variant, size, className }))} {...props} />
  return title ? <Hint title={title}>{button}</Hint> : button
}
