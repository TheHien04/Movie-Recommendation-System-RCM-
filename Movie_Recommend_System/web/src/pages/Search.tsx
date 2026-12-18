import { useCallback, useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Filter, Search as SearchIcon, Sparkles } from 'lucide-react'
import { fetchAdvancedSearch, fetchSearch, trackEvent } from '../lib/api'
import type { MovieSummary } from '../lib/api'
import { MovieCard } from '../components/MovieCard'
import { useI18n } from '../lib/useI18n'

const GENRES = ['Action', 'Comedy', 'Drama', 'Horror', 'Romance', 'Sci-Fi', 'Thriller', 'Animation']

export function Search() {
  const { t } = useI18n()
  const [params, setParams] = useSearchParams()
  const queryRef = useRef<HTMLInputElement>(null)
  const genreRef = useRef<HTMLSelectElement>(null)
  const minRatingRef = useRef<HTMLInputElement>(null)
  const yearFromRef = useRef<HTMLInputElement>(null)
  const yearToRef = useRef<HTMLInputElement>(null)
  const requestIdRef = useRef(0)
  const [showFilters, setShowFilters] = useState(false)
  const [results, setResults] = useState<MovieSummary[]>([])
  const [loading, setLoading] = useState(false)
  const [searchFailed, setSearchFailed] = useState(false)

  const runSearch = useCallback(async () => {
    const requestId = ++requestIdRef.current
    const isCurrent = () => requestId === requestIdRef.current
    const query = params.get('q') || ''
    const g = params.get('genre') || ''
    const min = Number(params.get('min_rating') || 0)
    const yf = params.get('year_from') || ''
    const yt = params.get('year_to') || ''
    setLoading(true)
    setSearchFailed(false)
    try {
      const hasFilters = g || min > 0 || yf || yt
      if (hasFilters) {
        const nextResults = await fetchAdvancedSearch({
          q: query,
          genre: g || undefined,
          min_rating: min || undefined,
          year_from: yf ? Number(yf) : undefined,
          year_to: yt ? Number(yt) : undefined,
        })
        if (isCurrent()) setResults(nextResults)
      } else if (query) {
        const nextResults = await fetchSearch(query)
        if (isCurrent()) setResults(nextResults)
      } else {
        if (isCurrent()) setResults([])
      }
    } catch {
      if (isCurrent()) {
        setResults([])
        setSearchFailed(true)
      }
    } finally {
      if (isCurrent()) setLoading(false)
    }
  }, [params])

  useEffect(() => {
    document.title = `${t('search.title')} — Cinemate`
    let active = true
    void Promise.resolve().then(() => {
      if (active) void runSearch()
    })
    return () => {
      active = false
      requestIdRef.current += 1
    }
  }, [params, runSearch, t])

  function onSubmit(e: FormEvent) {
    e.preventDefault()
    const query = queryRef.current?.value.trim() || ''
    const genre = genreRef.current?.value || ''
    const minRating = Number(minRatingRef.current?.value || 0)
    const yearFrom = yearFromRef.current?.value || ''
    const yearTo = yearToRef.current?.value || ''
    const next = new URLSearchParams()
    if (query) next.set('q', query)
    if (genre) next.set('genre', genre)
    if (minRating > 0) next.set('min_rating', String(minRating))
    if (yearFrom) next.set('year_from', yearFrom)
    if (yearTo) next.set('year_to', yearTo)
    setParams(next)
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 md:px-6">
      <h1 className="text-4xl font-bold">{t('search.title')}</h1>
      <p className="mt-2 text-white/60">{t('search.subtitle')}</p>

      <form onSubmit={onSubmit} className="glass-panel mt-8 space-y-4 rounded-2xl p-4">
        <div className="flex flex-col gap-3 sm:flex-row">
          <div className="relative min-w-0 flex-1">
            <SearchIcon className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#f5c518]" aria-hidden="true" />
            <input
              key={params.get('q') || ''}
              ref={queryRef}
              type="search"
              defaultValue={params.get('q') || ''}
              placeholder={t('search.placeholder')}
              aria-label={t('search.placeholder')}
              className="min-h-11 w-full rounded-xl border border-white/10 bg-black/20 py-2 pl-10 pr-3 outline-none focus-visible:ring-2 focus-visible:ring-[#f5c518]"
            />
          </div>
          <div className="flex gap-2 sm:shrink-0">
            <button
              type="button"
              onClick={() => setShowFilters((v) => !v)}
              aria-expanded={showFilters}
              aria-controls={showFilters ? 'search-filters' : undefined}
              className={`inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl border px-4 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f5c518] sm:flex-none ${
                showFilters ? 'border-[#f5c518]/50 text-[#f5c518]' : 'border-white/15'
              }`}
            >
              <Filter size={14} aria-hidden="true" /> {t('search.filters')}
            </button>
            <button type="submit" className="min-h-11 flex-1 rounded-xl bg-[#f5c518] px-6 font-semibold text-black focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white sm:flex-none">{t('search.submit')}</button>
          </div>
        </div>

        {showFilters && (
          <div id="search-filters" className="grid gap-4 border-t border-white/10 pt-4 sm:grid-cols-2 lg:grid-cols-4">
            <label className="block text-sm">
              <span className="text-white/50">{t('search.genre')}</span>
              <select
                key={params.get('genre') || ''}
                ref={genreRef}
                defaultValue={params.get('genre') || ''}
                className="mt-1 w-full rounded-xl border border-white/10 bg-black/40 px-3 py-2"
              >
                <option value="">{t('search.any')}</option>
                {GENRES.map((g) => (
                  <option key={g} value={g.toLowerCase()}>{g}</option>
                ))}
              </select>
            </label>
            <label className="block text-sm">
              <span className="text-white/50">{t('search.minRating')}</span>
              <input
                key={params.get('min_rating') || ''}
                ref={minRatingRef}
                type="number"
                min={0}
                max={10}
                step={0.5}
                defaultValue={params.get('min_rating') || ''}
                className="mt-1 w-full rounded-xl border border-white/10 bg-black/40 px-3 py-2"
                placeholder="e.g. 7.5"
              />
            </label>
            <label className="block text-sm">
              <span className="text-white/50">{t('search.yearFrom')}</span>
              <input
                key={params.get('year_from') || ''}
                ref={yearFromRef}
                type="number"
                defaultValue={params.get('year_from') || ''}
                className="mt-1 w-full rounded-xl border border-white/10 bg-black/40 px-3 py-2"
                placeholder="e.g. 2010"
              />
            </label>
            <label className="block text-sm">
              <span className="text-white/50">{t('search.yearTo')}</span>
              <input
                key={params.get('year_to') || ''}
                ref={yearToRef}
                type="number"
                defaultValue={params.get('year_to') || ''}
                className="mt-1 w-full rounded-xl border border-white/10 bg-black/40 px-3 py-2"
                placeholder="e.g. 2024"
              />
            </label>
          </div>
        )}
      </form>

      {loading ? (
        <p role="status" aria-live="polite" className="mt-8 text-white/50">{t('search.searching')}</p>
      ) : searchFailed ? (
        <div role="alert" className="glass-panel mt-8 flex flex-col items-center gap-4 rounded-3xl p-10 text-center">
          <p className="text-lg">{t('search.error')}</p>
          <button type="button" onClick={() => void runSearch()} className="min-h-11 rounded-full border border-white/15 px-5 font-semibold hover:bg-white/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f5c518]">
            {t('common.retry')}
          </button>
        </div>
      ) : params.toString() && results.length === 0 ? (
        <div className="glass-panel mt-8 rounded-3xl p-10 text-center">
          <p className="text-lg text-white/80">{t('search.noResults')}</p>
          <p className="mt-2 text-white/50">{t('search.noResultsHint')}</p>
          <Link to="/chat" className="mt-5 inline-flex min-h-11 items-center gap-2 rounded-full bg-[#f5c518] px-5 py-2 font-semibold text-black">
            <Sparkles size={16} aria-hidden="true" /> {t('home.chat')}
          </Link>
        </div>
      ) : results.length ? (
        <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {results.map((movie) => (
            <MovieCard
              key={movie.title}
              title={movie.title}
              poster={movie.poster}
              subtitle={movie.genre}
              rating={movie.imdb_rating}
              showQuickSave
              to={`/movie/${encodeURIComponent(movie.title)}`}
              onClick={() => trackEvent('search_click', movie.title)}
            />
          ))}
        </div>
      ) : (
        <div className="glass-panel mt-8 rounded-3xl p-8 text-center sm:p-10">
          <div className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-[#f5c518]/12 text-[#f5c518]">
            <SearchIcon size={21} aria-hidden="true" />
          </div>
          <h2 className="mt-4 text-xl font-bold">{t('search.idleTitle')}</h2>
          <p className="mx-auto mt-2 max-w-lg text-sm text-white/60">{t('search.idleBody')}</p>
        </div>
      )}
    </div>
  )
}
