import { useEffect, useRef, useState } from 'react'
import { X, Star, Play, Film } from 'lucide-react'
import type { MovieDetails } from '../lib/api'
import type { MessageKey } from '../lib/i18n'
import { SaveWatchlistButton } from './SaveWatchlistButton'
import { useI18n } from '../lib/useI18n'

type Props = {
  movie: MovieDetails | null
  loading?: boolean
  onClose: () => void
}

export function MovieModal({ movie, loading = false, onClose }: Props) {
  const { t } = useI18n()
  const dialogRef = useRef<HTMLDivElement>(null)
  const closeButtonRef = useRef<HTMLButtonElement>(null)
  const onCloseRef = useRef(onClose)
  const [failedPoster, setFailedPoster] = useState('')
  const isOpen = Boolean(movie || loading)

  useEffect(() => {
    onCloseRef.current = onClose
  }, [onClose])

  useEffect(() => {
    if (!isOpen) return

    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    closeButtonRef.current?.focus()

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault()
        onCloseRef.current()
        return
      }
      if (event.key !== 'Tab') return

      const focusable = dialogRef.current?.querySelectorAll<HTMLElement>(
        'a[href], button:not([disabled]), input:not([disabled]), textarea:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])',
      )
      if (!focusable?.length) {
        event.preventDefault()
        dialogRef.current?.focus()
        return
      }

      const first = focusable[0]
      const last = focusable[focusable.length - 1]
      const active = document.activeElement
      if (event.shiftKey && (active === first || !dialogRef.current?.contains(active))) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && (active === last || !dialogRef.current?.contains(active))) {
        event.preventDefault()
        first.focus()
      }
    }

    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      document.body.style.overflow = previousOverflow
      previousFocus?.focus()
    }
  }, [isOpen])

  if (!isOpen) return null

  const title = loading ? t('movie.loading') : movie?.title || t('movie.loading')
  const showPoster = Boolean(movie?.poster) && failedPoster !== movie?.poster

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/75 p-3 backdrop-blur-sm sm:p-6"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="movie-dialog-title"
        aria-busy={loading}
        tabIndex={-1}
        className="glass-panel max-h-[min(90vh,56rem)] w-full max-w-5xl overflow-y-auto rounded-3xl p-4 shadow-2xl outline-none sm:p-7"
      >
        <div className="mb-5 flex items-start justify-between gap-4 border-b border-white/10 pb-4">
          <h2 id="movie-dialog-title" className="min-w-0 text-2xl font-bold sm:text-3xl">
            {title}
          </h2>
          <button
            ref={closeButtonRef}
            type="button"
            onClick={onClose}
            aria-label={t('movie.close')}
            className="grid h-11 w-11 shrink-0 place-items-center rounded-full border border-white/10 bg-white/5 transition hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f5c518]"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        {loading ? (
          <div role="status" aria-live="polite" className="flex min-h-64 flex-col items-center justify-center gap-4 text-center text-white/60">
            <div className="h-10 w-10 animate-spin rounded-full border-2 border-[#f5c518]/25 border-t-[#f5c518]" aria-hidden="true" />
            <p>{t('movie.loading')}</p>
          </div>
        ) : movie ? (
          <div className="grid items-start gap-6 md:grid-cols-[minmax(12rem,17rem)_1fr] md:gap-8">
            <div className="mx-auto w-full max-w-xs overflow-hidden rounded-2xl bg-gradient-to-br from-[#f5c518]/15 to-violet-500/10 md:mx-0 md:max-w-none">
              {showPoster ? (
                <img
                  src={movie.poster}
                  alt={movie.title}
                  onError={() => setFailedPoster(movie.poster || '')}
                  className="aspect-[2/3] w-full object-cover"
                />
              ) : (
                <div className="flex aspect-[2/3] flex-col items-center justify-center gap-4 p-6 text-center text-white/55">
                  <Film size={42} aria-hidden="true" />
                  <span>{movie.title}</span>
                </div>
              )}
            </div>

            <div className="space-y-5">
              <p className="text-sm leading-7 text-white/70">{movie.overview || t('movie.noOverview')}</p>

              <dl className="grid gap-4 rounded-2xl border border-white/10 bg-white/[0.035] p-4 text-sm sm:grid-cols-2">
                <div>
                  <dt className="text-xs font-semibold uppercase tracking-wide text-white/50">{t('movie.genre')}</dt>
                  <dd className="mt-1">{movie.genre || '—'}</dd>
                </div>
                <div>
                  <dt className="text-xs font-semibold uppercase tracking-wide text-white/50">{t('movie.director')}</dt>
                  <dd className="mt-1">{movie.director || '—'}</dd>
                </div>
                <div>
                  <dt className="text-xs font-semibold uppercase tracking-wide text-white/50">{t('movie.cast')}</dt>
                  <dd className="mt-1">{movie.actors || '—'}</dd>
                </div>
                <div>
                  <dt className="text-xs font-semibold uppercase tracking-wide text-white/50">{t('movie.runtime')}</dt>
                  <dd className="mt-1">{movie.runtime ? `${movie.runtime} ${t('movie.minutes')}` : '—'}</dd>
                </div>
              </dl>

              <div className="flex flex-wrap gap-2">
                {typeof movie.ratingIMDB === 'number' && movie.ratingIMDB > 0 ? (
                  <span className="inline-flex min-h-10 items-center gap-1.5 rounded-full bg-[#f5c518]/10 px-3 text-sm font-semibold text-[#f5c518]">
                    <Star size={14} fill="currentColor" aria-hidden="true" /> IMDb {movie.ratingIMDB.toFixed(1)}
                  </span>
                ) : <span className="inline-flex min-h-10 items-center rounded-full bg-white/5 px-3 text-sm text-white/55">{t('movie.imdbUnavailable')}</span>}
                {typeof movie.ratingRotten === 'number' && movie.ratingRotten > 0 ? (
                  <span className="inline-flex min-h-10 items-center rounded-full bg-white/5 px-3 text-sm">Rotten Tomatoes {movie.ratingRotten.toFixed(0)}%</span>
                ) : <span className="inline-flex min-h-10 items-center rounded-full bg-white/5 px-3 text-sm text-white/55">{t('movie.rottenUnavailable')}</span>}
                {typeof movie.ratingTMDB === 'number' && movie.ratingTMDB > 0 ? (
                  <span className="inline-flex min-h-10 items-center rounded-full bg-white/5 px-3 text-sm">TMDB {movie.ratingTMDB.toFixed(1)}</span>
                ) : <span className="inline-flex min-h-10 items-center rounded-full bg-white/5 px-3 text-sm text-white/55">{t('movie.tmdbUnavailable')}</span>}
              </div>

              {movie.watch_providers && movie.watch_providers.length > 0 && (
                <section aria-label={t('detail.providers')}>
                  <h3 className="mb-2 font-semibold">{t('detail.providers')} ({movie.watch_region || 'VN'})</h3>
                  <div className="flex flex-wrap gap-2">
                    {movie.watch_providers.map((provider) => (
                      <div key={`${provider.name}-${provider.type}`} className="flex items-center gap-2 rounded-xl bg-white/5 px-3 py-2 text-sm">
                        {provider.logo && <img src={provider.logo} alt="" className="h-6 w-6 rounded" />}
                        {provider.name} <span className="text-white/40">({t(`provider.${provider.type}` as MessageKey)})</span>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              <div className="flex flex-wrap gap-3 border-t border-white/10 pt-5">
                <SaveWatchlistButton title={movie.title} />
                {movie.trailer && (
                  <a
                    href={movie.trailer}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-11 items-center gap-2 rounded-full bg-[#f5c518] px-5 py-3 font-semibold text-black transition hover:bg-[#ffda48] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                  >
                    <Play size={16} aria-hidden="true" /> {t('movie.watchTrailer')}
                  </a>
                )}
              </div>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  )
}
