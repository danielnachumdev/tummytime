import { useTranslation } from 'react-i18next'
import type { JournalKindFilter } from '../lib/journalKindFilter'
import { SegmentedControl } from './SegmentedControl'

type Props = {
  value: JournalKindFilter
  onChange: (value: JournalKindFilter) => void
}

export function JournalKindFilterControl({ value, onChange }: Props) {
  const { t } = useTranslation()
  return (
    <div className="journal-kind-filter">
      <SegmentedControl<JournalKindFilter>
        label={t('journalKindFilter')}
        value={value}
        onChange={onChange}
        stretch
        options={[
          { value: 'all', label: t('journalFilterAll') },
          { value: 'sleep', label: t('journalFilterSleep') },
          { value: 'diaper', label: t('journalFilterDiaper') },
          { value: 'feed', label: t('journalFilterFeed') },
        ]}
      />
    </div>
  )
}
