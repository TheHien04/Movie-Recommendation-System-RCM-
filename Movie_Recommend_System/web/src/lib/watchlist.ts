import { apiCredentialsMode, authHeaders, hasAuthSession } from './auth'
import { getApiBase } from './config'
import { getCloudWatchlist, syncWatchlistCloud } from './api'
import { getStoredItem, setStoredItem } from './storage'

const STORAGE_KEY = 'cinemate-watchlist'
export const WATCHLIST_EVENT = 'cinemate-watchlist-updated'

export function getWatchlist(): string[] {
  try {
    const stored: unknown = JSON.parse(getStoredItem(STORAGE_KEY) || '[]')
    return Array.isArray(stored) ? stored.filter((title): title is string => typeof title === 'string') : []
  } catch {
    return []
  }
}

export function isInWatchlist(title: string): boolean {
  return getWatchlist().includes(title)
}

export function subscribeWatchlist(onChange: () => void): () => void {
  if (typeof window === 'undefined') return () => undefined
  window.addEventListener(WATCHLIST_EVENT, onChange)
  window.addEventListener('storage', onChange)
  return () => {
    window.removeEventListener(WATCHLIST_EVENT, onChange)
    window.removeEventListener('storage', onChange)
  }
}

function persist(titles: string[]) {
  setStoredItem(STORAGE_KEY, JSON.stringify(titles))
  window.dispatchEvent(new CustomEvent(WATCHLIST_EVENT, { detail: titles }))
}

export async function toggleWatchlist(title: string): Promise<boolean> {
  const list = getWatchlist()
  const adding = !list.includes(title)
  const next = adding ? [...list, title] : list.filter((t) => t !== title)
  persist(next)

  if (hasAuthSession()) {
    try {
      if (adding) {
        await fetch(`${getApiBase()}/api/users/watchlist`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...authHeaders() },
          credentials: apiCredentialsMode(),
          body: JSON.stringify({ title }),
        })
      } else {
        await fetch(`${getApiBase()}/api/users/watchlist/${encodeURIComponent(title)}`, {
          method: 'DELETE',
          headers: authHeaders(),
          credentials: apiCredentialsMode(),
        })
      }
    } catch {
      // offline-first: local list still valid
    }
  }

  return adding
}

/** Merge titles into watchlist (e.g. from share link). Returns count of new titles. */
export async function mergeWatchlistTitles(titles: string[]): Promise<number> {
  const list = getWatchlist()
  const merged = [...new Set([...list, ...titles.filter(Boolean)])]
  const added = merged.length - list.length
  if (added > 0) {
    persist(merged)
    if (hasAuthSession()) {
      try {
        await syncWatchlistCloud(merged)
      } catch {
        // local merge still valid
      }
    }
  }
  return added
}

export function encodeWatchlistShare(titles: string[]): string {
  const bytes = new TextEncoder().encode(JSON.stringify(titles))
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '')
}

export function decodeWatchlistShare(encoded: string): string[] {
  try {
    const base64 = encoded.replaceAll('-', '+').replaceAll('_', '/')
    const padded = base64 + '='.repeat((4 - base64.length % 4) % 4)
    const binary = atob(padded)
    const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0))
    const parsed = JSON.parse(new TextDecoder().decode(bytes))
    return Array.isArray(parsed) ? parsed.filter((t) => typeof t === 'string') : []
  } catch {
    return []
  }
}

/** Merge local + cloud watchlist after login */
export async function mergeWatchlistFromCloud(): Promise<string[]> {
  if (!hasAuthSession()) return getWatchlist()
  try {
    const { watchlist: cloud } = await getCloudWatchlist()
    const merged = [...new Set([...getWatchlist(), ...cloud])]
    persist(merged)
    await syncWatchlistCloud(merged)
    return merged
  } catch {
    return getWatchlist()
  }
}
