import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Film, Play, Star, ExternalLink } from 'lucide-react'
import { fetchMovieDetails, fetchMovieExplain, fetchSimilar, trackEvent } from '../lib/api'
import type { MovieDetails } from '../lib/api'
import { SaveWatchlistButton } from '../components/SaveWatchlistButton'
import { MovieCard } from '../components/MovieCard'
import { StarRating } from '../components/StarRating'
import { ScoreBreakdown } from '../components/ScoreBreakdown'
import { addRecentView } from '../lib/history'
import { useI18n } from '../lib/useI18n'
import type { MessageKey } from '../lib/i18n'
import { useWatchRegion } from '../lib/region'

export function MovieDetail() {
  const { t } = useI18n()
  const region = useWatchRegion()
  const { title = '' } = useParams()
  const decoded = decodeURIComponent(title)
  const [movie, setMovie] = useState<MovieDetails | null>(null)
  const [similar, setSimilar] = useState<{ title: string; score: number; poster?: string; imdb_rating?: number }[]>([])
  const [explain, setExplain] = useState<{ breakdown: Record<string, number>; hybrid_score: number | null; explanation: string } | null>(null)
  const [loadedTitle, setLoadedTitle] = useState<string | null>(null)
  const [loadedRegion, setLoadedRegion] = useState<string | null>(null)
  const loading = loadedTitle !== decoded || loadedRegion !== region

  useEffect(() => {
    document.title = `${decoded} — Cinemate`
    let active = true
    Promise.all([fetchMovieDetails(decoded, region), fetchSimilar(decoded), fetchMovieExplain(decoded).catch(() => null)])
      .then(([details, sim, exp]) => {
        if (!active) return
        setMovie(details)
        setSimilar(sim)
        setExplain(exp)
        addRecentView(details.title)
        trackEvent('view', details.title)
      })
      .catch(() => { if (active) setMovie(null) })
      .finally(() => {
        if (active) {
          setLoadedTitle(decoded)
          setLoadedRegion(region)
        }
      })
    return () => { active = false }
  }, [decoded, region])

  if (loading) return <div role="status" aria-live="polite" className="flex min-h-[45vh] items-center justify-center text-white/60">{t('detail.loading')}</div>
  if (!movie) return (
    <div role="alert" className="mx-auto max-w-xl px-4 py-20 text-center">
      <p className="text-lg">{t('detail.notFound')}</p>
      <Link to="/search" className="mt-4 inline-flex min-h-11 items-center rounded-full bg-[#f5c518] px-5 py-2 font-semibold text-black">{t('detail.backToSearch')}</Link>
    </div>
  )

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 md:px-6">
      <div className="glass-panel grid items-start gap-6 rounded-[2rem] p-4 sm:p-7 lg:grid-cols-[minmax(15rem,20rem)_1fr] lg:gap-9">
        {movie.poster ? (
          <img src={movie.poster} alt={movie.title} className="mx-auto aspect-[2/3] w-full max-w-sm rounded-2xl object-cover lg:mx-0" />
        ) : (
          <div className="mx-auto flex aspect-[2/3] w-full max-w-sm flex-col items-center justify-center gap-4 rounded-2xl bg-gradient-to-br from-[#f5c518]/15 to-violet-500/10 text-white/50 lg:mx-0">
            <Film size={42} aria-hidden="true" />
            <span>{movie.title}</span>
          </div>
        )}
        <div className="space-y-4">
          <h1 className="text-4xl font-bold">{movie.title}</h1>
          <p className="text-sm leading-7 text-white/70">{movie.overview || t('movie.noOverview')}</p>
          <div className="grid gap-3 rounded-2xl border border-white/10 bg-white/[0.035] p-4 text-sm sm:grid-cols-2">
            <p><span className="block text-xs font-semibold uppercase tracking-wide text-white/50">{t('movie.genre')}</span><span className="mt-1 block">{movie.genre || '—'}</span></p>
            <p><span className="block text-xs font-semibold uppercase tracking-wide text-white/50">{t('movie.director')}</span><span className="mt-1 block">{movie.director || '—'}</span></p>
            <p><span className="block text-xs font-semibold uppercase tracking-wide text-white/50">{t('movie.cast')}</span><span className="mt-1 block">{movie.actors || '—'}</span></p>
            <p><span className="block text-xs font-semibold uppercase tracking-wide text-white/50">{t('movie.runtime')}</span><span className="mt-1 block">{movie.runtime ? `${movie.runtime} ${t('movie.minutes')}` : '—'}</span></p>
          </div>
          {typeof movie.ratingIMDB === 'number' && movie.ratingIMDB > 0 ? (
            <span className="inline-flex min-h-10 items-center gap-1.5 rounded-full bg-[#f5c518]/10 px-3 text-sm font-semibold text-[#f5c518]"><Star size={14} fill="currentColor" aria-hidden="true" /> IMDb {movie.ratingIMDB.toFixed(1)}</span>
          ) : <span className="text-sm text-white/55">{t('movie.imdbUnavailable')}</span>}
          <StarRating title={movie.title} />
          <div className="flex flex-wrap gap-3 border-t border-white/10 pt-5">
            <SaveWatchlistButton title={movie.title} />
            {movie.trailer && (
              <a href={movie.trailer} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-2 rounded-full bg-[#f5c518] px-5 py-3 font-semibold text-black focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white">
                <Play size={16} aria-hidden="true" /> {t('detail.trailer')}
              </a>
            )}
            {movie.affiliate_search && (
              <a href={movie.affiliate_search} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-2 rounded-full border border-[#f5c518]/40 px-5 py-3 text-[#f5c518] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f5c518]">
                <ExternalLink size={16} aria-hidden="true" /> {t('detail.whereToWatch')}
              </a>
            )}
          </div>
          {movie.watch_providers && movie.watch_providers.length > 0 && (
            <div>
              <h3 className="mb-2 font-semibold">{t('detail.providers')} ({movie.watch_region || region})</h3>
              <div className="flex flex-wrap gap-3">
                {movie.watch_providers.map((p) => (
                  <div key={`${p.name}-${p.type}`} className="flex items-center gap-2 rounded-xl bg-white/5 px-3 py-2 text-sm">
                    {p.logo && <img src={p.logo} alt={p.name} className="h-6 w-6 rounded" />}
                    {p.name} <span className="text-white/40">({t(`provider.${p.type}` as MessageKey)})</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {explain?.breakdown && Object.keys(explain.breakdown).length > 0 && (
        <section className="mt-12">
          <ScoreBreakdown breakdown={explain.breakdown} score={explain.hybrid_score} />
          {explain.explanation && <p className="mt-3 text-sm text-white/50">{explain.explanation}</p>}
        </section>
      )}

      {similar.length > 0 && (
        <section className="mt-12">
          <h2 className="mb-4 text-2xl font-bold">{t('detail.similar')}</h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {similar.slice(0, 4).map((s) => (
              <MovieCard
                key={s.title}
                title={s.title}
                poster={s.poster}
                rating={s.imdb_rating}
                subtitle={`${t('detail.similarity')} ${s.score.toFixed(2)}`}
                showQuickSave
                to={`/movie/${encodeURIComponent(s.title)}`}
              />
            ))}
          </div>
        </section>
      )}
    </div>
  )
}
