import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useBabies } from '../../babies'
import { AddBabyForm } from '../../components/AddBabyForm'
import { BabyAvatar } from '../../components/BabyAvatar'
import { BabyNameLabel } from '../../components/BabyNameLabel'
import { Disclosure } from '../../components/Disclosure'
import { LoadingState } from '../../components/Feedback'
import { List, ListRow } from '../../components/List'
import { displayBabyName } from '../../lib/babyName'
import { formatAge } from '../../lib/format'

type Props = {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Opens the add-baby form straight away (from the baby menu). */
  addOpen?: boolean
}

export function SettingsFamilyBabiesPanel({ open, onOpenChange, addOpen = false }: Props) {
  const { t, i18n } = useTranslation()
  const { babies, loading, selected, select, refresh } = useBabies()
  const [formOpen, setFormOpen] = useState<boolean | null>(null)
  const formRef = useRef<HTMLDivElement>(null)
  const showForm = formOpen ?? (addOpen || (!loading && babies.length === 0))

  useEffect(() => {
    setFormOpen(null)
  }, [addOpen])

  useEffect(() => {
    if (!open || !addOpen || loading) return
    formRef.current?.scrollIntoView?.({ block: 'center' })
    formRef.current?.querySelector<HTMLElement>('input')?.focus()
  }, [open, addOpen, loading])

  return (
    <Disclosure
      id="family-babies"
      icon="baby"
      label={t('babies')}
      meta={String(babies.length)}
      open={open}
      onOpenChange={onOpenChange}
    >
      {loading ? (
        <LoadingState />
      ) : (
        babies.length > 0 && (
          <List label={t('babies')}>
            {babies.map((baby) => (
              <ListRow
                key={baby.id}
                leading={
                  <BabyAvatar
                    name={displayBabyName(baby, i18n.language)}
                    sex={baby.sex}
                    avatarUrl={baby.avatar_url}
                    size="sm"
                  />
                }
                tone={selected?.id === baby.id ? 'brand' : undefined}
                title={<BabyNameLabel name={displayBabyName(baby, i18n.language)} />}
                meta={formatAge(baby.age_days, t)}
                to={`/babies/${baby.id}`}
              />
            ))}
          </List>
        )
      )}
      <div ref={formRef}>
        <Disclosure label={t('addBaby')} open={showForm} onOpenChange={setFormOpen}>
          <AddBabyForm
            onCreated={async (baby) => {
              await refresh()
              select(baby.id)
              setFormOpen(false)
            }}
          />
        </Disclosure>
      </div>
    </Disclosure>
  )
}
