import { request } from './http'

export type RoutineMedia = {
  type: 'image' | 'link' | 'video'
  url: string
  label: string
}

export type RoutineItem = {
  key: string
  category: string
  title: string
  body: string
  checked: boolean
  media: RoutineMedia[]
}

export type RoutineToday = {
  baby_id: number
  baby_name: string
  age_days: number
  age_band: string
  local_date: string
  checked_count: number
  total_count: number
  items: RoutineItem[]
}

export const routineApi = {
  routineToday: (babyId: number, locale: string) =>
    request<RoutineToday>(`/api/v1/babies/${babyId}/routine/today?locale=${encodeURIComponent(locale)}`),
  routineCheck: (babyId: number, itemKey: string, checked: boolean, locale: string) =>
    request<RoutineItem>(
      `/api/v1/babies/${babyId}/routine/today/${encodeURIComponent(itemKey)}/check?locale=${encodeURIComponent(locale)}`,
      { method: 'POST', body: JSON.stringify({ checked }) },
    ),
}
