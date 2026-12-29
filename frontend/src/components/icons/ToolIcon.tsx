import { Droplets, Scissors, Sparkles } from 'lucide-react'
import type { ServiceIcon } from '@/types'

const paths = {
  clipper: 'M7 3h10v7l-2 3v6a3 3 0 0 1-6 0v-6l-2-3z M7 6h10M7 10h10M10 3v2m4-2v2m-2 9v2',
  'straight-razor': 'M4 20 18 6l2 2L8 20H4z M4 20 7 4q.6-2 2-1l1 1-1 7 M16 8l2 2',
  razor: 'M4 3h16v5H4z M4 5.5h16M8 8l2 4v8q2 3 4 0v-8l2-4 M10 13h4',
  comb: 'M3 16V9a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v7M3 10h18M6 10v6m3-6v6m3-6v6m3-6v6m3-6v6',
  dryer: 'M8 4a5 5 0 0 0 0 10l13-2V6L8 4z M7 14l2 7h4l-2-7M17 6v6M8 7v4',
}

export function defaultServiceIcon(name: string): ServiceIcon {
  switch (name) {
    case 'Signature Fade': return 'clipper'
    case 'Rituale Barba': return 'straight-razor'
    case 'Cut & Shave': return 'razor'
    default: return 'scissors'
  }
}

export function ToolIcon({ name, icon }: { name: string; icon?: ServiceIcon | null }) {
  const tool = icon ?? defaultServiceIcon(name)
  const props = { 'aria-hidden': true, 'data-tool': tool, strokeWidth: 1.6 }
  if (tool === 'scissors') return <Scissors {...props} size={24} />
  if (tool === 'drops') return <Droplets {...props} size={24} />
  if (tool === 'sparkles') return <Sparkles {...props} size={24} />
  return <svg {...props} width="24" height="24" fill="none" stroke="currentColor"
    strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24"><path d={paths[tool]} /></svg>
}
