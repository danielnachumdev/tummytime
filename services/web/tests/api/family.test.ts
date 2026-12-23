import { afterEach, describe, expect, it, vi } from 'vitest'
import { api } from '../../src/api'
import { jsonResponse, lastCall, stubFetch } from '../helpers/fetchMock'

const invite = {
  id: 11,
  email: 'partner@example.com',
  status: 'pending',
  expires_at: '2026-04-01T00:00:00Z',
  accepted_at: null,
  created_at: '2026-03-01T00:00:00Z',
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('familyApi', () => {
  it('lists, creates, and revokes co-parent invites', async () => {
    const fetchMock = stubFetch((_url, init) => {
      if (init?.method === 'DELETE') return new Response(null, { status: 204 })
      if (init?.method === 'POST') {
        return jsonResponse(
          { ...invite, token: 'family-invite-token', accept_path: '/invite/family-invite-token' },
          { status: 201 },
        )
      }
      return jsonResponse([invite])
    })

    await expect(api.listInvites()).resolves.toEqual([invite])
    expect(lastCall(fetchMock).url).toBe('/api/v1/family/invites')
    await expect(api.createInvite('partner@example.com')).resolves.toMatchObject({
      accept_path: '/invite/family-invite-token',
    })
    expect(JSON.parse(String(lastCall(fetchMock).init?.body))).toEqual({
      email: 'partner@example.com',
    })
    await expect(api.revokeInvite(11)).resolves.toBeUndefined()
    expect(lastCall(fetchMock).url).toBe('/api/v1/family/invites/11')
    await api.resendInvite(11)
    expect(lastCall(fetchMock).url).toBe('/api/v1/family/invites/11/resend')
  })

  it('reads archive status and imports a family zip', async () => {
    const fetchMock = stubFetch((url) => {
      if (String(url).includes('/family/archive/import')) {
        return jsonResponse({
          status: 'ok',
          format_version: 1,
          created_at: '2026-03-01T00:00:00Z',
          app_version: '0.1.15',
          family_name: 'Demo Family',
          replaced: true,
        })
      }
      return jsonResponse({ has_records: true })
    })
    await expect(api.familyArchiveStatus()).resolves.toEqual({ has_records: true })
    const file = new File(['zip'], 'family.zip', { type: 'application/zip' })
    await expect(api.importFamilyArchive(file, true)).resolves.toMatchObject({ replaced: true })
    expect(String(lastCall(fetchMock).url)).toContain('/family/archive/import')
  })

  it('downloads and imports a migration template', async () => {
    const fetchMock = stubFetch((url) => {
      if (String(url).includes('/family/migration/import')) {
        return jsonResponse({
          status: 'ok',
          babies_created: 1,
          care_events_created: 1,
          measurements_created: 1,
          milestones_created: 1,
          pump_sessions_created: 1,
        })
      }
      return new Response(new Blob(['zip'], { type: 'application/zip' }), {
        status: 200,
        headers: {
          'Content-Type': 'application/zip',
          'Content-Disposition': 'attachment; filename="tummytime-migration-template.zip"',
        },
      })
    })
    await expect(api.downloadMigrationTemplate()).resolves.toMatchObject({
      filename: 'tummytime-migration-template.zip',
    })
    expect(String(lastCall(fetchMock).url)).toContain('/family/migration/template')
    const file = new File(['zip'], 'migration.zip', { type: 'application/zip' })
    await expect(api.importMigrationTemplate(file)).resolves.toMatchObject({ babies_created: 1 })
    expect(String(lastCall(fetchMock).url)).toContain('/family/migration/import')
  })
})
