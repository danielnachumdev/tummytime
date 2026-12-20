import { afterEach, describe, expect, it, vi } from 'vitest'
import { api } from '../../src/api'
import { jsonResponse, lastCall, stubFetch } from '../helpers/fetchMock'

const milestone = {
  id: 5,
  baby_id: 7,
  kind: 'developmental',
  catalog_key: 'first_smile',
  title: 'First smile',
  achieved_at: '2026-03-01',
  notes: null,
  album_layout: null,
  media: [],
}

class FakeXhr {
  static last: FakeXhr | null = null
  status = 200
  statusText = 'OK'
  response: unknown = JSON.stringify({
    id: 9,
    milestone_id: 5,
    content_type: 'image/jpeg',
    original_filename: 'smile.jpg',
    content_url: '/m/smile.jpg',
    thumb_url: '/m/smile-thumb.jpg',
    taken_at: null,
    width: 100,
    height: 80,
    sort_index: 0,
    include_in_album: true,
    created_at: '2026-03-01T00:00:00Z',
  })
  responseType = ''
  withCredentials = false
  upload: { onprogress: ((event: { lengthComputable: boolean; loaded: number; total: number }) => void) | null } =
    { onprogress: null }
  onload: (() => void) | null = null
  onerror: (() => void) | null = null
  onabort: (() => void) | null = null
  open() {}
  setRequestHeader() {}
  send() {
    queueMicrotask(() => {
      this.upload.onprogress?.({ lengthComputable: true, loaded: 5, total: 10 })
      this.onload?.()
    })
  }
  constructor() {
    FakeXhr.last = this
  }
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('milestonesApi', () => {
  it('loads catalogs, lists, and mutates milestones', async () => {
    const fetchMock = stubFetch((url, init) => {
      if (url.includes('catalog')) return jsonResponse([])
      if (url.includes('/tips')) return jsonResponse(url.includes('today') ? null : [])
      if (init?.method === 'DELETE') return jsonResponse({ status: 'deleted' })
      if (url.includes('milestones') && !init?.method) return jsonResponse([milestone])
      return jsonResponse(milestone)
    })
    await api.milestoneCatalog()
    await api.memoryCatalog()
    await api.listMilestones(7)
    expect(lastCall(fetchMock).url).toBe('/api/v1/babies/7/milestones')
    await api.listMilestones(7, 'memory')
    expect(lastCall(fetchMock).url).toBe('/api/v1/babies/7/milestones?kind=memory')
    await api.createMilestone(7, { title: 'First smile' })
    await api.updateMilestone(7, 5, { notes: 'demo' })
    await api.deleteMilestone(7, 5)
    await api.todayTip(7, 'en')
    expect(lastCall(fetchMock).url).toBe('/api/v1/babies/7/tips/today?locale=en')
    await api.listTips(7, 'he')
  })

  it('uploads media with progress and updates album flags', async () => {
    vi.stubGlobal('XMLHttpRequest', FakeXhr)
    const progress: string[] = []
    const file = new File(['tiny'], 'smile.jpg', { type: 'image/jpeg' })
    const uploaded = await api.uploadMilestoneMedia(7, 5, file, {
      onProgress: (row) => progress.push(`${row.phase}:${row.ratio}`),
    })
    expect(uploaded.id).toBe(9)
    expect(progress[0]).toBe('preparing:null')
    expect(progress).toContain('uploading:0')
    expect(progress).toContain('uploading:0.5')

    const fetchMock = stubFetch(() => jsonResponse({ status: 'ok' }))
    await api.deleteMilestoneMedia(7, 5, 9)
    expect(lastCall(fetchMock).init?.method).toBe('DELETE')
    stubFetch(() => jsonResponse({ ...milestone.media, include_in_album: false }))
    await api.updateMilestoneMedia(7, 5, 9, { include_in_album: false })
    stubFetch(() => jsonResponse(milestone))
    await api.reorderMilestoneMedia(7, 5, [9, 8])
  })

  it('skips image compression for audio uploads', async () => {
    vi.stubGlobal('XMLHttpRequest', FakeXhr)
    const file = new File(['audio'], 'note.webm', { type: 'audio/webm' })
    await expect(api.uploadMilestoneMedia(7, 5, file)).resolves.toMatchObject({ id: 9 })
  })
})
