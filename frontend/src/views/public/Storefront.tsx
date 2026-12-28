import { useId } from 'react'
import { Scissors } from 'lucide-react'

// Local illustration shared by the shop listing and profile.
export default function Storefront() {
  const stripes = useId()
  return (
    <svg aria-hidden viewBox="0 0 360 224" className="mx-auto w-full max-w-[390px]" fill="none">
      <defs>
        <pattern id={stripes} width="12" height="22" patternUnits="userSpaceOnUse">
          <path fill="#fff3d7" d="M0 0h12v22H0z" />
          <path fill="#bf5338" d="M0 10 12 0v7L0 17z" />
        </pattern>
      </defs>
      <circle cx="180" cy="139" r="127" fill="#edc598" />
      <path d="M15 210h330m-290 6h120m16 0h75" stroke="#97563b" strokeLinecap="round" />
      <path fill="#163e35" d="M68 45h224v164H68z" />
      <path fill="#285449" d="M62 36h236v10H62zm12 17h212v23H74zM79 94h112v105H79zm119 0h82v115h-82z" />
      <path stroke="#e8bd7d" d="M82 64h70m56 0h70M84 99h102v96H84zm120 0h70v110h-70z" />
      <Scissors x={168} y={52} size={24} stroke="#fff1d2" strokeWidth={1.6} />
      <path fill="#a6c4b8" d="M90 105h90v78H90zm120 0h58v67h-58z" />
      <path fill="#f3eddc" opacity=".38" d="M90 147l41-42h14l-55 56zm11 36 76-78h3v10l-66 68zm109-44 34-34h10l-44 44z" />
      <path stroke="#163e35" strokeWidth="4" d="M135 105v78m75-4h58m-176 2h86" />
      <path stroke="#163e35" d="M112 105v18m46-18v18m65 25 16-16 16 16" />
      <path fill="#a94932" d="M101 132q11-21 22 0zm46 0q11-21 22 0zm75 15h34v12h-34z" />
      <circle cx="262" cy="183" r="3" fill="#e8bd7d" />
      {Array.from({ length: 10 }, (_, i) => (
        <path key={i} d={`M${65 + 23 * i} 80h23l${(i - 4) * 2} 14a12.5 9 0 0 1-25 0z`} fill={i % 2 ? '#fce8c3' : '#b95539'} />
      ))}
      <path stroke="#163e35" strokeWidth="4" d="M293 107h21v12m-21 44h21v-9" />
      <rect x="307" y="115" width="14" height="43" rx="6" fill={`url(#${stripes})`} stroke="#163e35" strokeWidth="2" />
      <path fill="#336650" d="M45 191c-19-3-31-40-4-15-9-56 20-45 10 1 19-33 24 6-6 14z" />
      <path fill="#b95539" d="M30 187h30l-5 22H35z" />
    </svg>
  )
}
