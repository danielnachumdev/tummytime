import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { AvatarCropDialog } from '../../src/components/AvatarCropDialog'
import { BabyAvatarField } from '../../src/components/BabyAvatarField'
import { AppProviders } from '../helpers/render'

const photo = new File(['demo'], 'demo-avatar.png', { type: 'image/png' })

describe('avatar crop and field', () => {
  it('cancels crop from the button, backdrop, and Escape', () => {
    const onCancel = vi.fn()
    render(
      <AppProviders>
        <AvatarCropDialog file={photo} onConfirm={vi.fn()} onCancel={onCancel} />
      </AppProviders>,
    )
    expect(screen.getByRole('dialog', { name: 'Center photo' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    fireEvent.keyDown(window, { key: 'Escape' })
    fireEvent.click(screen.getByRole('dialog'))
    expect(onCancel).toHaveBeenCalled()
  })

  it('shows a crop error when the image fails to load', () => {
    render(
      <AppProviders>
        <AvatarCropDialog file={photo} onConfirm={vi.fn()} onCancel={vi.fn()} />
      </AppProviders>,
    )
    const img = document.querySelector('.avatar-crop-image') as HTMLImageElement
    fireEvent.error(img)
    expect(screen.getByText('Could not crop this image. Try another file.')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Use photo' })).toHaveProperty('disabled', true)
  })

  it('opens crop after picking a file and can remove a saved photo', async () => {
    const onRemove = vi.fn(async () => {})
    render(
      <AppProviders>
        <BabyAvatarField
          name="Demo Baby"
          sex="female"
          avatarUrl="/media/demo-avatar.jpg"
          onUpload={vi.fn(async () => {})}
          onRemove={onRemove}
        />
      </AppProviders>,
    )
    expect(screen.getByRole('button', { name: 'Change photo' })).toBeTruthy()
    fireEvent.change(screen.getByLabelText('Profile photo'), { target: { files: [photo] } })
    expect(await screen.findByRole('dialog', { name: 'Center photo' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    fireEvent.click(screen.getByRole('button', { name: 'Remove photo' }))
    expect(onRemove).toHaveBeenCalled()
  })
})
