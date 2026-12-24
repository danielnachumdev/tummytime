import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Carousel, type CarouselSlide } from '../../src/components/Carousel'

const slides: CarouselSlide[] = [
  { id: 'one', label: 'Celebration', content: <p>First notice</p> },
  { id: 'two', label: 'Reminder', content: <p>Second notice</p> },
  { id: 'three', label: 'Today’s tip', content: <p>Third notice</p> },
]

function allowMotion() {
  window.matchMedia = (query: string) =>
    ({
      matches: false,
      media: query,
      onchange: null,
      addEventListener() {},
      removeEventListener() {},
      addListener() {},
      removeListener() {},
      dispatchEvent() {
        return false
      },
    }) as MediaQueryList
}

function renderCarousel(items: CarouselSlide[] = slides) {
  return render(
    <Carousel
      slides={items}
      label="Home updates"
      prevLabel="Previous notice"
      nextLabel="Next notice"
      goToLabel={(n) => `Go to notice ${n}`}
      statusLabel={(label, current, total) => `${label}, ${current} of ${total}`}
    />,
  )
}

function activeText() {
  return document.querySelector('.carousel-slide.is-active')?.textContent
}

beforeEach(() => {
  allowMotion()
  vi.useFakeTimers()
})

afterEach(() => {
  vi.useRealTimers()
  document.documentElement.dir = 'ltr'
})

describe('Carousel', () => {
  it('renders the given slides and auto-advances', () => {
    renderCarousel()
    expect(screen.getByRole('region', { name: 'Home updates' }).getAttribute('aria-roledescription')).toBe(
      'carousel',
    )
    expect(activeText()).toContain('First notice')
    act(() => {
      vi.advanceTimersByTime(6000)
    })
    expect(activeText()).toContain('Second notice')
  })

  it('pauses auto-advance on hover and focus, then resumes', () => {
    renderCarousel()
    const region = screen.getByRole('region', { name: 'Home updates' })
    fireEvent.mouseEnter(region)
    act(() => {
      vi.advanceTimersByTime(6000)
    })
    expect(activeText()).toContain('First notice')
    fireEvent.mouseLeave(region)
    act(() => {
      vi.advanceTimersByTime(6000)
    })
    expect(activeText()).toContain('Second notice')

    fireEvent.focus(region)
    act(() => {
      vi.advanceTimersByTime(6000)
    })
    expect(activeText()).toContain('Second notice')
    fireEvent.blur(region)
    act(() => {
      vi.advanceTimersByTime(6000)
    })
    expect(activeText()).toContain('Third notice')
  })

  it('does not auto-advance when reduced motion is preferred', () => {
    window.matchMedia = (query: string) =>
      ({
        matches: query.includes('prefers-reduced-motion'),
        media: query,
        onchange: null,
        addEventListener() {},
        removeEventListener() {},
        addListener() {},
        removeListener() {},
        dispatchEvent() {
          return false
        },
      }) as MediaQueryList
    renderCarousel()
    act(() => {
      vi.advanceTimersByTime(12000)
    })
    expect(activeText()).toContain('First notice')
  })

  it('hides controls when there is only one slide', () => {
    renderCarousel([slides[0]!])
    expect(screen.queryByRole('button', { name: 'Go to notice 1' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Previous notice', hidden: true })).toBeNull()
    act(() => {
      vi.advanceTimersByTime(6000)
    })
    expect(activeText()).toContain('First notice')
  })

  it('mirrors arrow keys in RTL', () => {
    document.documentElement.dir = 'rtl'
    renderCarousel()
    const region = screen.getByRole('region', { name: 'Home updates' })
    fireEvent.keyDown(region, { key: 'ArrowLeft' })
    expect(activeText()).toContain('Second notice')
    fireEvent.keyDown(region, { key: 'ArrowRight' })
    expect(activeText()).toContain('First notice')
  })
})
