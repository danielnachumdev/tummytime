import { request } from './http'

export type VersionStatus = {
  version: string
  latest_version: string | null
  update_available: boolean
  release_url: string | null
}

export const versionApi = {
  version: () => request<VersionStatus>('/api/v1/version'),
}
