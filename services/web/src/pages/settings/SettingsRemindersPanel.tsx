import type { FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import type { ReminderRule } from '../../api'
import { Button } from '../../components/Button'
import { Disclosure } from '../../components/Disclosure'
import { TextAreaField, TextField } from '../../components/Field'
import { EmptyState } from '../../components/Feedback'
import { List, ListRow } from '../../components/List'
import { Switch } from '../../components/Switch'
import { REMINDER_META } from './reminderMeta'

type Props = {
  open: boolean
  onOpenChange: (open: boolean) => void
  rules: ReminderRule[]
  enabledReminders: number
  busy: string | null
  customTitle: string
  customBody: string
  fireAt: string
  onCustomTitle: (value: string) => void
  onCustomBody: (value: string) => void
  onFireAt: (value: string) => void
  onUpdateRule: (rule: ReminderRule, body: Partial<ReminderRule>) => void
  onDeleteRule: (rule: ReminderRule) => void
  onAddCustom: (e: FormEvent) => void
}

export function SettingsRemindersPanel({
  open,
  onOpenChange,
  rules,
  enabledReminders,
  busy,
  customTitle,
  customBody,
  fireAt,
  onCustomTitle,
  onCustomBody,
  onFireAt,
  onUpdateRule,
  onDeleteRule,
  onAddCustom,
}: Props) {
  const { t } = useTranslation()

  return (
    <Disclosure
      id="reminders"
      icon="clock"
      label={t('reminders')}
      meta={
        rules.length === 0
          ? t('remindersEmpty')
          : t('remindersStatus', { enabled: enabledReminders, total: rules.length })
      }
      open={open}
      onOpenChange={onOpenChange}
    >
      {rules.length === 0 ? (
        <EmptyState icon="bell" title={t('remindersEmpty')} />
      ) : (
        <List>
          {rules.map((rule) => {
            const meta = REMINDER_META[rule.kind] ?? REMINDER_META.custom
            const isGap = rule.kind === 'feed_gap' || rule.kind === 'diaper_gap'
            return (
              <ListRow
                key={rule.id}
                icon={meta.icon}
                tone={rule.enabled ? 'brand' : undefined}
                title={
                  rule.kind === 'custom' && rule.custom_title
                    ? rule.custom_title
                    : t(meta.titleKey)
                }
                meta={
                  rule.kind === 'custom' && rule.custom_body
                    ? rule.custom_body
                    : t(meta.bodyKey)
                }
                trailing={
                  <>
                    {rule.kind === 'custom' && (
                      <Button
                        variant="ghost"
                        size="sm"
                        iconOnly
                        icon="trash"
                        aria-label={t('delete')}
                        title={t('delete')}
                        onClick={() => onDeleteRule(rule)}
                      />
                    )}
                    <Switch
                      checked={rule.enabled}
                      label={t('enabled')}
                      disabled={busy === `rule-${rule.id}`}
                      onChange={(enabled) => onUpdateRule(rule, { enabled })}
                    />
                  </>
                }
              >
                {(isGap || rule.kind === 'measurement_cadence') && (
                  <label className="inline-number">
                    <span>{isGap ? t('thresholdHours') : t('cadenceDays')}</span>
                    <input
                      className="input"
                      type="number"
                      inputMode="decimal"
                      min={isGap ? 0.5 : 1}
                      step={isGap ? 0.5 : 1}
                      defaultValue={(isGap ? rule.threshold_hours : rule.cadence_days) ?? undefined}
                      onBlur={(e) => {
                        const value = Number(e.target.value)
                        if (!value) return
                        onUpdateRule(
                          rule,
                          isGap ? { threshold_hours: value } : { cadence_days: value },
                        )
                      }}
                    />
                  </label>
                )}
                {rule.quiet_hours_start != null && rule.quiet_hours_end != null && (
                  <span className="list-meta">
                    {t('quietHours')}: {rule.quiet_hours_start}:00–{rule.quiet_hours_end}:00
                  </span>
                )}
              </ListRow>
            )
          })}
        </List>
      )}
      <Disclosure label={t('customReminder')} icon="plus">
        <form className="form" onSubmit={onAddCustom}>
          <TextField
            label={t('title')}
            value={customTitle}
            onChange={(e) => onCustomTitle(e.target.value)}
            required
          />
          <TextAreaField
            label={t('notes')}
            value={customBody}
            rows={2}
            onChange={(e) => onCustomBody(e.target.value)}
          />
          <TextField
            label={t('when')}
            type="datetime-local"
            value={fireAt}
            onChange={(e) => onFireAt(e.target.value)}
            required
          />
          <Button variant="primary" type="submit" icon="plus" busy={busy === 'custom'}>
            {t('save')}
          </Button>
        </form>
      </Disclosure>
    </Disclosure>
  )
}
