import type { ReactNode } from 'react'
import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import { CarouselCard } from '../../src/components/CarouselCard'
import { CelebrationCard } from '../../src/components/CelebrationCard'
import { DailyTipCard } from '../../src/components/DailyTipCard'
import { NoticeCard } from '../../src/components/NoticeCard'
import { TipCard } from '../../src/components/TipCard'
import { demoTip } from '../helpers/fixtures'

function renderCard(node: ReactNode) {
  return render(<MemoryRouter>{node}</MemoryRouter>)
}

describe('CarouselCard', () => {
  it('renders kicker, title, body, icon, and custom colors', () => {
    renderCard(
      <CarouselCard
        kicker="Custom kicker"
        title="Custom title"
        body="Custom body"
        icon="bulb"
        tone="tip"
        colors={{
          accent: '#123456',
          background: '#abcdef',
          foreground: '#111111',
          title: '#222222',
          muted: '#333333',
          iconBackground: '#444444',
          iconForeground: '#555555',
        }}
        actions={<button type="button">Card action</button>}
      >
        <p>Extra child</p>
      </CarouselCard>,
    )
    const card = screen.getByRole('article')
    expect(card.className).toContain('carousel-card-tip')
    expect(card.style.getPropertyValue('--carousel-card-accent')).toBe('#123456')
    expect(card.style.getPropertyValue('--carousel-card-bg')).toBe('#abcdef')
    expect(screen.getByText('Custom kicker')).toBeTruthy()
    expect(screen.getByRole('heading', { name: 'Custom title' })).toBeTruthy()
    expect(screen.getByText('Custom body')).toBeTruthy()
    expect(screen.getByText('Extra child')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Card action' })).toBeTruthy()
  })

  it('omits optional chrome when contents are empty', () => {
    renderCard(<CarouselCard />)
    const card = screen.getByRole('article')
    expect(card.querySelector('.carousel-card-icon')).toBeNull()
    expect(card.querySelector('.carousel-card-kicker')).toBeNull()
    expect(card.querySelector('.carousel-card-title')).toBeNull()
    expect(card.querySelector('.carousel-card-body')).toBeNull()
    expect(card.querySelector('.carousel-card-actions')).toBeNull()
  })
})

describe('carousel card wrappers', () => {
  it('renders the daily tip wrapper with tip copy', () => {
    renderCard(<DailyTipCard tip={demoTip} label="Today’s tip" />)
    expect(screen.getByText('Today’s tip')).toBeTruthy()
    expect(screen.getByRole('heading', { name: 'Demo tummy tip' })).toBeTruthy()
    expect(screen.getByText('A short invented tip for tests.')).toBeTruthy()
    expect(document.querySelector('.carousel-card-tip')).toBeTruthy()
  })

  it('keeps TipCard as a daily-tip wrapper for other pages', () => {
    renderCard(<TipCard tip={demoTip} label="Today" />)
    expect(screen.getByText('Demo tummy tip')).toBeTruthy()
    expect(document.querySelector('.carousel-card-tip')).toBeTruthy()
  })

  it('renders a notice with open and dismiss actions', () => {
    const onDismiss = vi.fn()
    renderCard(
      <NoticeCard
        kicker="Reminder"
        title="Demo feed gap"
        body="A fictional nudge for tests."
        actionHref="/babies/7/log"
        actionLabel="Open"
        dismissLabel="Dismiss"
        onDismiss={onDismiss}
      />,
    )
    expect(screen.getByText('Reminder')).toBeTruthy()
    expect(screen.getByRole('heading', { name: 'Demo feed gap' })).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Open' }).getAttribute('href')).toBe('/babies/7/log')
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss' }))
    expect(onDismiss).toHaveBeenCalledTimes(1)
    expect(document.querySelector('.carousel-card-notice')).toBeTruthy()
  })

  it('accepts custom notice actions and tone colors', () => {
    renderCard(
      <NoticeCard
        title="Custom notice"
        tone="warning"
        colors={{ accent: '#aa5500' }}
        actions={<button type="button">Later</button>}
      >
        Extra notice
      </NoticeCard>,
    )
    const card = screen.getByRole('article')
    expect(card.className).toContain('carousel-card-notice-warning')
    expect(card.style.getPropertyValue('--carousel-card-accent')).toBe('#aa5500')
    expect(screen.getByText('Extra notice')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Later' })).toBeTruthy()
  })

  it('renders a celebration with recap and dismiss actions', () => {
    const onDismiss = vi.fn()
    renderCard(
      <CelebrationCard
        kicker="Celebration"
        title="One week with Demo Baby"
        body="Congratulations — open the recap of what you logged."
        href="/babies/7/celebrate/week1"
        openLabel="Open the recap"
        dismissLabel="Dismiss"
        onDismiss={onDismiss}
      />,
    )
    expect(screen.getByText('Celebration')).toBeTruthy()
    expect(screen.getByRole('heading', { name: 'One week with Demo Baby' })).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Open the recap' }).getAttribute('href')).toBe(
      '/babies/7/celebrate/week1',
    )
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss' }))
    expect(onDismiss).toHaveBeenCalledTimes(1)
    expect(document.querySelector('.carousel-card-celebration')).toBeTruthy()
  })
})
