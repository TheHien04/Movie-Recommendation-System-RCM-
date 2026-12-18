import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { fetchMovieDetails, fetchMoviesBatch } from '../lib/api'
import type { MovieDetails } from '../lib/api'
import { MovieCard } from '../components/MovieCard'
import { MovieModal } from '../components/MovieModal'
import { MovieRailSkeleton } from '../components/LoadingSkeleton'
import { Download, Share2 } from 'lucide-react'
import {
  decodeWatchlistShare,
  encodeWatchlistShare,
  getWatchlist,
  mergeWatchlistTitles,
  toggleWatchlist,
  WATCHLIST_EVENT,
} from '../lib/watchlist'
import { toast } from '../lib/toast'
import { useI18n } from '../lib/useI18n'
import { useWatchRegion } from '../lib/region'

type WatchlistItem = { title: string; poster?: string; rating?: number }

export function Watchlist() {
  const { t } = useI18n()
  const region = useWatchRegion()
  const [params] = useSearchParams()
  const [items, setItems] = useState<WatchlistItem[]>([])
  const [loading, setLoading] = useState(true)
  const [selected, setSelected] = useState<MovieDetails | null>(null)
  const [selectedTitle, setSelectedTitle] = useState<string | null>(null)
  const [selectedRegion, setSelectedRegion] = useState(region)
  const [loadingModal, setLoadingModal] = useState(false)
  const modalRequestId = useRef(0)

  useEffect(() => {
    if (!selectedTitle) return
    const requestId = ++modalRequestId.current
    let active = true
    fetchMovieDetails(selectedTitle, region)
      .then((details) => {
        if (active && modalRequestId.current === requestId) {
          setSelected(details)
          setSelectedRegion(region)
        }
      })
      .catch(() => {
        if (active && modalRequestId.current === requestId) {
          setSelected((current) => current ? { ...current, watch_region: region, watch_providers: [] } : current)
          setSelectedRegion(region)
          toast(t('movie.loadFailed'))
        }
      })
      .finally(() => {
        if (active && modalRequestId.current === requestId) setLoadingModal(false)
      })
    return () => { active = false }
  }, [selectedTitle, region, t])

  const loadItems = useCallback(async (isCurrent: () => boolean = () => true) => {
    if (!isCurrent()) return
    const titles = getWatchlist()
    if (!titles.length) {
      setItems([])
      setLoading(false)
      return
    }
    setLoading(true)
    try {
      const batch = await fetchMoviesBatch(titles)
      if (!isCurrent()) return
      const byTitle = new Map(batch.map((m) => [m.title, m]))
      setItems(
        titles.map((title) => {
          const m = byTitle.get(title)
          return { title, poster: m?.poster, rating: m?.imdb_rating }
        }),
      )
    } catch {
      if (isCurrent()) setItems(titles.map((title) => ({ title })))
    } finally {
      if (isCurrent()) setLoading(false)
    }
  }, [])

  useEffect(() => {
    document.title = `${t('watchlist.title')} — Cinemate`
    let active = true
    const share = params.get('share')
    const refresh = () => void loadItems(() => active)
    if (share) {
      const titles = decodeWatchlistShare(share)
      if (titles.length) {
        void mergeWatchlistTitles(titles).then((added) => {
          if (!active) return
          if (added > 0) toast(t('watchlist.imported').replace('{count}', String(added)))
          refresh()
        })
      }
    }
    void Promise.resolve().then(refresh)
    window.addEventListener(WATCHLIST_EVENT, refresh)
    window.addEventListener('storage', refresh)
    return () => {
      active = false
      window.removeEventListener(WATCHLIST_EVENT, refresh)
      window.removeEventListener('storage', refresh)
    }
  }, [params, loadItems, t])

  function openMovie(title: string) {
    modalRequestId.current += 1
    setSelected(null)
    setSelectedTitle(title)
    setSelectedRegion(region)
    setLoadingModal(true)
  }

  function closeMovieModal() {
    modalRequestId.current += 1
    setSelectedTitle(null)
    setSelected(null)
    setLoadingModal(false)
  }

  async function remove(title: string) {
    await toggleWatchlist(title)
    toast(`${t('watchlist.removed')}: ${title}`)
    void loadItems()
  }

  function exportWatchlist(format: 'json' | 'csv') {
    const titles = getWatchlist()
    if (!titles.length) return
    const blob =
      format === 'json'
        ? new Blob([JSON.stringify({ watchlist: titles, exported_at: new Date().toISOString() }, null, 2)], {
            type: 'application/json',
          })
        : new Blob([`title\n${titles.map((t) => `"${t.replace(/"/g, '""')}"`).join('\n')}`], { type: 'text/csv' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `cinemate-watchlist.${format}`
    a.click()
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
    toast(t('watchlist.exported').replace('{count}', String(titles.length)).replace('{format}', format.toUpperCase()))
  }

  async function shareWatchlist() {
    const titles = getWatchlist()
    if (!titles.length) return
    const shareUrl = new URL(window.location.href)
    shareUrl.search = new URLSearchParams({ share: encodeWatchlistShare(titles) }).toString()
    shareUrl.hash = ''
    try {
      await navigator.clipboard.writeText(shareUrl.toString())
      toast(t('share.copied'))
    } catch {
      toast(shareUrl.toString())
    }
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 md:px-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-4xl font-bold">{t('watchlist.title')}</h1>
          <p className="mt-2 text-white/60">{t('watchlist.count').replace('{count}', String(items.length))}</p>
        </div>
        {items.length > 0 && (
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => void shareWatchlist()} className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-[#f5c518]/40 px-4 py-2 text-sm text-[#f5c518] hover:bg-[#f5c518]/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f5c518]">
              <Share2 size={14} aria-hidden="true" /> {t('share.watchlist')}
            </button>
            <button type="button" onClick={() => exportWatchlist('json')} className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-white/15 px-4 py-2 text-sm hover:bg-white/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f5c518]">
              <Download size={14} aria-hidden="true" /> JSON
            </button>
            <button type="button" onClick={() => exportWatchlist('csv')} className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-white/15 px-4 py-2 text-sm hover:bg-white/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f5c518]">
              <Download size={14} aria-hidden="true" /> CSV
            </button>
          </div>
        )}
      </div>

      {loading ? (
        <div className="mt-8"><MovieRailSkeleton count={4} /></div>
      ) : items.length === 0 ? (
        <div className="glass-panel mt-8 rounded-3xl p-10 text-center">
          <p className="text-lg text-white/80">{t('watchlist.empty')}</p>
          <p className="mt-2 text-white/50">{t('watchlist.emptyHelp')}</p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Link to="/" className="inline-flex min-h-11 items-center rounded-full bg-[#f5c518] px-6 py-3 font-semibold text-black">{t('watchlist.browse')}</Link>
            <Link to="/chat" className="inline-flex min-h-11 items-center rounded-full border border-white/20 px-6 py-3 hover:bg-white/10">{t('watchlist.aiPicks')}</Link>
          </div>
        </div>
      ) : (
        <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {items.map((item) => (
            <div key={item.title} className="space-y-2">
              <MovieCard
                title={item.title}
                poster={item.poster}
                rating={item.rating}
                showQuickSave
                onClick={() => openMovie(item.title)}
              />
              <div className="flex gap-2">
                <Link
                  to={`/movie/${encodeURIComponent(item.title)}`}
                  className="flex-1 rounded-xl border border-white/15 py-2 text-center text-sm hover:bg-white/5"
                >
                  {t('watchlist.details')}
                </Link>
                <button
                  type="button"
                  onClick={() => remove(item.title)}
                  className="flex-1 rounded-xl border border-red-400/30 py-2 text-sm text-red-300 hover:bg-red-500/10"
                >
                  {t('watchlist.removeMovie')}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <MovieModal
        movie={selected}
        loading={loadingModal || Boolean(selectedTitle && selectedRegion !== region)}
        onClose={closeMovieModal}
      />
    </div>
  )
}
