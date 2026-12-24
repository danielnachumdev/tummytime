export type PanelId =
  | 'timezone'
  | 'push'
  | 'care-nudges'
  | 'reminders'
  | 'lupa'
  | 'family-invites'
  | 'account'
  | 'family-archive'
  | 'family-migration'
  | 'quick-actions'
  | 'feed-logging'
  | 'family-babies'

export const PANEL_IDS: PanelId[] = [
  'timezone',
  'push',
  'care-nudges',
  'reminders',
  'lupa',
  'family-invites',
  'account',
  'family-archive',
  'family-migration',
  'quick-actions',
  'feed-logging',
  'family-babies',
]

const ADVANCED_PANELS: ReadonlySet<PanelId> = new Set([
  'care-nudges',
  'lupa',
  'family-archive',
  'family-migration',
])

export function panelFromHash(hash: string): PanelId | null {
  const id = decodeURIComponent(hash.replace(/^#/, ''))
  // Legacy #access deep link opened the family/admin section; now account.
  if (id === 'access') return 'account'
  // The baby menu's Add baby entry opens the family babies panel with the form.
  if (id === 'add-baby') return 'family-babies'
  return PANEL_IDS.includes(id as PanelId) ? (id as PanelId) : null
}

export function isAdvancedPanel(panel: PanelId | null): boolean {
  return panel != null && ADVANCED_PANELS.has(panel)
}
