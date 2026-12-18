import { useCallback, useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { useSearchParams, Link } from 'react-router-dom'
import { Send, LoaderCircle, ThumbsUp, ThumbsDown, Check, Sparkles } from 'lucide-react'
import { fetchChatHistory, fetchRecommendations, saveChatMessage, submitFeedback } from '../lib/api'
import type { Recommendation } from '../lib/api'
import { getToken } from '../lib/auth'
import { MovieCard } from '../components/MovieCard'
import { useI18n } from '../lib/useI18n'

type Message = {
  role: 'user' | 'assistant'
  text: string
  movies?: Recommendation[]
  variant?: string
  query?: string
}

export function Chat() {
  const { t } = useI18n()
  const [params] = useSearchParams()
  const [input, setInput] = useState('')
  const [messages, setMessages] = useState<Message[]>([{ role: 'assistant', text: t('chat.welcome') }])
  const [loading, setLoading] = useState(false)
  const [synced, setSynced] = useState(false)
  const bootstrapped = useRef(false)
  const bottomRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    document.title = `${t('chat.title')} — Cinemate`
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages, loading, t])

  useEffect(() => {
    if (!getToken()) return
    fetchChatHistory()
      .then((history) => {
        if (!history.length) return
        const restored: Message[] = history.map((m) => ({
          role: m.role,
          text: m.content,
          movies: m.movies?.length ? m.movies : undefined,
        }))
        setMessages(restored)
        setSynced(true)
      })
      .catch(() => {})
  }, [])

  const persistMessage = useCallback(async (message: Message) => {
    if (!getToken()) return
    try {
      await saveChatMessage({
        role: message.role,
        content: message.text,
        movies: message.movies,
      })
      setSynced(true)
    } catch {
      /* local session still works */
    }
  }, [])

  const submitQuery = useCallback(async (query: string) => {
    if (!query.trim()) return
    const userMessage: Message = { role: 'user', text: query }
    setMessages((prev) => [...prev, userMessage])
    void persistMessage(userMessage)
    setLoading(true)
    try {
      const data = await fetchRecommendations(query, 'hybrid')
      const recommendations = data.recommended_movies || []
      const assistantMessage: Message = {
        role: 'assistant',
        text: data.answer || (recommendations.length ? t('chat.reply') : t('chat.noMatches')),
        movies: recommendations,
        variant: data.variant,
        query,
      }
      setMessages((prev) => [...prev, assistantMessage])
      void persistMessage(assistantMessage)
    } catch {
      const errorMessage: Message = {
        role: 'assistant',
        text: t('chat.error'),
      }
      setMessages((prev) => [...prev, errorMessage])
    } finally {
      setLoading(false)
      setInput('')
    }
  }, [persistMessage, t])

  useEffect(() => {
    const q = params.get('q')
    if (q && !bootstrapped.current) {
      bootstrapped.current = true
      void submitQuery(q)
    }
  }, [params, submitQuery])

  async function feedback(movie: string, rating: 1 | -1, query?: string, variant?: string) {
    try { await submitFeedback(movie, rating, query, variant) } catch { /* ignore */ }
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault()
    void submitQuery(input)
  }

  return (
    <div className="mx-auto flex max-w-5xl flex-col px-4 py-10 md:px-6">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-4xl font-bold">{t('chat.title')}</h1>
          <p className="text-white/60">{t('chat.subtitle')}</p>
          {getToken() && synced && (
            <p className="mt-1 inline-flex items-center gap-1 text-xs text-emerald-300/80">
              <Check size={12} /> {t('chat.saved')}
            </p>
          )}
        </div>
      </div>

      <div className="glass-panel flex min-h-[60vh] flex-col rounded-[2rem] p-4 md:p-6">
        <div className="flex-1 space-y-4 overflow-y-auto pr-1">
          {messages.map((message, index) => (
            <div key={index}>
              <div className={message.role === 'user' ? 'flex justify-end' : ''}>
                <div className={`max-w-[90%] rounded-2xl px-4 py-3 ${message.role === 'user' ? 'bg-[#f5c518] text-black' : 'bg-white/5'}`}>
                  {message.text}
                </div>
              </div>
              {message.movies?.length ? (
                <div className="mt-4 grid gap-4 sm:grid-cols-2">
                  {message.movies.map((movie) => (
                    <div key={movie.title} className="space-y-2">
                      <Link to={`/movie/${encodeURIComponent(movie.title)}`}>
                        <MovieCard title={movie.title} poster={movie.poster} rating={movie.total_rating} explanation={movie.explanation} />
                      </Link>
                      <div className="flex gap-2">
                        <button type="button" onClick={() => feedback(movie.title, 1, message.query, message.variant)} className="flex-1 rounded-lg bg-white/5 py-1 text-sm hover:bg-emerald-500/20"><ThumbsUp size={14} className="mx-auto" /></button>
                        <button type="button" onClick={() => feedback(movie.title, -1, message.query, message.variant)} className="flex-1 rounded-lg bg-white/5 py-1 text-sm hover:bg-red-500/20"><ThumbsDown size={14} className="mx-auto" /></button>
                      </div>
                    </div>
                  ))}
                </div>
              ) : null}
            </div>
          ))}
          {loading && <div role="status" className="inline-flex items-center gap-2 text-white/60"><LoaderCircle className="animate-spin" size={18} /> {t('chat.loading')}</div>}
          <div ref={bottomRef} />
        </div>

        {messages.length === 1 && !loading && !input && (
          <div className="mt-5 border-t border-white/10 pt-4">
            <p className="mb-3 flex items-center gap-2 text-sm font-medium text-white/60">
              <Sparkles size={15} aria-hidden="true" /> {t('chat.tryPrompt')}
            </p>
            <div className="flex flex-wrap gap-2">
              {(['scifi', 'comedy', 'mystery', 'animation'] as const).map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  onClick={() => void submitQuery(t(`chat.prompt.${prompt}`))}
                  className="min-h-11 rounded-full border border-white/10 bg-white/[0.04] px-4 py-2 text-sm text-white/80 transition hover:border-[#f5c518]/40 hover:bg-[#f5c518]/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f5c518]"
                >
                  {t(`chat.prompt.${prompt}`)}
                </button>
              ))}
            </div>
          </div>
        )}

        <form onSubmit={onSubmit} className="mt-4 flex gap-3 border-t border-white/10 pt-4">
          <input value={input} onChange={(e) => setInput(e.target.value)} placeholder={t('chat.placeholder')} aria-label={t('chat.placeholder')} className="flex-1 rounded-2xl border border-white/10 bg-black/30 px-4 py-3 outline-none focus:border-[#f5c518]/60 focus:ring-2 focus:ring-[#f5c518]/15" />
          <button type="submit" disabled={loading || !input.trim()} className="inline-flex min-h-12 items-center gap-2 rounded-2xl bg-[#f5c518] px-5 py-3 font-bold text-[#211b0a] transition hover:bg-[#ffda48] disabled:cursor-not-allowed disabled:opacity-50"><Send size={18} aria-hidden="true" /> {t('chat.send')}</button>
        </form>
      </div>

    </div>
  )
}
