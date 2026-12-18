import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowRight,
  Bookmark,
  Clapperboard,
  Compass,
  Film,
  Heart,
  MessageCircle,
  Sparkles,
  Star,
  UserRound,
  UsersRound,
} from 'lucide-react'
import { fetchPersonalized, fetchProfile, fetchTrending, login, logout as logoutApi, register } from '../lib/api'
import type { MovieSummary } from '../lib/api'
import { clearAuth, getUser, setAuth } from '../lib/auth'
import { getAllLocalRatings, subscribeRatings, syncRatingsFromCloud } from '../lib/ratings'
import { getWatchlist, mergeWatchlistFromCloud, subscribeWatchlist } from '../lib/watchlist'
import { toast } from '../lib/toast'
import { useI18n } from '../lib/useI18n'
import { MovieCard } from '../components/MovieCard'

type ProfileStats = { watchlist: number; chat_messages: number; ratings: number }

function readLocalCounts() {
  return { watchlist: getWatchlist().length, ratings: Object.keys(getAllLocalRatings()).length }
}

export function Profile() {
  const { t } = useI18n()
  const [user, setUser] = useState(getUser())
  const [stats, setStats] = useState<ProfileStats | null>(null)
  const [localCounts, setLocalCounts] = useState(readLocalCounts)
  const [recommendations, setRecommendations] = useState<MovieSummary[]>([])
  const [recommendationsPersonalized, setRecommendationsPersonalized] = useState(false)
  const [recommendationsLoadedFor, setRecommendationsLoadedFor] = useState<number | null>(null)
  const [recommendationsRefresh, setRecommendationsRefresh] = useState(0)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [mode, setMode] = useState<'login' | 'register'>('login')
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    document.title = `${t('profile.title')} — Cinemate`
    if (!user) return
    let active = true
    const profileUserId = user.id
    fetchProfile()
      .then((data) => {
        if (!active) return
        setStats(data.stats)
      })
      .catch(() => { if (active) setStats(null) })

    async function loadRecommendations() {
      let picks: MovieSummary[] = []
      try {
        picks = await fetchPersonalized()
      } catch {
        // Fall back to the public trending shelf when personalized picks are unavailable.
      }

      if (!picks.length) {
        try {
          picks = await fetchTrending()
        } catch {
          picks = []
        }
      }

      if (active) {
        setRecommendations(picks)
        setRecommendationsPersonalized(picks.some((movie) => movie.personalized === true))
        setRecommendationsLoadedFor(profileUserId)
      }
    }

    void loadRecommendations()
    return () => { active = false }
  }, [user, t, recommendationsRefresh])

  useEffect(() => {
    const updateLocalCounts = () => setLocalCounts(readLocalCounts())
    const unsubscribeWatchlist = subscribeWatchlist(updateLocalCounts)
    const unsubscribeRatings = subscribeRatings(updateLocalCounts)
    return () => {
      unsubscribeWatchlist()
      unsubscribeRatings()
    }
  }, [])

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    setError('')
    setSubmitting(true)
    try {
      const authenticate = mode === 'login' ? login : register
      const data = await authenticate(email, password)
      setAuth(data.token, data.user)
      setUser(data.user)
      const merged = await mergeWatchlistFromCloud()
      await syncRatingsFromCloud().catch(() => undefined)
      toast(t('profile.welcome').replace('{count}', String(merged.length)))
    } catch {
      setError(t('profile.authError'))
    } finally {
      setSubmitting(false)
    }
  }

  async function logout() {
    try {
      await logoutApi()
    } catch {
      // Clear local state even when the network is offline.
    } finally {
      clearAuth()
      setUser(null)
      setStats(null)
      setRecommendations([])
      setRecommendationsLoadedFor(null)
    }
  }

  function refreshRecommendations() {
    if (!user) return
    setRecommendationsLoadedFor(null)
    setRecommendationsRefresh((count) => count + 1)
  }

  const watchlistCount = Math.max(stats?.watchlist ?? 0, localCounts.watchlist)
  const ratingsCount = Math.max(stats?.ratings ?? 0, localCounts.ratings)
  const chatCount = stats?.chat_messages ?? '—'
  const ratingGoal = 5
  const ratingsProgress = Math.min(ratingsCount, ratingGoal)
  const progressPercent = (ratingsProgress / ratingGoal) * 100
  const initials = user?.display_name.trim().charAt(0).toUpperCase() || ''
  const recommendationsLoading = Boolean(user && recommendationsLoadedFor !== user.id)

  return (
    <div className={user ? 'mx-auto max-w-7xl px-4 py-7 md:px-6 md:py-10' : 'mx-auto max-w-3xl px-4 py-10 md:px-6'}>
      {user ? (
        <div className="space-y-6">
          <section aria-labelledby="profile-heading" className="cinemate-hero glass-panel relative overflow-hidden rounded-[2rem] px-5 py-7 sm:px-8 sm:py-9 lg:px-12 lg:py-10">
            <div className="cinemate-hero-glow" aria-hidden="true" />
            <div className="cinemate-hero-grid relative grid items-center gap-4 lg:grid-cols-[1.04fr_0.96fr] lg:gap-5">
              <div className="relative z-10 space-y-5 sm:space-y-6">
                <p className="inline-flex items-center gap-2 rounded-full border border-[#f5c518]/25 bg-[#f5c518]/10 px-4 py-2 text-xs font-bold uppercase tracking-[0.12em] text-[#f5c518] sm:text-sm">
                  <Sparkles size={15} aria-hidden="true" /> {t('profile.dashboardEyebrow')}
                </p>
                <div className="flex items-center gap-4">
                  <div className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl border border-[#f5c518]/25 bg-[#f5c518]/15 text-xl font-extrabold text-[#f5c518] shadow-lg shadow-black/20 sm:h-16 sm:w-16 sm:text-2xl" aria-hidden="true">
                    {initials || <UserRound size={26} />}
                  </div>
                  <div className="min-w-0">
                    <h1 id="profile-heading" className="cinemate-hero-title text-3xl font-extrabold leading-tight text-gradient sm:text-4xl lg:text-5xl">
                      {t('profile.dashboardGreeting')}
                    </h1>
                    <p className="mt-1 truncate text-sm text-white/55 sm:text-base">
                      <span className="font-semibold text-white/75">{user.display_name}</span>
                      <span aria-hidden="true"> · </span>{user.email}
                    </p>
                  </div>
                </div>
                <p className="max-w-xl text-base leading-7 text-white/75 sm:text-lg sm:leading-8">{t('profile.dashboardSubtitle')}</p>
                <div className="flex flex-wrap gap-3 pt-1">
                  <Link to="/chat" className="inline-flex min-h-12 items-center gap-2 rounded-full bg-[#f5c518] px-5 py-3 font-bold text-[#211b0a] shadow-[0_8px_28px_rgba(245,197,24,0.2)] transition hover:-translate-y-0.5 hover:bg-[#ffda48] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white motion-reduce:transform-none motion-reduce:transition-none">
                    <MessageCircle size={18} aria-hidden="true" /> {t('profile.askCinemate')}
                  </Link>
                  <Link to="/watchlist" className="inline-flex min-h-12 items-center gap-2 rounded-full border border-white/20 px-5 py-3 font-semibold text-white/90 transition hover:border-white/35 hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f5c518] motion-reduce:transition-none">
                    <Bookmark size={17} aria-hidden="true" /> {t('watchlist.title')}
                  </Link>
                </div>
              </div>

              <figure className="cinemate-hero-art relative mx-auto flex w-full max-w-[34rem] items-center justify-center" aria-labelledby="profile-movie-pals-caption">
                <div className="cinemate-art-halo cinemate-art-halo-one" aria-hidden="true" />
                <div className="cinemate-art-halo cinemate-art-halo-two" aria-hidden="true" />
                <div className="cinemate-hero-visual">
                  <img src="/images/cinemate-movie-friends.png" alt={t('home.artAlt')} width={1100} height={825} loading="lazy" className="cinemate-movie-friends" />
                  <div className="cinemate-movie-card-illustration" aria-hidden="true">
                    <div className="cinemate-movie-card-topline">
                      <span className="cinemate-movie-card-dot" /><span className="cinemate-movie-card-dot" /><span className="cinemate-movie-card-dot" />
                      <span className="cinemate-movie-card-brand">Cinemate</span>
                    </div>
                    <div className="cinemate-movie-card-stage"><Clapperboard className="cinemate-movie-card-clapper" size={48} strokeWidth={1.35} /><Sparkles className="cinemate-movie-card-star" size={15} aria-hidden="true" /></div>
                    <div className="cinemate-movie-card-copy"><span>{t('profile.movieNightCard')}</span><strong>{t('profile.movieNightTagline')}</strong></div>
                  </div>
                </div>
                <figcaption id="profile-movie-pals-caption" className="cinemate-mascot-caption">
                  <span className="cinemate-mascot-caption-icon"><Sparkles size={15} aria-hidden="true" /></span>
                  <span><strong>{t('home.artLabel')}</strong><span>{t('profile.mascotCaption')}</span></span>
                </figcaption>
              </figure>
            </div>
          </section>

          <section aria-label={t('profile.activityTitle')}>
            <dl className="grid gap-3 sm:grid-cols-3">
              <div className="glass-panel flex items-center gap-4 rounded-2xl p-4 sm:p-5">
                <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-amber-300/10 text-amber-200"><Bookmark size={21} aria-hidden="true" /></span>
                <div><dt className="text-sm text-white/55">{t('watchlist.title')}</dt><dd className="mt-1 text-2xl font-bold">{watchlistCount}</dd></div>
              </div>
              <div className="glass-panel flex items-center gap-4 rounded-2xl p-4 sm:p-5">
                <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-sky-300/10 text-sky-200"><Star size={21} aria-hidden="true" /></span>
                <div><dt className="text-sm text-white/55">{t('profile.ratings')}</dt><dd className="mt-1 text-2xl font-bold">{ratingsCount}</dd></div>
              </div>
              <div className="glass-panel flex items-center gap-4 rounded-2xl p-4 sm:p-5">
                <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-violet-300/10 text-violet-200"><MessageCircle size={21} aria-hidden="true" /></span>
                <div><dt className="text-sm text-white/55">{t('profile.chatMessages')}</dt><dd className="mt-1 text-2xl font-bold">{chatCount}</dd></div>
              </div>
            </dl>
          </section>

          <section className="grid gap-4 lg:grid-cols-[1.15fr_0.85fr]">
            <div className="glass-panel rounded-3xl p-5 sm:p-7">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.12em] text-[#f5c518]"><Sparkles size={15} aria-hidden="true" /> {t('profile.tasteEyebrow')}</p>
                  <h2 className="mt-2 text-xl font-bold sm:text-2xl">{t('profile.tasteTitle')}</h2>
                  <p className="mt-2 max-w-xl text-sm leading-6 text-white/60">{t('profile.tasteDescription')}</p>
                </div>
                <div className="shrink-0 rounded-2xl border border-white/10 bg-white/[0.04] px-3 py-2 text-center">
                  <p className="text-xl font-extrabold text-[#f5c518]">{ratingsProgress}<span className="text-white/40">/{ratingGoal}</span></p>
                  <p className="text-[0.65rem] font-bold uppercase tracking-wider text-white/45">{t('profile.ratingsShort')}</p>
                </div>
              </div>
              <div className="mt-5" role="progressbar" aria-label={t('profile.tasteProgress')} aria-valuemin={0} aria-valuemax={ratingGoal} aria-valuenow={ratingsProgress}>
                <div className="h-2.5 overflow-hidden rounded-full bg-white/10"><div className="h-full rounded-full bg-gradient-to-r from-[#f5c518] to-[#f9a66c] transition-[width] duration-500 motion-reduce:transition-none" style={{ width: `${progressPercent}%` }} /></div>
              </div>
              <div className="mt-3 flex flex-wrap items-center justify-between gap-3 text-xs text-white/45">
                <span>{ratingsCount >= ratingGoal ? t('profile.tasteComplete') : t('profile.tasteHint')}</span>
                <Link to="/search" className="inline-flex min-h-10 items-center gap-1 font-semibold text-[#f5c518] transition hover:text-[#ffe17b] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f5c518]">{t('profile.rateNext')} <ArrowRight size={14} aria-hidden="true" /></Link>
              </div>
            </div>

            <div className="glass-panel rounded-3xl p-5 sm:p-7">
              <p className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.12em] text-white/45"><Compass size={15} aria-hidden="true" /> {t('profile.shortcutsEyebrow')}</p>
              <h2 className="mt-2 text-xl font-bold">{t('profile.shortcutsTitle')}</h2>
              <div className="mt-4 grid gap-2 sm:grid-cols-3 lg:grid-cols-1">
                <Link to="/moods" className="group flex min-h-12 items-center gap-3 rounded-xl border border-white/10 bg-white/[0.025] px-3 py-2.5 transition hover:border-rose-200/25 hover:bg-white/[0.06] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f5c518]">
                  <Heart size={18} className="shrink-0 text-rose-200" aria-hidden="true" /><span className="min-w-0 flex-1 text-sm font-semibold">{t('profile.moodShortcut')}</span><ArrowRight size={15} className="text-white/35 transition group-hover:translate-x-0.5" aria-hidden="true" />
                </Link>
                <Link to="/movie-night" className="group flex min-h-12 items-center gap-3 rounded-xl border border-white/10 bg-white/[0.025] px-3 py-2.5 transition hover:border-violet-200/25 hover:bg-white/[0.06] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f5c518]">
                  <UsersRound size={18} className="shrink-0 text-violet-200" aria-hidden="true" /><span className="min-w-0 flex-1 text-sm font-semibold">{t('profile.groupShortcut')}</span><ArrowRight size={15} className="text-white/35 transition group-hover:translate-x-0.5" aria-hidden="true" />
                </Link>
                <Link to="/genres" className="group flex min-h-12 items-center gap-3 rounded-xl border border-white/10 bg-white/[0.025] px-3 py-2.5 transition hover:border-sky-200/25 hover:bg-white/[0.06] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f5c518]">
                  <Film size={18} className="shrink-0 text-sky-200" aria-hidden="true" /><span className="min-w-0 flex-1 text-sm font-semibold">{t('profile.genreShortcut')}</span><ArrowRight size={15} className="text-white/35 transition group-hover:translate-x-0.5" aria-hidden="true" />
                </Link>
              </div>
            </div>
          </section>

          <section aria-labelledby="profile-picks-title" className="space-y-4">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <p className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.12em] text-[#f5c518]"><Clapperboard size={15} aria-hidden="true" /> {t('profile.picksEyebrow')}</p>
                <h2 id="profile-picks-title" className="mt-2 text-2xl font-extrabold sm:text-3xl">{recommendationsPersonalized ? t('profile.personalizedPicks') : t('profile.starterPicks')}</h2>
                <p className="mt-1 text-sm text-white/55">{recommendationsPersonalized ? t('profile.personalizedPicksHint') : t('profile.starterPicksHint')}</p>
              </div>
              <Link to="/search" className="inline-flex min-h-10 items-center gap-2 rounded-full border border-white/15 px-4 py-2 text-sm font-semibold text-white/80 transition hover:border-[#f5c518]/50 hover:text-[#f5c518] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f5c518]">{t('profile.exploreAll')} <ArrowRight size={15} aria-hidden="true" /></Link>
            </div>

            {recommendationsLoading ? (
              <div aria-label={t('profile.loadingPicks')} aria-busy="true" className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3 2xl:grid-cols-4">
                {[0, 1, 2, 3].map((item) => <div key={item} className="glass-panel overflow-hidden rounded-2xl"><div className="flex sm:block"><div className="h-28 w-20 shrink-0 animate-pulse bg-white/[0.06] motion-reduce:animate-none sm:aspect-[2/3] sm:h-auto sm:w-full" /><div className="flex-1 space-y-2 p-4"><div className="h-4 w-4/5 animate-pulse rounded bg-white/[0.08] motion-reduce:animate-none" /><div className="h-3 w-2/5 animate-pulse rounded bg-white/[0.06] motion-reduce:animate-none" /></div></div><div className="h-20 border-t border-white/10 bg-white/[0.02]" /></div>)}
              </div>
            ) : recommendations.length ? (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3 2xl:grid-cols-4">
                {recommendations.slice(0, 4).map((movie) => (
                  <MovieCard
                    key={movie.title}
                    title={movie.title}
                    poster={movie.poster}
                    subtitle={[movie.year, movie.genre].filter(Boolean).join(' · ')}
                    rating={movie.imdb_rating}
                    to={`/movie/${encodeURIComponent(movie.title)}`}
                    showQuickSave
                    showUserRating
                    horizontalOnMobile
                    onUserSignal={refreshRecommendations}
                  />
                ))}
              </div>
            ) : (
              <div className="glass-panel flex flex-col items-start gap-3 rounded-2xl p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
                <p className="max-w-2xl text-sm leading-6 text-white/65">{t('profile.picksUnavailable')}</p>
                <Link to="/search" className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-full bg-[#f5c518] px-4 py-2 font-bold text-black transition hover:bg-[#ffda48] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white">{t('profile.searchMovies')} <ArrowRight size={16} aria-hidden="true" /></Link>
              </div>
            )}
          </section>

          <div className="flex justify-end border-t border-white/10 pt-4">
            <button type="button" onClick={logout} className="inline-flex min-h-11 items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold text-white/45 transition hover:bg-red-400/10 hover:text-red-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-300">
              <UserRound size={16} aria-hidden="true" /> {t('profile.signOut')}
            </button>
          </div>
        </div>
      ) : (
        <>
          <header className="mb-8 border-0 bg-transparent p-0 shadow-none backdrop-blur-0">
            <p className="inline-flex items-center gap-2 text-sm font-bold uppercase tracking-[0.14em] text-[#d7a91a]">
              <UserRound size={16} aria-hidden="true" /> Cinemate
            </p>
            <h1 className="mt-2 text-4xl font-bold">{t('profile.title')}</h1>
            <p className="mt-2 text-white/60">{t('profile.subtitle')}</p>
          </header>
          <form onSubmit={onSubmit} aria-busy={submitting} className="glass-panel space-y-5 rounded-3xl p-5 sm:p-8">
          <div className="grid grid-cols-2 gap-2 rounded-2xl bg-black/15 p-1">
            <button
              type="button"
              onClick={() => { setMode('login'); setError('') }}
              aria-pressed={mode === 'login'}
              className={`min-h-11 rounded-xl font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f5c518] ${mode === 'login' ? 'bg-[#f5c518] text-black' : 'text-white/65 hover:bg-white/5'}`}
            >
              {t('profile.modeLogin')}
            </button>
            <button
              type="button"
              onClick={() => { setMode('register'); setError('') }}
              aria-pressed={mode === 'register'}
              className={`min-h-11 rounded-xl font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f5c518] ${mode === 'register' ? 'bg-[#f5c518] text-black' : 'text-white/65 hover:bg-white/5'}`}
            >
              {t('profile.modeRegister')}
            </button>
          </div>

          <label className="block space-y-2 text-sm font-semibold" htmlFor="profile-email">
            {t('profile.email')}
            <input
              id="profile-email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              type="email"
              autoComplete="email"
              className="w-full rounded-xl border border-white/10 bg-black/30 px-4 py-3 font-normal"
              required
            />
          </label>

          <label className="block space-y-2 text-sm font-semibold" htmlFor="profile-password">
            {t('profile.password')}
            <input
              id="profile-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              type="password"
              autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
              minLength={mode === 'register' ? 8 : undefined}
              aria-describedby={mode === 'register' ? 'profile-password-hint' : undefined}
              className="w-full rounded-xl border border-white/10 bg-black/30 px-4 py-3 font-normal"
              required
            />
            {mode === 'register' && <span id="profile-password-hint" className="block text-xs font-normal text-white/55">{t('profile.passwordHint')}</span>}
          </label>

          {error && <p role="alert" className="text-sm text-red-300">{error}</p>}
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex min-h-12 w-full items-center justify-center rounded-xl bg-[#f5c518] px-4 py-3 font-bold text-black transition hover:bg-[#ffda48] disabled:cursor-wait disabled:opacity-65 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
          >
            {submitting ? t('profile.authenticating') : mode === 'login' ? t('profile.login') : t('profile.register')}
          </button>
          </form>
        </>
      )}
    </div>
  )
}
