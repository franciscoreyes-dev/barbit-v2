import { db } from '../db/pool'
import { sendReminder } from '../services/notifications'

async function sendReminders() {
  const { rows } = await db.query(
    `SELECT a.id, a.start_time, s.timezone, b.name AS barber_name,
            a.service_name, c.phone AS customer_phone
     FROM appointments a
     JOIN barbers b ON b.id = a.barber_id
     JOIN shops s ON s.id = a.shop_id
     JOIN customers c ON c.id = a.customer_id
     WHERE a.status = 'confirmed'
       AND a.reminder_sent = false
       AND a.start_time BETWEEN now() + interval '55 minutes' AND now() + interval '65 minutes'`
  )

  for (const row of rows) {
    try {
      await sendReminder(row.customer_phone, new Date(row.start_time), row.timezone, row.barber_name, row.service_name)
      await db.query('UPDATE appointments SET reminder_sent = true WHERE id = $1', [row.id])
    } catch {
      console.error('[reminder] delivery failed')
    }
  }
}

export function startReminderJob() {
  if (process.env.DEMO_MODE === 'true' || process.env.NODE_ENV === 'test'
    || process.env.VITEST || process.env.NODE_TEST_CONTEXT) return
  setInterval(() => {
    sendReminders().catch(() => console.error('[reminders] job failed'))
  }, 5 * 60 * 1000)
}
