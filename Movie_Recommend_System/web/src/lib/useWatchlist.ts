import { useSyncExternalStore } from 'react'
import { getWatchlist, isInWatchlist, subscribeWatchlist } from './watchlist'

export function useIsInWatchlist(title: string): boolean {
  return useSyncExternalStore(
    subscribeWatchlist,
    () => isInWatchlist(title),
    () => false,
  )
}

export function useWatchlistCount(): number {
  return useSyncExternalStore(
    subscribeWatchlist,
    () => getWatchlist().length,
    () => 0,
  )
}
