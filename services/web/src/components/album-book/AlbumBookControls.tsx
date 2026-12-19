import { Button } from '../Button'

type Props = {
  indicator: string
  prevLabel: string
  nextLabel: string
  prevDisabled: boolean
  nextDisabled: boolean
  onPrev: () => void
  onNext: () => void
}

export function AlbumBookControls({
  indicator,
  prevLabel,
  nextLabel,
  prevDisabled,
  nextDisabled,
  onPrev,
  onNext,
}: Props) {
  return (
    <div className="album-controls">
      <Button
        variant="secondary"
        icon="chevronLeft"
        iconOnly
        aria-label={prevLabel}
        title={prevLabel}
        disabled={prevDisabled}
        onClick={onPrev}
      />
      <p className="album-indicator" aria-live="polite" aria-atomic="true">
        {indicator}
      </p>
      <Button
        variant="secondary"
        icon="chevronRight"
        iconOnly
        aria-label={nextLabel}
        title={nextLabel}
        disabled={nextDisabled}
        onClick={onNext}
      />
    </div>
  )
}
