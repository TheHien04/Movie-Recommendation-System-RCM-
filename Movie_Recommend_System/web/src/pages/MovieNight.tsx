import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { Clapperboard, LoaderCircle, Plus, Sparkles, UsersRound, X } from 'lucide-react'
import { MovieCard } from '../components/MovieCard'
import { MovieRailSkeleton } from '../components/LoadingSkeleton'
import { fetchSearch } from '../lib/api'
import type { MovieSummary } from '../lib/api'
import { blendMovieNightResults } from '../lib/movieNight'
import type { MovieNightMatch, MovieNightParticipant } from '../lib/movieNight'
import { useI18n } from '../lib/useI18n'

type ParticipantInput = MovieNightParticipant & { preference: string }

export function MovieNight() {
  const { t } = useI18n()
  const [participants, setParticipants] = useState<ParticipantInput[]>([
    { id: 'member-1', name: '', preference: '' },
    { id: 'member-2', name: '', preference: '' },
  ])
  const [nightVibe, setNightVibe] = useState('')
  const [matches, setMatches] = useState<MovieNightMatch[]>([])
  const [loading, setLoading] = useState(false)
  const [hasSearched, setHasSearched] = useState(false)
  const [error, setError] = useState('')
  const [requestFailed, setRequestFailed] = useState(false)
  const nextMemberId = useRef(3)
  const requestId = useRef(0)

  useEffect(() => {
    document.title = `${t('movieNight.title')} — Cinemate`
    return () => { requestId.current += 1 }
  }, [t])

  function clearPreviousResults() {
    setMatches([])
    setHasSearched(false)
    setError('')
    setRequestFailed(false)
  }

  function updateParticipant(id: string, field: 'name' | 'preference', value: string) {
    setParticipants((current) => current.map((participant) =>
      participant.id === id ? { ...participant, [field]: value } : participant,
    ))
    clearPreviousResults()
  }

  function addParticipant() {
    if (participants.length >= 5) return
    const id = `member-${nextMemberId.current++}`
    setParticipants((current) => [...current, { id, name: '', preference: '' }])
    clearPreviousResults()
  }

  function removeParticipant(id: string) {
    setParticipants((current) => current.filter((participant) => participant.id !== id))
    clearPreviousResults()
  }

  async function generateMatches() {
    const incomplete = participants.some((participant) => participant.preference.trim().length < 3)
    if (incomplete) {
      setError(t('movieNight.completeProfiles'))
      setRequestFailed(false)
      return
    }

    const currentRequest = ++requestId.current
    const snapshot = participants.map((participant, index) => ({
      id: participant.id,
      name: participant.name.trim() || t('movieNight.member').replace('{count}', String(index + 1)),
      prompt: [participant.preference.trim(), nightVibe.trim()].filter(Boolean).join('. '),
    }))

    setError('')
    setRequestFailed(false)
    setHasSearched(false)
    setMatches([])
    setLoading(true)
    try {
      const lists = await Promise.all(snapshot.map(({ prompt }) => fetchSearch(prompt, 30)))
      if (requestId.current !== currentRequest) return
      const group = snapshot.map(({ id, name }) => ({ id, name }))
      setMatches(blendMovieNightResults(group, lists as MovieSummary[][]))
      setHasSearched(true)
    } catch {
      if (requestId.current === currentRequest) {
        setError(t('movieNight.error'))
        setRequestFailed(true)
      }
    } finally {
      if (requestId.current === currentRequest) setLoading(false)
    }
  }

  function onSubmit(event: FormEvent) {
    event.preventDefault()
    void generateMatches()
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 md:px-6 md:py-10">
      <section className="cinemate-hero glass-panel relative overflow-hidden rounded-[2rem] p-6 sm:p-9">
        <div className="cinemate-hero-glow" aria-hidden="true" />
        <div className="relative z-10 grid gap-5 md:grid-cols-[1fr_auto] md:items-center">
          <div>
            <p className="inline-flex items-center gap-2 rounded-full border border-[#f5c518]/25 bg-[#f5c518]/10 px-3 py-1.5 text-xs font-bold uppercase tracking-wide text-[#f5c518]">
              <Sparkles size={14} aria-hidden="true" /> {t('movieNight.eyebrow')}
            </p>
            <h1 className="mt-4 text-4xl font-extrabold tracking-tight text-gradient sm:text-5xl">{t('movieNight.title')}</h1>
            <p className="mt-3 max-w-2xl leading-7 text-white/70">{t('movieNight.subtitle')}</p>
          </div>
          <div className="hidden h-24 w-24 place-items-center rounded-[2rem] border border-[#f5c518]/20 bg-[#f5c518]/10 text-[#f5c518] md:grid">
            <Clapperboard size={42} strokeWidth={1.5} aria-hidden="true" />
          </div>
        </div>
      </section>

      <form onSubmit={onSubmit} className="glass-panel mt-6 rounded-3xl p-4 sm:p-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-xl font-bold"><UsersRound className="text-[#f5c518]" size={20} aria-hidden="true" /> {t('movieNight.membersTitle')}</h2>
            <p className="mt-1 text-sm text-white/55">{t('movieNight.membersHint')}</p>
          </div>
          <span className="rounded-full border border-white/10 px-3 py-1 text-xs text-white/55">{t('movieNight.memberCount').replace('{count}', String(participants.length))}</span>
        </div>

        <div className="mt-5 grid gap-4 md:grid-cols-2">
          {participants.map((participant, index) => (
            <section key={participant.id} className="rounded-2xl border border-white/10 bg-white/[0.025] p-4">
              <div className="mb-3 flex items-center justify-between gap-2">
                <h3 className="font-semibold text-white/85">{t('movieNight.member').replace('{count}', String(index + 1))}</h3>
                {participants.length > 2 && (
                  <button
                    type="button"
                    onClick={() => removeParticipant(participant.id)}
                    disabled={loading}
                    aria-label={`${t('movieNight.removeMember')} ${participant.name || index + 1}`}
                    className="grid min-h-11 min-w-11 place-items-center rounded-xl text-white/50 hover:bg-red-400/10 hover:text-red-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f5c518] disabled:opacity-40"
                  >
                    <X size={17} aria-hidden="true" />
                  </button>
                )}
              </div>
              <label className="block text-sm">
                <span className="text-white/55">{t('movieNight.nameLabel')}</span>
                <input
                  value={participant.name}
                  onChange={(event) => updateParticipant(participant.id, 'name', event.target.value)}
                  disabled={loading}
                  maxLength={32}
                  placeholder={t('movieNight.namePlaceholder').replace('{count}', String(index + 1))}
                  className="mt-1 min-h-11 w-full rounded-xl border border-white/10 bg-black/25 px-3 py-2 text-white outline-none focus-visible:ring-2 focus-visible:ring-[#f5c518] disabled:opacity-60"
                />
              </label>
              <label className="mt-3 block text-sm">
                <span className="text-white/55">{t('movieNight.tasteLabel')}</span>
                <textarea
                  value={participant.preference}
                  onChange={(event) => updateParticipant(participant.id, 'preference', event.target.value)}
                  disabled={loading}
                  maxLength={280}
                  rows={3}
                  placeholder={t('movieNight.tastePlaceholder')}
                  className="mt-1 w-full resize-y rounded-xl border border-white/10 bg-black/25 px-3 py-2.5 text-white outline-none placeholder:text-white/30 focus-visible:ring-2 focus-visible:ring-[#f5c518] disabled:opacity-60"
                />
              </label>
            </section>
          ))}
        </div>

        <div className="mt-4 grid gap-4 md:grid-cols-[1fr_auto] md:items-end">
          <label className="block text-sm">
            <span className="text-white/55">{t('movieNight.vibeLabel')}</span>
            <input
              value={nightVibe}
              onChange={(event) => { setNightVibe(event.target.value); clearPreviousResults() }}
              disabled={loading}
              maxLength={160}
              placeholder={t('movieNight.vibePlaceholder')}
              className="mt-1 min-h-11 w-full rounded-xl border border-white/10 bg-black/25 px-3 py-2 text-white outline-none focus-visible:ring-2 focus-visible:ring-[#f5c518] disabled:opacity-60"
            />
          </label>
          <div className="flex flex-wrap gap-2">
            {participants.length < 5 && (
              <button type="button" onClick={addParticipant} disabled={loading} className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl border border-white/15 px-4 py-2 text-sm font-semibold hover:bg-white/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f5c518] disabled:opacity-50 sm:flex-none">
                <Plus size={16} aria-hidden="true" /> {t('movieNight.addMember')}
              </button>
            )}
            <button type="submit" disabled={loading} className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-[#f5c518] px-5 py-2 font-bold text-black hover:bg-[#ffda48] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white disabled:cursor-wait disabled:opacity-60 sm:flex-none">
              {loading ? <LoaderCircle className="animate-spin" size={17} aria-hidden="true" /> : <Sparkles size={17} aria-hidden="true" />}
              {loading ? t('movieNight.working') : t('movieNight.findPicks')}
            </button>
          </div>
        </div>
        {error && (
          <div role="alert" className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-300/20 bg-amber-300/5 px-4 py-3 text-sm text-amber-100">
            <span>{error}</span>
            {requestFailed && <button type="button" onClick={() => void generateMatches()} className="min-h-11 rounded-lg px-3 font-semibold text-[#f5c518] hover:bg-white/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f5c518]">{t('common.retry')}</button>}
          </div>
        )}
      </form>

      {loading ? (
        <div className="mt-8" role="status" aria-live="polite"><span className="sr-only">{t('movieNight.working')}</span><MovieRailSkeleton count={4} /></div>
      ) : matches.length > 0 ? (
        <section className="mt-9" aria-labelledby="movie-night-results">
          <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 id="movie-night-results" className="text-2xl font-bold">{t('movieNight.resultsTitle')}</h2>
              <p className="mt-1 max-w-3xl text-sm leading-6 text-white/55">{t('movieNight.scoreHint')}</p>
            </div>
            <span className="rounded-full border border-emerald-400/20 bg-emerald-400/5 px-3 py-1.5 text-xs font-semibold text-emerald-200">{t('movieNight.sharedPicks').replace('{count}', String(matches.length))}</span>
          </div>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {matches.map((match) => (
              <article key={match.movie.title} className="min-w-0">
                <div className="mb-2 flex items-center justify-between gap-2 px-1">
                  <span className="text-xs font-semibold uppercase tracking-wide text-[#f5c518]">{t('movieNight.groupFit')}</span>
                  <span className="rounded-full bg-[#f5c518]/12 px-2.5 py-1 text-sm font-bold text-[#f5c518]">{Math.round(match.groupFit * 100)}%</span>
                </div>
                <MovieCard
                  title={match.movie.title}
                  poster={match.movie.poster}
                  subtitle={match.movie.genre}
                  rating={match.movie.imdb_rating}
                  showQuickSave
                  to={`/movie/${encodeURIComponent(match.movie.title)}`}
                />
                <div className="mt-2 flex flex-wrap gap-1.5 px-1" aria-label={t('movieNight.memberFit')}>
                  {match.memberFits.map((fit) => (
                    <span key={fit.id} className={`rounded-full px-2.5 py-1 text-[11px] ${fit.fit > 0 ? 'bg-white/[0.06] text-white/65' : 'bg-white/[0.025] text-white/35'}`}>
                      {fit.name} · {Math.round(fit.fit * 100)}%
                    </span>
                  ))}
                </div>
              </article>
            ))}
          </div>
        </section>
      ) : hasSearched ? (
        <div className="glass-panel mt-8 rounded-3xl p-8 text-center">
          <p className="text-lg">{t('movieNight.noResults')}</p>
          <p className="mt-2 text-sm text-white/55">{t('movieNight.noResultsHint')}</p>
        </div>
      ) : null}
    </div>
  )
}
