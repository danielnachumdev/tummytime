import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it } from 'vitest'
import type { Baby } from '../../src/api'
import i18n from '../../src/i18n'
import { BabyDetailHeader } from '../../src/pages/baby-detail/BabyDetailHeader'
import { demoBaby } from '../helpers/fixtures'

const noop = async () => {}

function renderHeader(baby: Baby, lang: string) {
  render(
    <MemoryRouter>
      <BabyDetailHeader
        id={baby.id}
        baby={baby}
        lang={lang}
        editingAvatar={false}
        editingNames={false}
        avatarBusy={false}
        avatarProgress={null}
        onToggleAvatar={noop}
        onCloseAvatar={noop}
        onToggleNames={noop}
        onCloseNames={noop}
        onSaveNames={noop}
        onUpload={noop}
        onRemove={noop}
      />
    </MemoryRouter>,
  )
}

afterEach(async () => {
  await i18n.changeLanguage('en')
})

describe('BabyDetailHeader born-on line', () => {
  it.each([
    ['female', /^נולדה ב-/],
    ['male', /^נולד ב-/],
    ['other', /^נולד\/ה ב-/],
    [null, /^נולד\/ה ב-/],
  ])('uses the Hebrew form for sex %s', async (sex, expected) => {
    await i18n.changeLanguage('he')
    renderHeader({ ...demoBaby, sex }, 'he')
    expect(screen.getByText(expected)).toBeTruthy()
  })

  it('keeps the English line for any sex', () => {
    renderHeader({ ...demoBaby, sex: 'male' }, 'en')
    expect(screen.getByText(/^Born /)).toBeTruthy()
  })
})
