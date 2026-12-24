import { describe, expect, it, vi } from 'vitest'
import type { Track } from '../../src/api'
import {
  ageBandFor,
  categoryLabel,
  notesSnippet,
  typicalRangeLabel,
} from '../../src/pages/baby-detail/catalogLabels'
import { mediaKind } from '../../src/pages/baby-detail/mediaKind'
import { panelFromHash } from '../../src/pages/settings/settingsPanels'
import { REMINDER_META } from '../../src/pages/settings/reminderMeta'
import {
  membershipRoles,
  permissionLabel,
  roleDescription,
  roleLabel,
} from '../../src/pages/admin/adminLabels'
import {
  openExternal,
  sourceIcon,
  sourceIconLabel,
  sourceLabel,
  trackEmbed,
  trackSourceKind,
} from '../../src/pages/music/musicTrack'
import { tStub } from '../helpers/tFunction'
import type { i18n as I18n } from 'i18next'

describe('baby detail catalog helpers', () => {
  it('labels ranges, categories, age bands, and notes', () => {
    expect(typicalRangeLabel(14, 70, tStub)).toContain('typicalWeeks')
    expect(typicalRangeLabel(200, 300, tStub)).toContain('typicalMonths')
    expect(categoryLabel('motor', tStub)).toBe('categoryMotor')
    expect(categoryLabel('language', tStub)).toBe('categoryLanguage')
    expect(categoryLabel('food', tStub)).toBe('categoryFood')
    expect(categoryLabel('social', tStub)).toBe('categorySocial')
    expect(categoryLabel('arrival', tStub)).toBe('categoryArrival')
    expect(categoryLabel('people', tStub)).toBe('categoryPeople')
    expect(categoryLabel('outings', tStub)).toBe('categoryOutings')
    expect(categoryLabel('everyday', tStub)).toBe('categoryEveryday')
    expect(categoryLabel('celebrations', tStub)).toBe('categoryCelebrations')
    expect(categoryLabel('firsts_home', tStub)).toBe('categoryFirstsHome')
    expect(categoryLabel('custom', tStub)).toBe('custom')
    expect(ageBandFor(0).key).toBe('0_3')
    expect(ageBandFor(800).key).toBe('24plus')
    expect(notesSnippet(null)).toBeNull()
    expect(notesSnippet('  short note  ')).toBe('short note')
    expect(notesSnippet('x'.repeat(100), 10)?.endsWith('…')).toBe(true)
  })

  it('classifies media content types', () => {
    expect(mediaKind('image/jpeg')).toBe('image')
    expect(mediaKind('video/mp4')).toBe('video')
    expect(mediaKind('audio/mpeg')).toBe('audio')
    expect(mediaKind('application/pdf')).toBe('other')
  })
})

describe('settings helpers', () => {
  it('maps hashes onto settings panels', () => {
    expect(panelFromHash('#timezone')).toBe('timezone')
    expect(panelFromHash('#push')).toBe('push')
    expect(panelFromHash('#family-invites')).toBe('family-invites')
    expect(panelFromHash('#family-babies')).toBe('family-babies')
    expect(panelFromHash('#family-archive')).toBe('family-archive')
    expect(panelFromHash('#family-migration')).toBe('family-migration')
    expect(panelFromHash('#access')).toBe('account')
    expect(panelFromHash('#nope')).toBeNull()
    expect(REMINDER_META.feed_gap.titleKey).toBe('reminderFeedGap')
  })
})

