import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowRight,
  Bookmark,
  CircleAlert,
  Clapperboard,
  Clock,
  Compass,
  Heart,
  Search,
  RotateCw,
  Sparkles,
  TrendingUp,
  UserCircle,
  UsersRound,
} from 'lucide-react'
import { fetchMoviesBatch, fetchRandomMovies, fetchTrending, fetchPersonalized, trackEvent } from '../lib/api'
import type { MovieSummary } from '../lib/api'
import { MovieCard } from '../components/MovieCard'
import { MovieRailSkeleton } from '../components/LoadingSkeleton'
import { StudioLogoRail } from '../components/StudioLogoRail'
import { getRecentViews } from '../lib/history'
import { useI18n } from '../lib/useI18n'

async function loadShelf<T>(request: () => Promise<T>, fallback: T) {
  try {
    return { value: await request(), failed: false }
  } catch {
    return { value: fallback, failed: true }
  }
}

export function Home() {
  const { locale, t } = useI18n()
  const [featured, setFeatured] = useState<MovieSummary[]>([])
  const [trending, setTrending] = useState<MovieSummary[]>([])
  const [personalized, setPersonalized] = useState<MovieSummary[]>([])
  const [recent, setRecent] = useState<MovieSummary[]>([])
  const [loading, setLoading] = useState(true)
  const [loadFailed, setLoadFailed] = useState(false)
  const [refreshKey, setRefreshKey] = useState(0)

  const prompts = locale === 'vi'
    ? [
        'Phim nhẹ nhàng để thư giãn tối nay',
        'Phim phiêu lưu thật cuốn',
        'Một bộ phim tình cảm đáng nhớ',
        'Phim gia đình vui vẻ cuối tuần',
      ]
    : [
        'A gentle film to unwind with tonight',
        'A thrilling adventure to get lost in',
        'A heartfelt story worth remembering',
        'A joyful movie for family night',
      ]

  useEffect(() => {
    document.title = locale === 'vi'
      ? 'Cinemate — Tìm phim hay cho tối nay'
      : 'Cinemate — Find a film for tonight'
  }, [locale])

  useEffect(() => {
    let active = true
    const recentTitles = getRecentViews().slice(0, 8)
    Promise.all([
      loadShelf(fetchRandomMovies, [] as MovieSummary[]),
      loadShelf(fetchTrending, [] as MovieSummary[]),
      loadShelf(fetchPersonalized, [] as MovieSummary[]),
      recentTitles.length
        ? loadShelf(() => fetchMoviesBatch(recentTitles), [] as MovieSummary[])
        : Promise.resolve({ value: [] as MovieSummary[], failed: false }),
    ]).then(([f, tr, p, r]) => {
      if (!active) return
      setFeatured(f.value)
      setTrending(tr.value)
      setPersonalized(p.value)
      setRecent(r.value)
      setLoadFailed(f.failed && tr.failed && p.failed)
    }).finally(() => {
      if (active) setLoading(false)
    })

    const onHistory = () => {
      const titles = getRecentViews().slice(0, 8)
      if (!titles.length) {
        setRecent([])
        return
      }
      fetchMoviesBatch(titles)
        .then((movies) => { if (active) setRecent(movies) })
        .catch(() => { if (active) setRecent([]) })
    }
    window.addEventListener('cinemate:history', onHistory)
    return () => {
      active = false
      window.removeEventListener('cinemate:history', onHistory)
    }
  }, [refreshKey])

  const shortcuts = [
    {
      icon: Search,
      label: t('home.feature.search'),
      description: t('home.feature.searchDesc'),
      to: '/search',
      className: 'home-shortcut home-shortcut-gold',
    },
    {
      icon: Compass,
      label: t('home.feature.genres'),
      description: t('home.feature.genresDesc'),
      to: '/genres',
      className: 'home-shortcut home-shortcut-violet',
    },
    {
      icon: Bookmark,
      label: t('home.feature.saved'),
      description: t('home.feature.savedDesc'),
      to: '/watchlist',
      className: 'home-shortcut home-shortcut-coral',
    },
    {
      icon: Heart,
      label: t('home.feature.variety'),
      description: t('home.feature.varietyDesc'),
      to: '/moods',
      className: 'home-shortcut home-shortcut-teal',
    },
  ]

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 md:px-6 md:py-10">
      <section className="cinemate-hero glass-panel relative overflow-hidden rounded-[2rem] px-5 py-7 sm:px-8 sm:py-9 lg:px-12 lg:py-10">
        <div className="cinemate-hero-glow" aria-hidden="true" />
        <div className="cinemate-hero-grid relative grid items-center gap-4 lg:grid-cols-[1.04fr_0.96fr] lg:gap-5">
          <div className="relative z-10 space-y-5 sm:space-y-6">
            <p className="home-eyebrow inline-flex items-center gap-2 rounded-full border border-[#f5c518]/25 bg-[#f5c518]/10 px-4 py-2 text-xs font-bold tracking-wide text-[#f5c518] sm:text-sm">
              <Sparkles size={15} aria-hidden="true" />
              {t('home.badge')}
            </p>
            <h1 className="cinemate-hero-title max-w-2xl text-balance text-4xl font-extrabold leading-[1.02] tracking-tight text-gradient sm:text-5xl lg:text-[3.65rem]">
              {t('home.title')}
            </h1>
            <p className="max-w-xl text-base leading-7 text-white/75 sm:text-lg sm:leading-8">
              {t('home.subtitle')}
            </p>
            <div className="flex flex-wrap gap-3 pt-1">
              <Link to="/chat" className="home-primary-cta inline-flex min-h-12 items-center gap-2 rounded-full bg-[#f5c518] px-6 py-3 font-bold text-[#211b0a] shadow-[0_8px_28px_rgba(245,197,24,0.22)] transition duration-200 hover:-translate-y-0.5 hover:bg-[#ffda48] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-[#13131a] motion-reduce:transform-none motion-reduce:transition-none">
                <Sparkles size={18} aria-hidden="true" /> {t('home.chat')}
              </Link>
              <Link to="/moods" className="inline-flex min-h-12 items-center gap-2 rounded-full border border-white/20 px-5 py-3 font-semibold text-white/90 transition duration-200 hover:border-white/35 hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f5c518] motion-reduce:transition-none">
                <Heart size={17} aria-hidden="true" /> {t('home.moods')}
              </Link>
              <Link to="/movie-night" className="inline-flex min-h-12 items-center gap-2 rounded-full border border-violet-300/30 bg-violet-300/10 px-5 py-3 font-semibold text-violet-100 transition duration-200 hover:border-violet-200/50 hover:bg-violet-300/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-200 motion-reduce:transition-none">
                <UsersRound size={17} aria-hidden="true" /> {t('home.movieNight')}
              </Link>
              <Link to="/search" className="inline-flex min-h-12 items-center gap-2 rounded-full px-4 py-3 font-semibold text-white/75 transition duration-200 hover:bg-white/5 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f5c518] motion-reduce:transition-none">
                {t('home.explore')} <ArrowRight size={16} aria-hidden="true" />
              </Link>
            </div>
          </div>

          <figure className="cinemate-hero-art relative mx-auto flex w-full max-w-[34rem] items-center justify-center" aria-labelledby="movie-pals-caption">
            <div className="cinemate-art-halo cinemate-art-halo-one" aria-hidden="true" />
            <div className="cinemate-art-halo cinemate-art-halo-two" aria-hidden="true" />
            <div className="cinemate-hero-visual">
              <img
                src="/images/cinemate-movie-friends.png"
                alt={t('home.artAlt')}
                width={1100}
                height={825}
                fetchPriority="high"
                className="cinemate-movie-friends"
              />
              <div className="cinemate-movie-card-illustration" aria-hidden="true">
                <div className="cinemate-movie-card-topline">
                  <span className="cinemate-movie-card-dot" />
                  <span className="cinemate-movie-card-dot" />
                  <span className="cinemate-movie-card-dot" />
                  <span className="cinemate-movie-card-brand">Cinemate</span>
                </div>
                <div className="cinemate-movie-card-stage">
                  <Clapperboard className="cinemate-movie-card-clapper" size={48} strokeWidth={1.35} />
                  <Sparkles className="cinemate-movie-card-star" size={15} aria-hidden="true" />
                </div>
                <div className="cinemate-movie-card-copy">
                  <span>{t('home.movieCard.eyebrow')}</span>
                  <strong>{t('home.movieCard.title')}</strong>
                </div>
              </div>
            </div>
            <figcaption id="movie-pals-caption" className="cinemate-mascot-caption">
              <span className="cinemate-mascot-caption-icon"><Sparkles size={15} aria-hidden="true" /></span>
              <span>
                <strong>{t('home.artLabel')}</strong>
                <span>{t('home.artSub')}</span>
              </span>
            </figcaption>
          </figure>
        </div>
      </section>

      <section aria-label={locale === 'vi' ? 'Khám phá Cinemate' : 'Explore Cinemate'} className="mt-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {shortcuts.map(({ icon: Icon, label, description, to, className }) => (
          <Link key={to} to={to} className={className}>
            <span className="home-shortcut-icon"><Icon size={19} aria-hidden="true" /></span>
            <span className="home-shortcut-copy">
              <strong>{label}</strong>
              <small>{description}</small>
            </span>
            <ArrowRight size={16} className="home-shortcut-arrow" aria-hidden="true" />
          </Link>
        ))}
      </section>

      <StudioLogoRail />

      {loadFailed && !loading && (
        <div role="alert" className="glass-panel mt-8 flex flex-col gap-4 rounded-2xl border border-amber-300/20 p-5 sm:flex-row sm:items-center sm:justify-between">
          <p className="flex items-start gap-3 text-sm text-white/75">
            <CircleAlert className="mt-0.5 shrink-0 text-amber-300" size={18} aria-hidden="true" />
            {t('home.loadFailed')}
          </p>
          <button
            type="button"
            onClick={() => {
              setLoading(true)
              setLoadFailed(false)
              setRefreshKey((current) => current + 1)
            }}
            className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-full border border-white/15 px-4 py-2 text-sm font-semibold transition hover:border-[#f5c518]/40 hover:bg-[#f5c518]/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f5c518]"
          >
            <RotateCw size={15} aria-hidden="true" /> {t('common.retry')}
          </button>
        </div>
      )}

      {loading ? (
        <div className="mt-12 space-y-12">
          <MovieRailSkeleton />
          <MovieRailSkeleton />
        </div>
      ) : (
        <>
          {recent.length > 0 && (
            <MovieRail icon={Clock} title={t('home.recent')} subtitle={t('home.recentSub')} movies={recent} />
          )}
          <MovieRail icon={TrendingUp} title={t('home.trending')} subtitle={t('home.trendingSub')} movies={trending} />
          <MovieRail icon={UserCircle} title={t('home.forYou')} subtitle={t('home.forYouSub')} movies={personalized} />
          <MovieRail title={t('home.featured')} subtitle={t('home.featuredSub')} movies={featured} />
        </>
      )}

      <section className="mt-14">
        <div className="mb-4 flex items-end justify-between gap-4">
          <div>
            <p className="home-section-eyebrow">{t('home.promptsEyebrow')}</p>
            <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">{t('home.prompts')}</h2>
          </div>
          <Link to="/chat" className="hidden items-center gap-1 text-sm font-semibold text-[#f5c518] hover:text-[#ffdf62] sm:inline-flex">
            {t('home.chat')} <ArrowRight size={16} aria-hidden="true" />
          </Link>
        </div>
        <div className="grid gap-3 md:grid-cols-2">
          {prompts.map((prompt, index) => (
            <Link
              key={prompt}
              to={`/chat?q=${encodeURIComponent(prompt)}`}
              className={`home-prompt-card home-prompt-card-${index + 1}`}
            >
              <span className="home-prompt-sparkle"><Sparkles size={16} aria-hidden="true" /></span>
              <span>{prompt}</span>
              <ArrowRight size={17} className="home-prompt-arrow" aria-hidden="true" />
            </Link>
          ))}
        </div>
      </section>
    </div>
  )
}

function MovieRail({ title, subtitle, movies, icon: Icon }: { title: string; subtitle: string; movies: MovieSummary[]; icon?: typeof TrendingUp }) {
  if (!movies.length) return null
  return (
    <section className="mt-12">
      <div className="mb-4 flex items-center gap-2">
        {Icon && <Icon className="text-[#f5c518]" size={20} aria-hidden="true" />}
        <div>
          <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">{title}</h2>
          <p className="mt-1 text-sm text-white/60">{subtitle}</p>
        </div>
      </div>
      <div className="home-movie-grid">
        {movies.map((movie) => (
          <MovieCard
            key={movie.title}
            title={movie.title}
            poster={movie.poster}
            subtitle={movie.description || movie.genre}
            rating={movie.imdb_rating}
            explanation={movie.explanation}
            showQuickSave
            to={`/movie/${encodeURIComponent(movie.title)}`}
            onClick={() => trackEvent('click', movie.title)}
          />
        ))}
      </div>
    </section>
  )
}
