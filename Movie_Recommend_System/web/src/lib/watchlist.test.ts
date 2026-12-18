import { beforeEach, describe, expect, it, vi } from 'vitest'
import { decodeWatchlistShare, encodeWatchlistShare, getWatchlist, isInWatchlist } from './watchlist'
import { getStoredItem, removeStoredItem, setStoredItem } from './storage'

const STORAGE_KEY = 'cinemate-watchlist'
const memory: Record<string, string> = {}
let storageBlocked = false

vi.stubGlobal('localStorage', {
  getItem: (key: string) => {
    if (storageBlocked) throw new Error('Storage access blocked')
    return memory[key] ?? null
  },
  setItem: (key: string, value: string) => {
    if (storageBlocked) throw new Error('Storage access blocked')
    memory[key] = value
  },
  removeItem: (key: string) => {
    delete memory[key]
  },
  clear: () => {
    Object.keys(memory).forEach((k) => delete memory[k])
  },
})

describe('watchlist', () => {
  beforeEach(() => {
    storageBlocked = false
    localStorage.clear()
  })

  it('returns empty list by default', () => {
    expect(getWatchlist()).toEqual([])
  })

  it('reads persisted titles', () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(['Inception', 'Interstellar']))
    expect(getWatchlist()).toEqual(['Inception', 'Interstellar'])
    expect(isInWatchlist('Inception')).toBe(true)
    expect(isInWatchlist('Avatar')).toBe(false)
  })

  it('shares international movie titles as URL-safe UTF-8', () => {
    const titles = ['Đất rừng phương Nam', '千と千尋の神隠し', 'Amélie']
    const encoded = encodeWatchlistShare(titles)

    expect(encoded).not.toMatch(/[+/=]/)
    expect(decodeWatchlistShare(encoded)).toEqual(titles)
  })

  it('ignores a malformed share token', () => {
    expect(decodeWatchlistShare('%%%')).toEqual([])
  })

  it('keeps the current session usable when browser storage is blocked', () => {
    storageBlocked = true
    setStoredItem('cinemate-private-session', 'available')
    expect(getStoredItem('cinemate-private-session')).toBe('available')
    removeStoredItem('cinemate-private-session')
    expect(getStoredItem('cinemate-private-session')).toBe(null)
    storageBlocked = false
  })
})
