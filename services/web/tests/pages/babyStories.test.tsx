import { fireEvent, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import i18n from '../../src/i18n'
import { BabyFirstsPage } from '../../src/pages/BabyFirstsPage'
import { BabyGrowthStoryPage } from '../../src/pages/BabyGrowthStoryPage'
import { BabyRoutinePage } from '../../src/pages/BabyRoutinePage'
import { BabyWeekSheetPage } from '../../src/pages/BabyWeekSheetPage'
import { BabyWrappedPage } from '../../src/pages/wrapped/BabyWrappedPage'
import { StoryReel } from '../../src/components/StoryReel'
import { render } from '@testing-library/react'
import { renderPage } from '../helpers/render'
import { jsonResponse } from '../helpers/fetchMock'
import { stubFamilyApi } from '../helpers/apiRouter'
import { demoBaby, demoEvent, demoMeasurement, wrappedReport } from '../helpers/fixtures'

afterEach(async () => {
  await i18n.changeLanguage('en')
  vi.unstubAllGlobals()
})

describe('baby story pages', () => {
  it('renders the firsts reel when a milestone exists', async () => {
    stubFamilyApi()
    renderPage('/babies/7/firsts', '/babies/:babyId/firsts', <BabyFirstsPage />)
    expect(await screen.findByRole('heading', { name: 'Firsts reel' })).toBeTruthy()
    expect(screen.getByText('First smile')).toBeTruthy()
  })

  it('shows empty firsts and a load error', async () => {
    stubFamilyApi({
      override: (url) => {
        if (url.includes('/milestones')) return jsonResponse([])
        return undefined
      },
    })
    const { unmount } = renderPage('/babies/7/firsts', '/babies/:babyId/firsts', <BabyFirstsPage />)
    expect(await screen.findByText('No firsts yet')).toBeTruthy()
    unmount()
    stubFamilyApi({
      override: (url) => {
        if (url === '/api/v1/babies/7') {
          return jsonResponse({ detail: 'Firsts down' }, { status: 404, statusText: 'Not Found' })
        }
        return undefined
      },
    })
    renderPage('/babies/7/firsts', '/babies/:babyId/firsts', <BabyFirstsPage />)
    expect(await screen.findByText('Firsts down')).toBeTruthy()
  })

  it('renders growth story cards, trend charts, and an empty state', async () => {
    stubFamilyApi({
      override: (url) => {
        if (url.includes('/measurements')) {
          return jsonResponse([
            demoMeasurement,
            {
              ...demoMeasurement,
              id: 5,
              recorded_at: '2026-03-20T09:00:00Z',
              weight_kg: 5.4,
              height_cm: 58.5,
              weight_percentile: 42,
              height_percentile: 48,
            },
          ])
        }
        return undefined
      },
    })
    const { unmount } = renderPage('/babies/7/growth-story', '/babies/:babyId/growth-story', <BabyGrowthStoryPage />)
    expect(await screen.findByRole('heading', { name: 'How you’ve grown' })).toBeTruthy()
    expect(screen.getByRole('img', { name: 'Weight trend from first to latest measurement' })).toBeTruthy()
    expect(screen.getByRole('img', { name: 'Length trend from first to latest measurement' })).toBeTruthy()
    const arrows = document.querySelectorAll('.directional-range-arrow .icon')
    expect(arrows.length).toBeGreaterThan(0)
    expect([...arrows].every((el) => el.classList.contains('flip-rtl'))).toBe(true)
    expect(document.documentElement.dir).toBe('ltr')
    unmount()
    stubFamilyApi({
      override: (url) => {
        if (url.includes('/measurements')) return jsonResponse([])
        return undefined
      },
    })
    renderPage('/babies/7/growth-story', '/babies/:babyId/growth-story', <BabyGrowthStoryPage />)
    expect(await screen.findByText('Not enough measurements yet')).toBeTruthy()
  })

  it('keeps the Hebrew growth-story arrow aligned with the numbers', async () => {
    await i18n.changeLanguage('he')
    stubFamilyApi({
      babies: [demoBaby],
      override: (url) => {
        if (url.includes('/measurements')) return jsonResponse([demoMeasurement])
        return undefined
      },
    })
    renderPage('/babies/7/growth-story', '/babies/:babyId/growth-story', <BabyGrowthStoryPage />)
    expect(await screen.findByRole('heading', { name: 'איך גדלתם' })).toBeTruthy()
    expect(document.documentElement.dir).toBe('rtl')
    const stats = document.querySelector('.growth-story-stat')
    expect(stats?.textContent).toContain('3.2')
    expect(stats?.textContent).toContain('4.1')
    const arrow = stats?.querySelector('.directional-range-arrow .icon.flip-rtl')
    expect(arrow).toBeTruthy()
    expect(screen.getByRole('img', { name: 'מגמת משקל מהמדידה הראשונה לאחרונה' })).toBeTruthy()
  })

  it('renders the week sheet and prints it', async () => {
    const print = vi.fn()
    vi.stubGlobal('print', print)
    window.print = print
    stubFamilyApi({
      override: (url) => {
        if (url.includes('/events')) return jsonResponse([demoEvent])
        return undefined
      },
    })
    renderPage('/babies/7/week', '/babies/:babyId/week', <BabyWeekSheetPage />)
    expect(await screen.findByRole('heading', { name: 'Last 7 days' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Print' }))
    expect(print).toHaveBeenCalled()
  })

  it('checks a routine item and expands detail', async () => {
    stubFamilyApi()
    renderPage('/babies/7/routine', '/babies/:babyId/routine', <BabyRoutinePage />)
    expect(await screen.findByRole('heading', { name: 'Today’s plan' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Show how-to' }))
    expect(screen.getByText('Lie on a firm surface for a short invented session.')).toBeTruthy()
    fireEvent.click(screen.getByRole('checkbox'))
    expect(await screen.findByRole('checkbox')).toHaveProperty('checked', true)
  })

  it('renders wrapped slides and an empty wrapped state', async () => {
    stubFamilyApi()
    const { unmount } = renderPage('/babies/7/wrapped', '/babies/:babyId/wrapped', <BabyWrappedPage />)
    expect(await screen.findByRole('heading', { name: 'Tummytime Wrapped' })).toBeTruthy()
    unmount()
    stubFamilyApi({
      override: (url) => {
        if (url.includes('/wrapped')) return jsonResponse(wrappedReport({ enough_data: false, total_events: 0 }))
        return undefined
      },
    })
    renderPage('/babies/7/wrapped', '/babies/:babyId/wrapped', <BabyWrappedPage />)
    expect(await screen.findByText('Not enough logs yet')).toBeTruthy()
  })

  it('walks wrapped slides and downloads a share card', async () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
      createLinearGradient: () => ({ addColorStop() {} }),
      fillRect() {},
      beginPath() {},
      moveTo() {},
      arcTo() {},
      closePath() {},
      fill() {},
      fillText() {},
      measureText: (text: string) => ({ width: text.length * 12 }),
      fillStyle: '',
      font: '',
      textAlign: 'left',
    } as unknown as CanvasRenderingContext2D)
    vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((cb) => {
      cb(new Blob(['png'], { type: 'image/png' }))
    })
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    stubFamilyApi()
    renderPage('/babies/7/wrapped', '/babies/:babyId/wrapped', <BabyWrappedPage />)
    expect(await screen.findByRole('heading', { name: 'Tummytime Wrapped' })).toBeTruthy()
    const region = screen.getByRole('region')
    fireEvent.keyDown(region, { key: 'End' })
    expect(await screen.findByRole('button', { name: 'Save share card' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Save share card' }))
    expect(await screen.findByText('Share card saved to your device')).toBeTruthy()
    fireEvent.keyDown(region, { key: 'Home' })
  })

  it('renders a celebration recap for a reached milestone', async () => {
    stubFamilyApi()
    renderPage(
      '/babies/7/celebrate/week1',
      '/babies/:babyId/celebrate/:key',
      <BabyWrappedPage />,
    )
    expect(await screen.findByRole('heading', { name: 'Congratulations' })).toBeTruthy()
    expect(screen.getAllByText('First week').length).toBeGreaterThan(0)
    expect(screen.getByRole('heading', { name: 'Demo Baby’s celebration' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Share link' }))
    expect(await screen.findByRole('dialog')).toBeTruthy()
    expect(await screen.findByText('No share links yet')).toBeTruthy()
  })

  it('shows a wrapped load error', async () => {
    stubFamilyApi({
      override: (url) => {
        if (url.includes('/wrapped')) {
          return jsonResponse({ detail: 'Wrapped down' }, { status: 500, statusText: 'Error' })
        }
        return undefined
      },
    })
    renderPage('/babies/7/wrapped', '/babies/:babyId/wrapped', <BabyWrappedPage />)
    expect(await screen.findByText('Wrapped down')).toBeTruthy()
  })

  it('navigates a story reel with keyboard and screen-reader controls', () => {
    const onIndexChange = vi.fn()
    render(
      <StoryReel count={3} index={0} onIndexChange={onIndexChange} label="Demo reel" disableAutoAdvance>
        <p>Slide body</p>
      </StoryReel>,
    )
    fireEvent.keyDown(screen.getByRole('region', { name: 'Demo reel' }), { key: 'ArrowRight' })
    expect(onIndexChange).toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: /Next/i }))
  })

  it('navigates a story reel with taps, swipes, and hold cancel', () => {
    const onIndexChange = vi.fn()
    render(
      <StoryReel count={3} index={1} onIndexChange={onIndexChange} label="Demo reel" disableAutoAdvance>
        <p>Slide body</p>
      </StoryReel>,
    )
    const stage = screen.getByRole('region', { name: 'Demo reel' })
    vi.spyOn(stage, 'getBoundingClientRect').mockReturnValue({
      x: 0,
      y: 0,
      top: 0,
      left: 0,
      bottom: 400,
      right: 300,
      width: 300,
      height: 400,
      toJSON() {
        return {}
      },
    })
    fireEvent.pointerDown(stage, { button: 0, pointerId: 1, clientX: 20, clientY: 40 })
    fireEvent.pointerUp(stage, { pointerId: 1, clientX: 20, clientY: 40 })
    fireEvent.pointerDown(stage, { button: 0, pointerId: 2, clientX: 220, clientY: 40 })
    fireEvent.pointerMove(stage, { pointerId: 2, clientX: 80, clientY: 42 })
    fireEvent.pointerUp(stage, { pointerId: 2, clientX: 80, clientY: 42 })
    fireEvent.pointerDown(stage, { button: 0, pointerId: 3, clientX: 150, clientY: 40 })
    fireEvent.pointerCancel(stage, { pointerId: 3, clientX: 150, clientY: 40 })
    fireEvent.keyDown(stage, { key: 'ArrowLeft' })
    fireEvent.keyDown(stage, { key: ' ' })
    expect(onIndexChange).toHaveBeenCalled()
  })
})
