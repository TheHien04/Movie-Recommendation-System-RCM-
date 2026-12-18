import { getWatchRegion } from '../region'
import { request } from './client'
import type { MovieDetails, MovieSummary, Recommendation, StudioLogo } from './types'

const studioSearches = [
  { query: 'LEGO', match: 'lego' },
  { query: 'Pixar', match: 'pixar' },
  { query: 'DreamWorks Animation', match: 'dreamworks' },
  { query: 'Studio Ghibli', match: 'ghibli' },
  { query: 'Walt Disney Animation Studios', match: 'disney' },
]

let studioLogoRequest: Promise<StudioLogo[]> | null = null

export const fetchRandomMovies = () => request<{ movies: MovieSummary[] }>('/random_movies').then((data) => data.movies)
export const fetchGenres = () =>
  request<{ genres: { name: string; movies: MovieSummary[] }[] }>('/api/genres').then((data) => data.genres)
export const fetchTrending = () => request<{ trending: MovieSummary[] }>('/api/trending').then((data) => data.trending)
export const fetchPersonalized = () =>
  request<{ movies: MovieSummary[] }>('/api/personalized').then((data) => data.movies)
export const fetchSearch = (query: string, limit = 12) =>
  request<{ results: MovieSummary[] }>(
    `/api/search?q=${encodeURIComponent(query)}&limit=${Math.min(30, Math.max(1, limit))}`,
  ).then((data) => data.results)

export async function fetchAdvancedSearch(params: {
  q?: string
  genre?: string
  min_rating?: number
  year_from?: number
  year_to?: number
}) {
  const searchParams = new URLSearchParams()
  if (params.q) searchParams.set('q', params.q)
  if (params.genre) searchParams.set('genre', params.genre)
  if (params.min_rating) searchParams.set('min_rating', String(params.min_rating))
  if (params.year_from) searchParams.set('year_from', String(params.year_from))
  if (params.year_to) searchParams.set('year_to', String(params.year_to))
  return request<{ results: MovieSummary[] }>(`/api/search/advanced?${searchParams}`).then((data) => data.results)
}

export const fetchMoods = () =>
  request<{ moods: { id: string; label: string; query: string }[] }>('/api/moods').then((data) => data.moods)

export const fetchMoodRecommend = (moodId: string) =>
  request<{ recommended_movies: Recommendation[]; label: string; query: string }>(
    `/api/moods/${encodeURIComponent(moodId)}/recommend`,
  )

export async function compareMovies(titles: string[]) {
  return request<{ movies: MovieDetails[]; similarity_matrix: number[][]; engine: string }>('/api/compare', {
    method: 'POST',
    body: JSON.stringify({ titles }),
  })
}

export async function fetchMovieExplain(title: string) {
  return request<{
    title: string
    hybrid_score: number | null
    breakdown: Record<string, number>
    explanation: string
    similar_in_ranking: string[]
  }>(`/api/ml/explain/${encodeURIComponent(title)}`)
}

export async function fetchRecentViews() {
  return request<{ titles: string[] }>('/api/events/recent?limit=12').then((data) => data.titles)
}

export function fetchStudioLogos(): Promise<StudioLogo[]> {
  if (!studioLogoRequest) {
    studioLogoRequest = Promise.all(
      studioSearches.map(async ({ query, match }) => {
        try {
          const data = await request<{ results?: { name: string; logo_path?: string | null }[] }>(
            `/api/tmdb/search/company?query=${encodeURIComponent(query)}`,
          )
          const company = (data.results || []).find(
            (item) => Boolean(item.logo_path) && item.name.toLowerCase().includes(match),
          )
          return company?.logo_path
            ? { name: company.name, logo: `https://image.tmdb.org/t/p/w185${company.logo_path}` }
            : null
        } catch {
          return null
        }
      }),
    ).then((items) => items.filter((item): item is StudioLogo => item !== null))
  }
  return studioLogoRequest
}

export const fetchLeaderboard = (genre?: string) => {
  const query = genre ? `?genre=${encodeURIComponent(genre)}` : ''
  return request<{ movies: MovieSummary[] }>(`/api/leaderboard${query}`).then((data) => data.movies)
}

export const fetchSimilar = (title: string) =>
  request<{ similar: { title: string; score: number; poster?: string; imdb_rating?: number }[] }>(
    `/api/ml/similar/${encodeURIComponent(title)}`,
  ).then((data) => data.similar)

export const fetchMovieDetails = (title: string, region = getWatchRegion()) =>
  request<MovieDetails>(`/movie/${encodeURIComponent(title)}?region=${encodeURIComponent(region)}`)

export async function fetchMoviesBatch(titles: string[]) {
  return request<{ movies: MovieSummary[] }>('/api/movies/batch', {
    method: 'POST',
    body: JSON.stringify({ titles }),
  }).then((data) => data.movies)
}
