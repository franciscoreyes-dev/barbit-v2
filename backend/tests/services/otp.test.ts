import { describe, it, expect, vi, beforeEach } from 'vitest'
import { createHash } from 'crypto'

vi.mock('../../src/db/pool', () => ({
  db: {
    query: vi.fn(),
    connect: vi.fn(),
  },
}))

vi.mock('twilio', () => ({
  default: vi.fn().mockReturnValue({
    messages: {
      create: vi.fn().mockResolvedValue({ sid: 'SM123' }),
    },
  }),
}))

import twilio from 'twilio'
import { db } from '../../src/db/pool'
import { demoScope } from '../../src/demo/context'
import { verifyToken } from '../../src/lib/jwt'
import { sendOtp, verifyOtp } from '../../src/services/otp'

function makeMockClient(responses: Array<{ rows: unknown[]; rowCount: number }>) {
  let callIndex = 0
  return {
    query: vi.fn().mockImplementation(() => {
      const response = responses[callIndex] ?? { rows: [], rowCount: 0 }
      callIndex++
      return Promise.resolve(response)
    }),
    release: vi.fn(),
  }
}

describe('sendOtp', () => {
  beforeEach(() => vi.clearAllMocks())

  const phone = '+393331234567'
  const shop = '00000000-0000-0000-0000-000000000001'
  const scope = { schema: 'demo_' + 'a'.repeat(40) + '_2000000000000', expiresAt: 2000000000000 }

  it('locks the same phone and shop for parallel sends through the demo inbox insert', async () => {
    const clients = [makeMockClient([]), makeMockClient([])]
    for (const client of clients) {
      client.query.mockResolvedValue({ rowCount: 1 })
      vi.mocked(db.connect).mockResolvedValueOnce(client as any)
    }
    await demoScope.run(scope, () => Promise.all([sendOtp(phone, shop), sendOtp(phone, shop)]))
    for (const client of clients) {
      const calls = client.query.mock.calls
      expect(calls).toEqual([
        ['BEGIN'],
        [expect.stringContaining('pg_advisory_xact_lock'), [phone, shop]],
        [expect.stringContaining('UPDATE otp_codes SET used_at'), [phone, shop]],
        [expect.stringContaining('INSERT INTO otp_codes'), [phone, expect.any(String), shop]],
        [expect.stringContaining('INSERT INTO demo_inbox'), [expect.objectContaining({ kind: 'otp' })]],
        ['COMMIT'],
      ])
      expect(calls[3][1][1]).toBe(createHash('sha256').update(calls[4][1][0].code).digest('hex'))
      expect(client.release).toHaveBeenCalledOnce()
    }
    expect(db.query).not.toHaveBeenCalled()
    expect(twilio).not.toHaveBeenCalled()
  })

  it('rolls back the code change when the demo inbox write fails', async () => {
    const client = makeMockClient([])
    client.query.mockImplementation(async (sql: string) => {
      if (sql.includes('INSERT INTO demo_inbox')) throw new Error('inbox unavailable')
      return { rowCount: 1 }
    })
    vi.mocked(db.connect).mockResolvedValueOnce(client as any)
    await expect(demoScope.run(scope, () => sendOtp(phone, shop))).rejects.toThrow('inbox unavailable')
    expect(client.query).toHaveBeenLastCalledWith('ROLLBACK')
    expect(client.release).toHaveBeenCalledOnce()
  })

  it('rejects a foreign shop without delivering a code', async () => {
    const client = makeMockClient([])
    vi.mocked(db.connect).mockResolvedValueOnce(client as any)
    await expect(sendOtp(phone, shop)).rejects.toThrow('SHOP_NOT_FOUND')
    expect(client.query).toHaveBeenLastCalledWith('ROLLBACK')
    expect(client.release).toHaveBeenCalledOnce()
    expect(twilio).not.toHaveBeenCalled()
  })
})

describe('verifyOtp', () => {
  beforeEach(() => vi.clearAllMocks())

  it('returns customer JWT with correct payload', async () => {
    const futureDate = new Date(Date.now() + 60000)
    const otpRow = { id: 'otp-1', expires_at: futureDate }
    const customerRow = { id: 'customer-1', shop_id: 'shop-1' }

    vi.mocked(db.query).mockResolvedValueOnce({ rows: [otpRow], rowCount: 1 } as any)

    const mockClient = makeMockClient([
      { rows: [], rowCount: 0 },             // BEGIN
      { rows: [], rowCount: 1 },             // UPDATE used_at
      { rows: [customerRow], rowCount: 1 },  // INSERT customer
      { rows: [], rowCount: 0 },             // COMMIT
    ])
    vi.mocked(db.connect).mockResolvedValue(mockClient as any)

    const result = await verifyOtp('+393331234567', '123456', 'shop-1')

    expect(result.token).toBeDefined()
    const payload = verifyToken(result.token)
    expect(payload).toMatchObject({ customerId: 'customer-1', shopId: 'shop-1' })
    expect(mockClient.release).toHaveBeenCalled()
  })

  it('throws OTP_INVALID if code not found', async () => {
    vi.mocked(db.query).mockResolvedValueOnce({ rows: [], rowCount: 0 } as any)
    await expect(verifyOtp('+393331234567', '000000', 'shop-1')).rejects.toThrow('OTP_INVALID')
  })

  it('rolls back when a concurrent request has already used the code', async () => {
    const otp = { id: 'otp-1', expires_at: new Date(Date.now() + 60000) }
    vi.mocked(db.query).mockResolvedValueOnce({ rows: [otp], rowCount: 1 } as any)
    const client = makeMockClient([])
    vi.mocked(db.connect).mockResolvedValueOnce(client as any)
    await expect(verifyOtp('+393331234567', '123456', 'shop-1')).rejects.toThrow('OTP_INVALID')
    expect(client.query).toHaveBeenLastCalledWith('ROLLBACK')
    expect(client.release).toHaveBeenCalled()
  })

  it('throws OTP_EXPIRED if expires_at is in the past', async () => {
    const expired = { id: 'otp-1', expires_at: new Date(Date.now() - 1000) }
    vi.mocked(db.query).mockResolvedValueOnce({ rows: [expired], rowCount: 1 } as any)
    await expect(verifyOtp('+393331234567', '123456', 'shop-1')).rejects.toThrow('OTP_EXPIRED')
  })

  it('looks up OTP by SHA-256 hash of the submitted code', async () => {
    const futureDate = new Date(Date.now() + 60000)
    const otpRow = { id: 'otp-1', expires_at: futureDate }
    const customerRow = { id: 'customer-1', shop_id: 'shop-1' }

    vi.mocked(db.query).mockResolvedValueOnce({ rows: [otpRow], rowCount: 1 } as any)

    const mockClient = makeMockClient([
      { rows: [], rowCount: 0 },
      { rows: [], rowCount: 1 },
      { rows: [customerRow], rowCount: 1 },
      { rows: [], rowCount: 0 },
    ])
    vi.mocked(db.connect).mockResolvedValue(mockClient as any)

    await verifyOtp('+393331234567', '123456', 'shop-1')

    const expectedHash = createHash('sha256').update('123456').digest('hex')
    const dbCallArgs = vi.mocked(db.query).mock.calls[0][1] as string[]
    expect(dbCallArgs[1]).toBe(expectedHash)
    expect(dbCallArgs[2]).toBe('shop-1')
    expect(vi.mocked(db.query).mock.calls[0][0]).toContain('shop_id = $3')
  })
})
