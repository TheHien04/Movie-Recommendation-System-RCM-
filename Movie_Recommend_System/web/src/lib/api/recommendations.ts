import { request } from './client'
import type { Recommendation } from './types'

export async function fetchRecommendations(query: string, mode?: 'rag' | 'hybrid') {
  return request<{
    recommended_movies: Recommendation[]
    model: string
    variant?: string
    answer?: string
    personalized?: boolean
    engines: Record<string, string>
  }>('/recommend', {
    method: 'POST',
    body: JSON.stringify({ query, mode: mode === 'rag' ? 'rag' : undefined, variant: mode === 'rag' ? 'B' : 'A' }),
  })
}

export async function fetchRagChat(query: string) {
  return request<{ answer: string; recommended_movies: Recommendation[]; model: string; variant: string }>(
    '/api/rag/chat',
    { method: 'POST', body: JSON.stringify({ query, mode: 'rag' }) },
  )
}

export async function submitFeedback(movie_title: string, rating: 1 | -1, query?: string, variant?: string) {
  return request('/api/feedback', {
    method: 'POST',
    body: JSON.stringify({ movie_title, rating, query, variant }),
  })
}

export async function trackEvent(event_type: string, movie_title?: string) {
  try {
    await request('/api/events', {
      method: 'POST',
      body: JSON.stringify({ event_type, movie_title }),
    })
  } catch {
    // Analytics should never interrupt navigation or other user actions.
  }
}
