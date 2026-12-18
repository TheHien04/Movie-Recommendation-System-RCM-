export type MovieSummary = {
  title: string
  poster?: string
  genre?: string
  actors?: string
  imdb_rating?: number
  rotten_rating?: number
  description?: string
  year?: number | string
  director?: string
  score?: number
  personalized?: boolean
  explanation?: string
  source?: string
}

export type Recommendation = {
  title: string
  poster?: string
  total_rating?: number
  score?: number
  explanation?: string
}

export type WatchProvider = { name: string; type: string; logo?: string }

export type MovieDetails = {
  title: string
  overview?: string
  ratingIMDB?: number | null
  ratingRotten?: number | null
  ratingTMDB?: number | null
  poster?: string
  actors?: string
  director?: string
  runtime?: number | string
  genre?: string
  year?: number | string
  trailer?: string | null
  watch_providers?: WatchProvider[]
  watch_region?: string
  affiliate_search?: string
}

export type StudioLogo = { name: string; logo: string }

export type ChatHistoryMessage = {
  role: 'user' | 'assistant'
  content: string
  movies: Recommendation[]
  created_at?: string
}
