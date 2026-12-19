import type { TFunction } from 'i18next'
import { Button } from '../../components/Button'
import {
  templatesForSlotCount,
  type AlbumLayoutId,
  type AlbumMilestonePage,
} from '../../lib/albumLayout'

type Props = {
  tAlbum: TFunction
  layoutPage: AlbumMilestonePage
  layoutBusy: boolean
  onSetLayout: (page: AlbumMilestonePage, next: AlbumLayoutId | null) => void
  onCycle: (page: AlbumMilestonePage, direction: -1 | 1) => void
}

export function AlbumLayoutBar({ tAlbum, layoutPage, layoutBusy, onSetLayout, onCycle }: Props) {
  const canCycle =
    templatesForSlotCount(layoutPage.slots.filter((s) => s.kind !== 'empty').length).length >= 2

  return (
    <div className="album-layout-bar" role="group" aria-label={tAlbum('albumLayoutLabel')}>
      <span className="album-layout-bar-label">{tAlbum('albumLayoutLabel')}</span>
      <div className="album-layout-bar-controls">
        <Button
          variant={layoutPage.layoutOverridden ? 'secondary' : 'primary'}
          size="sm"
          disabled={layoutBusy}
          onClick={() => onSetLayout(layoutPage, null)}
        >
          {tAlbum('albumLayoutAuto')}
        </Button>
        <Button
          variant="secondary"
          size="sm"
          icon="chevronLeft"
          iconOnly
          disabled={layoutBusy || !canCycle}
          aria-label={tAlbum('albumLayoutPrev')}
          onClick={() => onCycle(layoutPage, -1)}
        />
        <span className="album-layout-bar-name" aria-live="polite">
          {tAlbum(`albumLayout_${layoutPage.layout}`)}
          {!layoutPage.layoutOverridden ? ` · ${tAlbum('albumLayoutAuto')}` : ''}
        </span>
        <Button
          variant="secondary"
          size="sm"
          icon="chevronRight"
          iconOnly
          disabled={layoutBusy || !canCycle}
          aria-label={tAlbum('albumLayoutNext')}
          onClick={() => onCycle(layoutPage, 1)}
        />
      </div>
    </div>
  )
}
