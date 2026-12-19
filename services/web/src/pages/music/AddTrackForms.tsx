import type { FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '../../components/Button'
import { TextField } from '../../components/Field'
import { Section } from '../../components/Section'
import { SegmentedControl } from '../../components/SegmentedControl'

export type AddMode = 'link' | 'upload'

type Props = {
  mode: AddMode
  title: string
  url: string
  uploadTitle: string
  busy: boolean
  onMode: (mode: AddMode) => void
  onTitle: (value: string) => void
  onUrl: (value: string) => void
  onUploadTitle: (value: string) => void
  onAddExternal: (e: FormEvent) => void
  onUpload: (e: FormEvent<HTMLFormElement>) => void
}

export function AddTrackForms({
  mode,
  title,
  url,
  uploadTitle,
  busy,
  onMode,
  onTitle,
  onUrl,
  onUploadTitle,
  onAddExternal,
  onUpload,
}: Props) {
  const { t } = useTranslation()

  return (
    <Section
      title={t('addTrack')}
      icon="plus"
      variant="raised"
      action={
        <SegmentedControl<AddMode>
          label={t('addTrack')}
          value={mode}
          onChange={onMode}
          options={[
            { value: 'link', label: t('linkTab'), icon: 'link' },
            { value: 'upload', label: t('uploadTab'), icon: 'upload' },
          ]}
        />
      }
    >
      {mode === 'link' ? (
        <form className="form" onSubmit={onAddExternal}>
          <TextField label={t('title')} value={title} onChange={(e) => onTitle(e.target.value)} required />
          <TextField
            label={t('url')}
            type="url"
            inputMode="url"
            placeholder="https://open.spotify.com/… or https://youtu.be/…"
            value={url}
            onChange={(e) => onUrl(e.target.value)}
            hint={t('externalTrackHint')}
            required
          />
          <Button variant="primary" type="submit" icon="plus" busy={busy}>
            {t('save')}
          </Button>
        </form>
      ) : (
        <form className="form" onSubmit={onUpload}>
          <TextField
            label={t('title')}
            value={uploadTitle}
            onChange={(e) => onUploadTitle(e.target.value)}
            hint={t('uploadTitleHint')}
          />
          <TextField label={t('audioFile')} name="file" type="file" accept="audio/*" required />
          <Button variant="primary" type="submit" icon="upload" busy={busy}>
            {t('uploadTrack')}
          </Button>
        </form>
      )}
    </Section>
  )
}
