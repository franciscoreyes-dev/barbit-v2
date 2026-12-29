import { db } from '../db/pool'
import { currentDemo } from '../demo/context'
import { AppError } from '../lib/errors'

type InboxItem =
  | { kind: 'otp'; body: string; code: string }
  | { kind: 'invite'; body: string; token: string }
  | { kind: 'confirmation' | 'reminder'; body: string }

type InboxWriter = { query(sql: string, values: unknown[]): Promise<unknown> }

async function deliver(to: string, item: InboxItem, client: InboxWriter = db) {
  if (currentDemo()) {
    await client.query('INSERT INTO demo_inbox (item) VALUES ($1)', [item])
    return
  }
  if (process.env.NODE_ENV === 'test' || process.env.VITEST || process.env.NODE_TEST_CONTEXT
    || process.env.NOTIFICATION_TRANSPORT !== 'live') return

  try {
    if (item.kind === 'invite') {
      const { Resend } = await import('resend')
      const client = new Resend(process.env.RESEND_API_KEY)
      const { error } = await client.emails.send({
        from: 'Barbit <noreply@barbit.app>',
        to,
        subject: 'Invito a Barbit',
        text: item.body,
      })
      if (error) throw error
    } else {
      const { default: twilio } = await import('twilio')
      const client = twilio(process.env.TWILIO_ACCOUNT_SID, process.env.TWILIO_AUTH_TOKEN)
      await client.messages.create({ to, from: process.env.TWILIO_PHONE_NUMBER, body: item.body })
    }
  } catch {
    throw new AppError('DELIVERY_FAILED', 502)
  }
}

export function sendOtpMessage(phone: string, code: string, client?: InboxWriter) {
  return deliver(phone, { kind: 'otp', code, body: `Il tuo codice Barbit: ${code}` }, client)
}

export function sendInvitation(email: string, shop: string, token: string) {
  const url = `${process.env.FRONTEND_URL ?? 'http://localhost:5173'}/invite/${token}`
  return deliver(email, { kind: 'invite', token, body: `Unisciti a ${shop} su Barbit: ${url}` })
}

function localTime(start: Date, timeZone: string) {
  return start.toLocaleString('it-IT', { timeZone, dateStyle: 'short', timeStyle: 'short' })
}

export async function sendConfirmation(phone: string, start: Date, timezone: string) {
  await deliver(phone, { kind: 'confirmation', body: `Prenotazione confermata per ${localTime(start, timezone)}` })
}

export async function sendReminder(phone: string, start: Date, timezone: string, barber: string, service: string) {
  const body = `Promemoria Barbit: appuntamento il ${localTime(start, timezone)} con ${barber} (${service}).`
  await deliver(phone, { kind: 'reminder', body })
}
