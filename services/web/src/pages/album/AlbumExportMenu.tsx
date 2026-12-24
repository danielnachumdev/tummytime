import type { CSSProperties, RefObject } from 'react'
import type { TFunction } from 'i18next'
import { Button, ButtonLink } from '../../components/Button'
import type { AlbumExportOption, AlbumExportOptionId } from '../../lib/albumExportOptions'
import type { MenuPlacement } from './albumExportMenu'

type Props = {
  tAlbum: TFunction
  exportMenuId: string
  exportMenuRef: RefObject<HTMLDivElement | null>
  exportMenuPanelRef: RefObject<HTMLDivElement | null>
  exportMenuOpen: boolean
  exportMenuPlacement: MenuPlacement | null
  anyExportBusy: boolean
  exportOptions: AlbumExportOption[]
  total: number
  lupaOauthAvailable: boolean
  lupaLocalhostOnly: boolean
  lupaConnected: boolean
  onToggle: () => void
  onChoose: (optionId: AlbumExportOptionId) => void
}

export function AlbumExportMenu({
  tAlbum,
  exportMenuId,
  exportMenuRef,
  exportMenuPanelRef,
  exportMenuOpen,
  exportMenuPlacement,
  anyExportBusy,
  exportOptions,
  total,
  lupaOauthAvailable,
  lupaLocalhostOnly,
  lupaConnected,
  onToggle,
  onChoose,
}: Props) {
  return (
    <div className="album-export" ref={exportMenuRef}>
      <Button
        variant="secondary"
        icon="link"
        iconEnd="chevronDown"
        busy={anyExportBusy}
        disabled={anyExportBusy}
        aria-expanded={exportMenuOpen}
        aria-controls={exportMenuId}
        aria-haspopup="menu"
        onClick={onToggle}
      >
        {tAlbum('albumExport')}
      </Button>
      {exportMenuOpen && (
        <div
          id={exportMenuId}
          ref={exportMenuPanelRef}
          className="album-export-menu"
          role="menu"
          aria-label={tAlbum('albumExportMenuLabel')}
          style={
            exportMenuPlacement
              ? ({
                  top: exportMenuPlacement.top,
                  left: exportMenuPlacement.left,
                  width: exportMenuPlacement.width,
                  maxHeight: exportMenuPlacement.maxHeight,
                } satisfies CSSProperties)
              : ({ visibility: 'hidden' } satisfies CSSProperties)
          }
        >
          {exportOptions.map((option) => {
            const needsPages = option.requiresPages && total <= 0
            const lupaBlocked = option.requiresLupaOauth && !lupaOauthAvailable
            const needsConnect =
              option.requiresLupaOauth && lupaOauthAvailable && !lupaConnected
            if (needsPages) {
              return (
                <div
                  key={option.id}
                  className="album-export-option album-export-option-blocked"
                  role="none"
                >
                  <p className="album-export-option-label">{tAlbum(option.labelKey)}</p>
                  <p className="album-export-option-hint">{tAlbum('albumExportNeedsPages')}</p>
                </div>
              )
            }
            if (lupaBlocked) {
              return (
                <div
                  key={option.id}
                  className="album-export-option album-export-option-blocked"
                  role="none"
                >
                  <p className="album-export-option-label">
                    {tAlbum(option.labelKey)} · {tAlbum(lupaLocalhostOnly ? 'lupaLocalhostOnly' : 'lupaTbd')}
                  </p>
                  <p className="album-export-option-hint">
                    {tAlbum(lupaLocalhostOnly ? 'albumLupaLocalhostOnlyHint' : 'albumLupaTbdHint')}
                  </p>
                </div>
              )
            }
            if (needsConnect) {
              return (
                <div key={option.id} className="album-export-option album-export-option-blocked" role="none">
                  <p className="album-export-option-label">{tAlbum(option.labelKey)}</p>
                  <p className="album-export-option-hint">{tAlbum('albumLupaConnectHint')}</p>
                  <ButtonLink variant="ghost" size="sm" icon="link" to="/settings#lupa">
                    {tAlbum('albumLupaConnect')}
                  </ButtonLink>
                </div>
              )
            }
            return (
              <button
                key={option.id}
                type="button"
                role="menuitem"
                className="album-export-option"
                disabled={anyExportBusy}
                onClick={() => onChoose(option.id)}
              >
                <span className="album-export-option-label">{tAlbum(option.labelKey)}</span>
                <span className="album-export-option-hint">{tAlbum(option.hintKey)}</span>
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}
