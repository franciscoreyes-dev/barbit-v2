import { find } from 'geo-tz'
import { z } from 'zod'
import { AppError } from './errors'

export const shopAddress = z.string().trim().min(1).max(300)
export const shopCity = z.string().trim().min(2).max(100)

const photonResponse = z.object({
  features: z.array(z.object({
    geometry: z.object({
      coordinates: z.tuple([z.number().min(-180).max(180), z.number().min(-90).max(90)]),
    }),
    properties: z.object({
      type: z.string(),
      city: z.string().optional(),
      district: z.string().optional(),
      locality: z.string().optional(),
    }),
  })),
})

const normalize = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').trim().toLowerCase()

// Demo sessions must never send visitor input to a remote service. Older
// registrations also have only a city, with no street address to geocode.
async function cityTimezone(city: string, address: string | null) {
  const { loadCities } = await import('i18n-cities')
  const demo = process.env.DEMO_MODE === 'true'
  const size = demo ? 10000 : 1000
  const [it, en] = await Promise.all(['it', 'en'].map(locale => loadCities({ locale, size })))
  const [name, ...qualifiers] = city.split(',').map(normalize)
  const addressParts = address?.split(',').slice(1).map(normalize) ?? []
  const matches = it.search(name, { limit: 50 }).flatMap(place => {
    const english = en.get(place.id)!
    const regions = [place.region, english.region, place.country, english.country, place.countryCode].map(normalize)
    if (![place.name, english.name].map(normalize).includes(name) ||
        !qualifiers.every(part => regions.includes(part))) return []
    return [{ zone: place.timezone, regionMatch: addressParts.some(part => regions.includes(part)) }]
  })
  if (!matches.length) throw new AppError('ADDRESS_UNRESOLVED', 422)
  // Never guess between distinct zones when upgrading real city-only records.
  if (!demo && new Set(matches.map(match => match.zone)).size > 1) {
    throw new AppError('ADDRESS_UNRESOLVED', 422)
  }
  // For synthetic shops prefer a region in the address, then the largest city.
  return (matches.find(match => match.regionMatch) ?? matches[0]).zone
}

export async function resolveShopTimezone(address: string | null, city: string | null): Promise<string> {
  if (!city?.trim()) throw new AppError('ADDRESS_UNRESOLVED', 422)
  if (process.env.DEMO_MODE === 'true' || !address?.trim()) return cityTimezone(city, address)

  const url = new URL(process.env.PHOTON_URL || 'https://photon.komoot.io/api/')
  url.searchParams.set('q', [address.trim(), city.trim()].join(', '))
  url.searchParams.set('limit', '5')
  let result: z.infer<typeof photonResponse>
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(6000) })
    if (!response.ok) throw new Error()
    result = photonResponse.parse(await response.json())
  } catch {
    throw new AppError('GEOCODER_UNAVAILABLE', 503)
  }

  const locality = normalize(city.split(',')[0])
  const zones = new Set<string>()
  for (const { properties, geometry } of result.features) {
    if (!['house', 'street'].includes(properties.type)) continue
    const places = [properties.city, properties.district, properties.locality]
    if (!places.some(place => place && normalize(place) === locality)) continue
    // GeoJSON gives longitude first. The boundary lookup takes latitude first.
    const [lon, lat] = geometry.coordinates
    for (const zone of find(lat, lon)) zones.add(zone)
  }
  if (zones.size !== 1) throw new AppError('ADDRESS_UNRESOLVED', 422)
  return [...zones][0]
}
