import { useTranslation } from 'react-i18next'
import {
  careKindUsesAmount,
  careKindUsesDetail,
  careKindUsesLabel,
  careKindUsesMilk,
  careKindUsesSide,
  type CareDetailDraft,
} from '../lib/careEventDetails'
import type { CareKind } from '../lib/careKinds'
import { SelectField, TextField } from './Field'

type Props = {
  kind: CareKind
  draft: CareDetailDraft
  onChange: (draft: CareDetailDraft) => void
}

export function CareEventFields({ kind, draft, onChange }: Props) {
  const { t } = useTranslation()
  const set = (patch: Partial<CareDetailDraft>) => onChange({ ...draft, ...patch })
  return (
    <>
      {careKindUsesLabel(kind) && (
        <TextField
          label={kind === 'solids' ? t('foodName') : kind === 'vaccine' ? t('vaccineName') : t('medicationName')}
          value={draft.label}
          onChange={(e) => set({ label: e.target.value })}
          required
        />
      )}
      {careKindUsesAmount(kind) && (
        <>
          <TextField
            label={kind === 'temperature' ? t('temperatureValue') : t('amount')}
            type="number"
            inputMode="decimal"
            min="0"
            step="any"
            value={draft.amount}
            onChange={(e) => set({ amount: e.target.value })}
            required={kind === 'temperature' || kind === 'feed_bottle'}
          />
          <TextField
            label={t('amountUnit')}
            value={draft.amountUnit}
            onChange={(e) => set({ amountUnit: e.target.value })}
            hint={kind === 'feed_bottle' ? t('amountUnitBottleHint') : undefined}
          />
        </>
      )}
      {careKindUsesMilk(kind) && (
        <SelectField
          label={t('milkKind')}
          value={draft.milkKind}
          onChange={(e) => set({ milkKind: e.target.value as CareDetailDraft['milkKind'] })}
        >
          <option value="">{t('milkUnspecified')}</option>
          <option value="formula">{t('milkFormula')}</option>
          <option value="expressed">{t('milkExpressed')}</option>
        </SelectField>
      )}
      {careKindUsesSide(kind) && (
        <SelectField
          label={t('startSide')}
          value={draft.startSide}
          onChange={(e) => set({ startSide: e.target.value as CareDetailDraft['startSide'] })}
        >
          <option value="">{t('startSideUnspecified')}</option>
          <option value="left">{t('sideLeft')}</option>
          <option value="right">{t('sideRight')}</option>
        </SelectField>
      )}
      {careKindUsesDetail(kind) && (
        <TextField
          label={t('careDetail')}
          value={draft.detail}
          onChange={(e) => set({ detail: e.target.value })}
        />
      )}
    </>
  )
}
