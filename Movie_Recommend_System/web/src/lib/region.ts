import { useSyncExternalStore } from 'react'
import { getStoredItem, setStoredItem } from './storage'

const STORAGE_KEY = 'cinemate_watch_region'
export const WATCH_REGION_EVENT = 'cinemate:watch-region'

export const WATCH_REGIONS = [
  { code: 'VN', label: '🇻🇳 VN' },
  { code: 'US', label: '🇺🇸 US' },
  { code: 'GB', label: '🇬🇧 GB' },
  { code: 'CA', label: '🇨🇦 CA' },
  { code: 'AU', label: '🇦🇺 AU' },
  { code: 'IN', label: '🇮🇳 IN' },
  { code: 'JP', label: '🇯🇵 JP' },
  { code: 'KR', label: '🇰🇷 KR' },
  { code: 'FR', label: '🇫🇷 FR' },
  { code: 'DE', label: '🇩🇪 DE' },
] as const

const regionCodes = new Set<string>(WATCH_REGIONS.map(({ code }) => code))

export function getWatchRegion(): string {
  const stored = getStoredItem(STORAGE_KEY)
  return stored && regionCodes.has(stored) ? stored : 'VN'
}

export function setWatchRegion(region: string): void {
  if (!regionCodes.has(region)) return
  setStoredItem(STORAGE_KEY, region)
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(WATCH_REGION_EVENT))
}

export function subscribeWatchRegion(onChange: () => void): () => void {
  if (typeof window === 'undefined') return () => undefined
  window.addEventListener(WATCH_REGION_EVENT, onChange)
  window.addEventListener('storage', onChange)
  return () => {
    window.removeEventListener(WATCH_REGION_EVENT, onChange)
    window.removeEventListener('storage', onChange)
  }
}

export function useWatchRegion(): string {
  return useSyncExternalStore(subscribeWatchRegion, getWatchRegion, () => 'VN')
}
