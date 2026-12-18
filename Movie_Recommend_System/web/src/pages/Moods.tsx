import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Heart, Sparkles, Zap, Ghost, Brain, Trophy, Clock, Coffee } from 'lucide-react'
import { fetchMoodRecommend, fetchMoods } from '../lib/api'
import type { MovieSummary } from '../lib/api'
import { MovieCard } from '../components/MovieCard'
import { MovieRailSkeleton } from '../components/LoadingSkeleton'
import { useI18n } from '../lib/useI18n'
import type { MessageKey } from '../lib/i18n'

const ICONS: Record<string, typeof Heart> = {
  happy: Sparkles,
  romantic: Heart,
  thrilling: Zap,
  scared: Ghost,
  'mind-bending': Brain,
  inspiring: Trophy,
  nostalgic: Clock,
  cozy: Coffee,
}

export function Moods() {
  const { t } = useI18n()
  const [moods, setMoods] = useState<{ id: string; label: string; query: string }[]>([])
  const [active, setActive] = useState<string | null>(null)
  const [movies, setMovies] = useState<MovieSummary[]>([])
  const [loading, setLoading] = useState(false)
  const [moodsLoading, setMoodsLoading] = useState(true)
  const [requestFailed, setRequestFailed] = useState(false)
  const [moodsFailed, setMoodsFailed] = useState(false)
  const [moodsRetryKey, setMoodsRetryKey] = useState(0)

  useEffect(() => {
    document.title = `${t('moods.title')} — Cinemate`
    let current = true
    fetchMoods()
      .then((data) => { if (current) setMoods(data) })
      .catch(() => { if (current) setMoodsFailed(true) })
      .finally(() => { if (current) setMoodsLoading(false) })
    return () => { current = false }
  }, [t, moodsRetryKey])

  async function pickMood(id: string) {
    setActive(id)
    setLoading(true)
    setRequestFailed(false)
    try {
      const data = await fetchMoodRecommend(id)
      setMovies(data.recommended_movies as MovieSummary[])
    } catch {
      setMovies([])
      setRequestFailed(true)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 md:px-6">
      <h1 className="text-4xl font-bold">{t('moods.title')}</h1>
      <p className="mt-2 max-w-2xl text-white/60">{t('moods.subtitle')}</p>

      {moodsLoading ? (
        <div role="status" aria-live="polite" className="mt-8 text-white/60">{t('genres.loading')}</div>
      ) : moodsFailed ? (
        <div role="alert" className="mt-8 flex flex-col items-start gap-4 rounded-2xl border border-amber-300/20 bg-amber-300/5 p-5 text-sm text-white/75 sm:flex-row sm:items-center sm:justify-between">
          <p>{t('moods.error')}</p>
          <button type="button" onClick={() => { setMoodsFailed(false); setMoodsLoading(true); setMoodsRetryKey((key) => key + 1) }} className="min-h-11 rounded-full border border-white/15 px-4 font-semibold hover:bg-white/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f5c518]">
            {t('common.retry')}
          </button>
        </div>
      ) : <div className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {moods.map((mood) => {
          const Icon = ICONS[mood.id] || Sparkles
          const selected = active === mood.id
          const moodLabel = t(`mood.${mood.id}` as MessageKey)
          return (
            <button
              key={mood.id}
              type="button"
              onClick={() => void pickMood(mood.id)}
              aria-pressed={selected}
              disabled={loading}
              className={`glass-panel rounded-2xl p-5 text-left transition ${
                selected ? 'border-[#f5c518]/50 ring-1 ring-[#f5c518]/30' : 'hover:border-white/20'
              }`}
            >
              <Icon className={`mb-3 ${selected ? 'text-[#f5c518]' : 'text-white/50'}`} size={24} aria-hidden="true" />
              <p className="font-semibold">{moodLabel.startsWith('mood.') ? mood.label : moodLabel}</p>
              <p className="mt-1 line-clamp-2 text-xs text-white/40">{mood.query}</p>
            </button>
          )
        })}
      </div>}

      {loading ? (
        <div className="mt-10"><MovieRailSkeleton count={4} /></div>
      ) : movies.length > 0 ? (
        <section className="mt-10">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-2xl font-bold">{t('moods.picks')}</h2>
            <Link
              to={`/chat?q=${encodeURIComponent(moods.find((m) => m.id === active)?.query || '')}`}
              className="text-sm text-[#f5c518] hover:underline"
            >
              {t('moods.refine')} →
            </Link>
          </div>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {movies.map((movie) => (
              <MovieCard
                key={movie.title}
                title={movie.title}
                poster={movie.poster}
                subtitle={movie.genre}
                rating={movie.imdb_rating ?? (movie as { total_rating?: number }).total_rating}
                explanation={movie.explanation}
                showQuickSave
                to={`/movie/${encodeURIComponent(movie.title)}`}
              />
            ))}
          </div>
        </section>
      ) : active ? (
        requestFailed ? (
          <div role="alert" className="mt-10 flex flex-col items-center gap-4 text-center text-white/60">
            <p>{t('moods.error')}</p>
            <button type="button" onClick={() => void pickMood(active)} className="min-h-11 rounded-full border border-white/15 px-5 font-semibold hover:bg-white/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f5c518]">
              {t('common.retry')}
            </button>
          </div>
        ) : <p className="mt-10 text-center text-white/50">{t('moods.noPicks')}</p>
      ) : null}
    </div>
  )
}
