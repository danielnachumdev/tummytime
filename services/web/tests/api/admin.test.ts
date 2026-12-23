import { afterEach, describe, expect, it, vi } from 'vitest'
import { api } from '../../src/api'
import { jsonResponse, lastCall, stubFetch } from '../helpers/fetchMock'

const user = {
  id: 2,
  email: 'parent@example.com',
  display_name: 'Parent One',
  family_id: 1,
  family_name: 'Demo Family',
  role: 'parent',
  is_app_admin: false,
  disabled_at: null,
  created_at: '2026-01-01T00:00:00Z',
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('adminApi', () => {
  it('manages users, families, invites, roles, and backups', async () => {
    const fetchMock = stubFetch((url, init) => {
      if (url.endsWith('/backup/export')) {
        return new Response('zip', {
          status: 200,
          headers: { 'Content-Disposition': 'attachment; filename="backup.zip"' },
        })
      }
      if (init?.method === 'DELETE') return new Response(null, { status: 204 })
      if (url.endsWith('/users') || url.endsWith('/families') || url.endsWith('/invites')) {
        return jsonResponse([])
      }
      if (url.endsWith('/permissions') || url.endsWith('/roles')) return jsonResponse([])
      if (url.endsWith('/backup/import')) {
        return jsonResponse({
          status: 'ok',
          format_version: 1,
          created_at: '2026-03-01T00:00:00Z',
          app_version: '0.1.15',
          message: 'imported',
        })
      }
      return jsonResponse(user)
    })

    await api.admin.listUsers()
    await api.admin.setUserRole(2, 'parent')
    expect(lastCall(fetchMock).url).toBe('/api/v1/admin/users/2/role')
    await api.admin.moveUser(2, 3)
    expect(JSON.parse(String(lastCall(fetchMock).init?.body))).toEqual({
      family_id: 3,
      role: null,
    })
    await api.admin.moveUser(2, 3, 'parent')
    await api.admin.setAppAdmin(2, true)
    await api.admin.disableUser(2)
    await api.admin.enableUser(2)
    await api.admin.removeFromFamily(2)

    await api.admin.listFamilies()
    await api.admin.createFamily('Demo Family')
    await api.admin.renameFamily(1, 'Demo Family')
    await api.admin.deleteFamily(1, 'Demo Family')

    await api.admin.listInvites()
    await api.admin.createInvite({ family_id: 1, role: 'parent', email: 'parent@example.com' })
    await api.admin.createFamilyInvite({ family_name: 'New Household', email: 'alex@example.com' })
    expect(lastCall(fetchMock).url).toBe('/api/v1/admin/invites/new-family')
    await api.admin.listBetaRequests()
    expect(lastCall(fetchMock).url).toBe('/api/v1/admin/beta-requests')
    await api.admin.approveBetaRequest(4)
    expect(lastCall(fetchMock).url).toBe('/api/v1/admin/beta-requests/4/approve')
    await api.admin.rejectBetaRequest(4)
    expect(lastCall(fetchMock).url).toBe('/api/v1/admin/beta-requests/4/reject')
    await api.admin.revokeInvite(9)
    await api.admin.resendInvite(9)
    expect(lastCall(fetchMock).url).toBe('/api/v1/admin/invites/9/resend')
    expect(lastCall(fetchMock).init?.method).toBe('POST')

    await api.admin.listPermissions()
    await api.admin.listRoles()
    await api.admin.createRole({ name: 'night_shift', description: 'Nights', permissions: [] })
    await api.admin.updateRole(4, { description: 'Updated' })
    await api.admin.deleteRole(4)

    await expect(api.admin.exportBackup()).resolves.toMatchObject({ filename: 'backup.zip' })
    const file = new File(['zip'], 'backup.zip', { type: 'application/zip' })
    await expect(api.admin.importBackup(file)).resolves.toMatchObject({ status: 'ok' })
  })
})
