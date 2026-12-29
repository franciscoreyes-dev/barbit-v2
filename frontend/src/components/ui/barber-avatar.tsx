import { useState } from 'react'
import { cn } from '@/lib/utils'
import { isDemo } from '@/lib/demo'
import andrea from '@/views/public/shop/photos/andrea.webp'
import luca from '@/views/public/shop/photos/luca.webp'

const sizes = { sm: 'size-7 text-xs', md: 'size-9 text-sm', lg: 'size-12 text-lg' }
const portraits = new Map([['Andrea Riva', andrea], ['Luca Conti', luca]])

export function BarberAvatar({ name, avatarUrl, size = 'md', className }: {
  name: string
  avatarUrl?: string | null
  size?: keyof typeof sizes
  className?: string
}) {
  const [failed, setFailed] = useState('')
  const url = avatarUrl || (isDemo ? portraits.get(name) : undefined)
  const style = cn(sizes[size], 'shrink-0 rounded-full', className)
  return url && failed !== url
    ? <span className={cn('grain-photo', style)}>
        <img src={url} alt="" onError={() => setFailed(url)} />
      </span>
    : <span aria-hidden className={cn(style, 'grid place-items-center bg-blue-50 font-semibold text-blue-700')}>
        {name.charAt(0).toUpperCase()}
      </span>
}
