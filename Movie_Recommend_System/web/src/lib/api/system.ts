import { getApiBase } from '../config'
import { request } from './client'

export const fetchPublicStats = () => request<Record<string, unknown>>('/api/stats/public')
export const fetchMlInfo = () => request<Record<string, unknown>>('/api/ml/info')
export const fetchHealth = () => request<Record<string, unknown>>('/api/health')
export const fetchApiDocs = () => request<Record<string, unknown>>('/api/docs')
export const fetchFeedbackStats = () => request<Record<string, unknown>>('/api/feedback/stats')

export async function fetchAdminDashboard(adminKey: string) {
  const response = await fetch(`${getApiBase()}/api/admin/dashboard`, {
    headers: { 'X-Admin-Key': adminKey },
  })
  if (!response.ok) throw new Error('Admin request failed')
  return response.json()
}
