import { request } from './client'
import type { ChatHistoryMessage, Recommendation } from './types'

type AuthUser = { id: number; email: string; display_name: string }

export async function login(email: string, password: string) {
  return request<{ token?: string; user: AuthUser }>('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  })
}

export async function register(email: string, password: string, display_name?: string) {
  return request<{ token?: string; user: AuthUser }>('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify({ email, password, display_name }),
  })
}

export async function logout() {
  return request<{ ok: boolean }>('/api/auth/logout', { method: 'POST' })
}

export async function fetchProfile() {
  return request<{
    user: AuthUser
    stats: { watchlist: number; chat_messages: number; ratings: number }
  }>('/api/users/profile')
}

export async function syncWatchlistCloud(titles: string[]) {
  return request('/api/users/watchlist/sync', { method: 'POST', body: JSON.stringify({ titles }) })
}

export async function getCloudWatchlist() {
  return request<{ watchlist: string[] }>('/api/users/watchlist')
}

export async function fetchChatHistory() {
  return request<{ messages: ChatHistoryMessage[] }>('/api/users/chat').then((data) => data.messages)
}

export async function saveChatMessage(payload: {
  role: 'user' | 'assistant'
  content: string
  movies?: Recommendation[]
}) {
  return request('/api/users/chat', {
    method: 'POST',
    body: JSON.stringify({
      role: payload.role,
      content: payload.content,
      movies: payload.movies ?? [],
    }),
  })
}
