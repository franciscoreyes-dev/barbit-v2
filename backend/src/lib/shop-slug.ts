import slugify from 'slugify'
import { AppError } from './errors'

// These segments have static handlers under /shops.
export function shopSlug(name: string) {
  const slug = slugify(name, {lower:true, strict:true})
  if (!slug || slug.length > 100 || slug === 'mine' || slug === 'search') {
    throw new AppError('SLUG_TAKEN', 409)
  }
  return slug
}
