import { api } from './httpRequestManager'

export type VersionStatus = {
  version: string
  latest_version: string | null
  update_available: boolean
  release_url: string | null
}

export const versionApi = {
  version: () => api.get<VersionStatus>('/version'),
}
