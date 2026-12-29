import type { ReactNode } from 'react'
import chairs from '@/views/public/shop/photos/chairs.webp'

export function PhotoSplit({ title, photo = chairs, children }: {
  title: string
  photo?: string
  children: ReactNode
}) {
  return (
    <main className="frame-width photo-split">
      <div className="studio-gallery">
        <img src={photo} className="studio-photo" alt="" />
        <p className="cover-title">{title}</p>
      </div>
      <section>{children}</section>
    </main>
  )
}
