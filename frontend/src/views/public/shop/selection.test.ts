import { afterEach, describe, expect, it, vi } from 'vitest'
import { offerKey, readSelection, resolveSelection, shopMenu } from './selection'

const cut = { id: 'a-cut', barber_id: 'a', name: 'Classic Cut', duration_minutes: 30, price: '30', is_active: true }
const otherCut = { ...cut, id: 'b-cut', barber_id: 'b', price: '30.00' }
const first = { id: 'a', user_id: 'one', name: 'Andrea', is_active: true, services: [cut] }
const second = { id: 'b', user_id: 'two', name: 'Luca', is_active: true, services: [otherCut] }
const team = [first, second]
const choice = { serviceId: cut.id, offer: offerKey(cut) }

afterEach(() => vi.unstubAllGlobals())

describe('Cobalt shop selections', () => {
  it('starts with an unselected, deduplicated menu and accepts either choice first', () => {
    const initial = resolveSelection(team, {})
    expect(initial.barber).toBeUndefined()
    expect(initial.service).toBeUndefined()
    expect(initial.services).toHaveLength(1)
    expect(resolveSelection(team, choice).barber).toBeUndefined()
    expect(resolveSelection(team, { barberId: 'b' }).service).toBeUndefined()
  })

  it('resolves equivalent offers to the selected barber’s own service ID', () => {
    const result = resolveSelection(team, { ...choice, barberId: 'b' })
    expect(result.service).toBe(otherCut)
  })

  it.each([{ price: '32' }, { duration_minutes: 45 }, { name: 'Short Cut' }])(
    'keeps distinct offers separate and requires a new choice after %o', change => {
      const updated = { ...first, services: [{ ...cut, ...change }] }
      expect(shopMenu([updated, second])).toHaveLength(2)
      expect(resolveSelection([updated, second], { ...choice, barberId: 'a' }).service).toBeUndefined()
    })

  it('restores a language reload without silently replacing a missing barber', () => {
    const saved = { ...choice, barberId: 'a' }
    vi.stubGlobal('sessionStorage', { getItem: () => JSON.stringify(saved) })
    const restored = readSelection('shop')
    expect(resolveSelection(team, restored).service).toBe(cut)
    expect(resolveSelection([second], restored).barber).toBeUndefined()
  })

  it('ignores malformed storage', () => {
    vi.stubGlobal('sessionStorage', { getItem: () => '{' })
    expect(readSelection('shop')).toEqual({})
  })
})
