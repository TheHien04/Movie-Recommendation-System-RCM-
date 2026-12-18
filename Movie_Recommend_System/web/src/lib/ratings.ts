import { apiCredentialsMode, authHeaders, hasAuthSession } from './auth'
import { getApiBase } from './config'
import { getStoredItem, setStoredItem } from './storage'

const KEY = 'cinemate_ratings'

type RatingMap = Record<string, number>
export const RATINGS_EVENT = 'cinemate:ratings'

function readLocal(): RatingMap {
  try {
    const raw = getStoredItem(KEY)
    return raw ? (JSON.parse(raw) as RatingMap) : {}
  } catch {
    return {}
  }
}

function writeLocal(map: RatingMap) {
  setStoredItem(KEY, JSON.stringify(map))
  window.dispatchEvent(new Event(RATINGS_EVENT))
}

export function subscribeRatings(onChange: () => void): () => void {
  if (typeof window === 'undefined') return () => undefined
  window.addEventListener(RATINGS_EVENT, onChange)
  window.addEventListener('storage', onChange)
  return () => {
    window.removeEventListener(RATINGS_EVENT, onChange)
    window.removeEventListener('storage', onChange)
  }
}

export function getLocalRating(title: string): number | null {
  const v = readLocal()[title]
  return v ? v : null
}

export function getAllLocalRatings(): RatingMap {
  return readLocal()
}

export async function setMovieRating(title: string, rating: number): Promise<void> {
  const map = readLocal()
  map[title] = rating
  writeLocal(map)

  if (!hasAuthSession()) return

  await fetch(`${getApiBase()}/api/users/ratings`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...authHeaders() },
    credentials: apiCredentialsMode(),
    body: JSON.stringify({ movie_title: title, rating }),
  })
}

export async function syncRatingsFromCloud(): Promise<void> {
  if (!hasAuthSession()) return
  const res = await fetch(`${getApiBase()}/api/users/ratings`, {
    headers: authHeaders(),
    credentials: apiCredentialsMode(),
  })
  if (!res.ok) return
  const data = (await res.json()) as { ratings: { movie_title: string; rating: number }[] }
  const map = readLocal()
  for (const r of data.ratings) map[r.movie_title] = r.rating
  writeLocal(map)
}
