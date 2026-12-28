import type { ApiScheduleDay } from '@/types'

export function weeklyHours(schedule: ApiScheduleDay[]): ApiScheduleDay[] {
  return [1, 2, 3, 4, 5, 6, 0].map(day_of_week => {
    const saved = schedule.find(day => day.day_of_week === day_of_week)
    return {
      day_of_week,
      is_working: saved?.is_working ?? (!schedule.length && day_of_week >= 1 && day_of_week <= 5),
      start_time: saved?.start_time?.slice(0, 5) || '09:00',
      end_time: saved?.end_time?.slice(0, 5) || '18:00',
    }
  })
}

export function validHours(start: string, end: string) {
  return !!start && !!end && start < end
}
