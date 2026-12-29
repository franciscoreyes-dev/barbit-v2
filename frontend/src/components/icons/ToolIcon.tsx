import { Scissors } from 'lucide-react'

export function ToolIcon({ name }: { name: string }) {
  const paths: Record<string, string> = {
    'Signature Fade': 'M7 3h10v7l-2 3v6a3 3 0 0 1-6 0v-6l-2-3z M7 6h10M7 10h10M10 3v2m4-2v2m-2 9v2',
    'Rituale Barba': 'M4 20 18 6l2 2L8 20H4z M4 20 7 4q.6-2 2-1l1 1-1 7 M16 8l2 2',
    'Cut & Shave': 'M4 3h16v5H4z M4 5.5h16M8 8l2 4v8q2 3 4 0v-8l2-4 M10 13h4',
  }
  return paths[name]
    ? <svg width="24" height="24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24" aria-hidden><path d={paths[name]} /></svg>
    : <Scissors size={24} strokeWidth={1.6} aria-hidden />
}
