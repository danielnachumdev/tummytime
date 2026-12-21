import type { User } from '../api'

export function needsEmailConfirm(user: User | null | undefined): boolean {
  return user?.registration_status === 'pending'
}

export function afterAuthPath(user: User): string {
  return needsEmailConfirm(user) ? '/confirm-email' : '/'
}
