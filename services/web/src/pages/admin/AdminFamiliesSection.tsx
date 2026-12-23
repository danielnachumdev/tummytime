import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { api, type AdminFamily } from '../../api'
import { Badge } from '../../components/Badge'
import { Button } from '../../components/Button'
import { AllRequiredFields, TextField } from '../../components/Field'
import { Notice } from '../../components/Feedback'
import { List, ListRow } from '../../components/List'
import { Section } from '../../components/Section'
import { formatDate, parseApiDate } from '../../lib/format'
import type { AdminSectionProps } from '../../hooks/useAdminConsole'
import './AdminFamiliesSection.css'

type Props = AdminSectionProps & { currentFamilyId: number | null }
type Mode = { id: number | 'new'; kind: 'create' | 'rename' | 'delete' } | null

export function AdminFamiliesSection({ data, busy, run, currentFamilyId }: Props) {
  const { t, i18n } = useTranslation()
  const [mode, setMode] = useState<Mode>(null)

  async function create(name: string) {
    const ok = await run(
      'family-new',
      async () => {
        await api.admin.createFamily(name)
      },
      t('adminFamilyCreated', { name }),
    )
    if (ok) setMode(null)
  }

  async function rename(family: AdminFamily, name: string) {
    const ok = await run(
      `family-${family.id}`,
      async () => {
        await api.admin.renameFamily(family.id, name)
      },
      t('adminFamilyRenamed', { name }),
    )
    if (ok) setMode(null)
  }

  async function remove(family: AdminFamily, confirmName: string) {
    const ok = await run(
      `family-${family.id}`,
      async () => {
        await api.admin.deleteFamily(family.id, confirmName)
      },
      t('adminFamilyDeleted', { name: family.name }),
    )
    if (ok) setMode(null)
  }

  return (
    <Section
      title={t('adminFamiliesTitle')}
      icon="home"
      id="admin-families"
      description={t('adminFamiliesHint')}
      action={
        mode?.kind !== 'create' && (
          <Button
            variant="secondary"
            size="sm"
            icon="plus"
            onClick={() => setMode({ id: 'new', kind: 'create' })}
          >
            {t('adminFamilyNew')}
          </Button>
        )
      }
    >
      {mode?.kind === 'create' && (
        <FamilyNameForm
          initial=""
          submitLabel={t('adminFamilyCreate')}
          busy={busy === 'family-new'}
          onCancel={() => setMode(null)}
          onSubmit={(name) => void create(name)}
        />
      )}
      <List label={t('adminFamiliesTitle')}>
        {data.families.map((family) => {
          const own = family.id === currentFamilyId
          const active = mode?.id === family.id ? mode.kind : null
          return (
            <ListRow
              key={family.id}
              icon="home"
              tone={own ? 'brand' : undefined}
              title={family.name}
              meta={[
                t('adminFamilyMembers', { n: family.member_count }),
                t('adminFamilyBabies', { n: family.baby_count }),
                t('adminFamilyCreatedOn', {
                  when: formatDate(parseApiDate(family.created_at), i18n.language),
                }),
              ].join(' · ')}
              trailing={
                <>
                  <Button
                    variant="ghost"
                    size="sm"
                    iconOnly
                    icon="edit"
                    aria-label={t('adminFamilyRename')}
                    title={t('adminFamilyRename')}
                    onClick={() =>
                      setMode(active === 'rename' ? null : { id: family.id, kind: 'rename' })
                    }
                  />
                  {!own && (
                    <Button
                      variant="ghost"
                      size="sm"
                      iconOnly
                      icon="trash"
                      aria-label={t('adminFamilyDelete')}
                      title={t('adminFamilyDelete')}
                      onClick={() =>
                        setMode(active === 'delete' ? null : { id: family.id, kind: 'delete' })
                      }
                    />
                  )}
                </>
              }
            >
              {own && (
                <span>
                  <Badge variant="tag" tone="brand">
                    {t('adminYourFamily')}
                  </Badge>
                </span>
              )}
              {active === 'rename' && (
                <FamilyNameForm
                  initial={family.name}
                  submitLabel={t('save')}
                  busy={busy === `family-${family.id}`}
                  onCancel={() => setMode(null)}
                  onSubmit={(name) => void rename(family, name)}
                />
              )}
              {active === 'delete' && (
                <DeleteFamilyConfirm
                  family={family}
                  busy={busy === `family-${family.id}`}
                  onCancel={() => setMode(null)}
                  onConfirm={(typed) => void remove(family, typed)}
                />
              )}
            </ListRow>
          )
        })}
      </List>
    </Section>
  )
}

type NameFormProps = {
  initial: string
  submitLabel: string
  busy: boolean
  onSubmit: (name: string) => void
  onCancel: () => void
}

function FamilyNameForm({ initial, submitLabel, busy, onSubmit, onCancel }: NameFormProps) {
  const { t } = useTranslation()
  const [name, setName] = useState(initial)

  function submit(e: FormEvent) {
    e.preventDefault()
    if (name.trim()) onSubmit(name.trim())
  }

  return (
    <AllRequiredFields>
      <form className="form admin-family-panel" onSubmit={submit}>
        <TextField
          label={t('familyName')}
          value={name}
          onChange={(e) => setName(e.target.value)}
          required
          maxLength={200}
          autoFocus
        />
        <div className="form-actions">
          <Button variant="primary" type="submit" icon="check" busy={busy} disabled={!name.trim()}>
            {submitLabel}
          </Button>
          <Button variant="ghost" onClick={onCancel}>
            {t('cancel')}
          </Button>
        </div>
      </form>
    </AllRequiredFields>
  )
}

type DeleteProps = {
  family: AdminFamily
  busy: boolean
  onConfirm: (typed: string) => void
  onCancel: () => void
}

function DeleteFamilyConfirm({ family, busy, onConfirm, onCancel }: DeleteProps) {
  const { t } = useTranslation()
  const [typed, setTyped] = useState('')
  const matches = typed.trim() === family.name.trim()

  return (
    <div className="form admin-family-panel admin-family-danger">
      <Notice tone="error" title={t('adminFamilyDeleteTitle', { name: family.name })}>
        {t('adminFamilyDeleteBody')}
      </Notice>
      <TextField
        label={t('adminFamilyDeleteType', { name: family.name })}
        value={typed}
        onChange={(e) => setTyped(e.target.value)}
        autoComplete="off"
        autoFocus
      />
      <div className="form-actions">
        <Button
          variant="danger"
          icon="trash"
          disabled={!matches}
          busy={busy}
          onClick={() => onConfirm(typed)}
        >
          {t('adminFamilyDeleteConfirm')}
        </Button>
        <Button variant="ghost" onClick={onCancel}>
          {t('cancel')}
        </Button>
      </div>
    </div>
  )
}