describe('admin labels', () => {
  const i18n = { exists: (key: string) => key === 'perm_care_write' } as I18n

  it('localizes roles and permissions', () => {
    expect(roleLabel(tStub, null)).toBe('adminNoRole')
    expect(roleLabel(tStub, 'parent')).toBe('adminRoleParent')
    expect(roleLabel(tStub, 'app_admin')).toBe('adminRoleAppAdmin')
    expect(roleLabel(tStub, 'custom')).toBe('custom')
    expect(
      permissionLabel(tStub, i18n, { code: 'care:write', description: 'Write care' }),
    ).toBe('perm_care_write')
    expect(permissionLabel(tStub, i18n, { code: 'other', description: '' })).toBe('other')
    expect(
      roleDescription(tStub, i18n, {
        id: 1,
        name: 'custom',
        description: '  ',
        is_system: false,
        scope: 'membership',
        permissions: [],
        member_count: 0,
      }),
    ).toBe('adminRoleNoDescription')
    expect(
      membershipRoles([
        {
          id: 1,
          name: 'parent',
          description: '',
          is_system: true,
          scope: 'membership',
          permissions: [],
          member_count: 1,
        },
        {
          id: 2,
          name: 'agent_care',
          description: '',
          is_system: true,
          scope: 'token',
          permissions: [],
          member_count: 0,
        },
      ]),
    ).toHaveLength(1)
  })
})

describe('music track helpers', () => {
  const uploaded: Track = {
    id: 1,
    family_id: 1,
    title: 'Demo lullaby',
    source: 'upload',
    external_url: null,
    content_type: 'audio/mpeg',
    play_url: '/tracks/1',
  }
  const youtube: Track = {
    ...uploaded,
    source: 'external',
    external_url: 'https://www.youtube.com/watch?v=9PhtxqKLvVc',
  }

  it('labels sources and resolves embeds', () => {
    expect(sourceLabel(uploaded, tStub)).toBe('sourceUpload')
    expect(sourceLabel(youtube, tStub)).toBe('YouTube')
    expect(
      sourceLabel({ ...youtube, external_url: 'https://open.spotify.com/track/abc' }, tStub),
    ).toBe('Spotify')
    expect(sourceLabel({ ...youtube, external_url: 'https://example.com/x' }, tStub)).toBe(
      'sourceLink',
    )
    expect(trackSourceKind(uploaded)).toBe('upload')
    expect(trackSourceKind(youtube)).toBe('youtube')
    expect(trackSourceKind({ ...youtube, external_url: 'https://open.spotify.com/track/abc' })).toBe(
      'spotify',
    )
    expect(trackSourceKind({ ...youtube, external_url: 'spotify:track:abc' })).toBe('spotify')
    expect(trackSourceKind({ ...youtube, external_url: 'https://example.com/x' })).toBe('link')
    expect(sourceIcon(uploaded)).toBe('mp3')
    expect(sourceIcon(youtube)).toBe('youtube')
    expect(sourceIcon({ ...youtube, external_url: 'https://open.spotify.com/track/abc' })).toBe(
      'spotify',
    )
    expect(sourceIcon({ ...youtube, external_url: 'https://example.com/x' })).toBe('link')
    expect(sourceIconLabel(uploaded, tStub)).toBe('sourceLocalFile')
    expect(sourceIconLabel(youtube, tStub)).toBe('sourceYouTube')
    expect(
      sourceIconLabel({ ...youtube, external_url: 'https://open.spotify.com/track/abc' }, tStub),
    ).toBe('sourceSpotify')
    expect(sourceIconLabel({ ...youtube, external_url: 'https://example.com/x' }, tStub)).toBe(
      'sourceLink',
    )
    expect(trackEmbed(uploaded)).toBeNull()
    expect(trackEmbed(youtube)?.provider).toBe('youtube')
    expect(trackEmbed({ ...youtube, external_url: null, play_url: null })).toBeNull()
  })

  it('opens external players with the YouTube referrer policy', () => {
    const open = vi.fn()
    vi.stubGlobal('window', { open })
    openExternal('https://www.youtube.com/watch?v=9PhtxqKLvVc')
    expect(open).toHaveBeenCalledWith(
      'https://www.youtube.com/watch?v=9PhtxqKLvVc',
      '_blank',
      'noopener',
    )
    openExternal('https://example.com/demo')
    expect(open).toHaveBeenLastCalledWith('https://example.com/demo', '_blank', 'noopener,noreferrer')
    vi.unstubAllGlobals()
  })
})
