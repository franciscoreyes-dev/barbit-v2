import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { resolveShopTimezone } from '../../src/lib/shop-location'
import { shopDay } from '../../src/lib/time'

const lookup = vi.fn()
const house = (city: string, coordinates: number[]) => ({
  properties: { type: 'house', city }, geometry: { coordinates },
})

beforeEach(() => {
  vi.stubEnv('DEMO_MODE', 'false')
  vi.stubGlobal('fetch', lookup.mockReset())
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

it('uses the full address and local boundaries, including daylight saving', async () => {
  lookup.mockResolvedValue(Response.json({ features: [house('New York', [-73.9857, 40.7484])] }))
  const zone = await resolveShopTimezone('350 5th Avenue', 'New York')
  expect(lookup.mock.calls[0][0].searchParams.get('q')).toBe('350 5th Avenue, New York')
  expect(zone).toBe('America/New_York')
  expect(shopDay('2026-03-08', zone)).toMatchObject({
    from: '2026-03-08T05:00:00.000Z', until: '2026-03-09T04:00:00.000Z',
  })
})

it('rejects missing, contradictory or ambiguous address results', async () => {
  const oregon = house('Portland', [-122.67, 45.52])
  const maine = house('Portland', [-70.26, 43.66])
  for (const features of [[], [house('Paris', [2.35, 48.86])], [oregon, maine]]) {
    lookup.mockResolvedValueOnce(Response.json({ features }))
    await expect(resolveShopTimezone('1 Main Street', 'Portland'))
      .rejects.toMatchObject({ code: 'ADDRESS_UNRESOLVED', statusCode: 422 })
  }
})

it('does not default to a zone on provider errors or malformed coordinates', async () => {
  lookup.mockRejectedValueOnce(new Error('timeout'))
    .mockResolvedValueOnce(new Response(null, { status: 429 }))
    .mockResolvedValueOnce(Response.json({ features: [house('Tokyo', [139, 120])] }))
  for (let i = 0; i < 3; i++) {
    await expect(resolveShopTimezone('1 Street', 'Tokyo'))
      .rejects.toMatchObject({ code: 'GEOCODER_UNAVAILABLE', statusCode: 503 })
  }
})

it('resolves demo and legacy locations offline', async () => {
  expect(await resolveShopTimezone(null, 'Roma, Italia')).toBe('Europe/Rome')
  await expect(resolveShopTimezone(null, 'Portland')).rejects.toMatchObject({ code: 'ADDRESS_UNRESOLVED' })
  vi.stubEnv('DEMO_MODE', 'true')
  expect(await resolveShopTimezone('Via Brera 18', 'Milano')).toBe('Europe/Rome')
  expect(await resolveShopTimezone('1 Main Street', 'Portland, Maine')).toBe('America/New_York')
  expect(await resolveShopTimezone('1 Main Street, Maine', 'Portland')).toBe('America/New_York')
  expect(await resolveShopTimezone('1 Main Street', 'Portland, Oregon')).toBe('America/Los_Angeles')
  await expect(resolveShopTimezone('123', 'NoSuchPlace')).rejects.toMatchObject({ code: 'ADDRESS_UNRESOLVED' })
  expect(lookup).not.toHaveBeenCalled()
})
