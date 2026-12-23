import { api } from './httpRequestManager'

export type SiteInfo = {
  operator_name: string | null
  contact_email: string | null
}

export const siteApi = {
  siteInfo: () => api.get<SiteInfo>('/site-info'),
}
