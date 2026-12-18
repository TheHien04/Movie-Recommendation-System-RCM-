import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { LoaderCircle } from 'lucide-react'
import { fetchGenres } from '../lib/api'
import { MovieCard } from '../components/MovieCard'
import { useI18n } from '../lib/useI18n'

type GenreSection = { name: string; movies: { title: string; poster?: string; overview?: string; imdb_rating?: number }[] }

export function Genres() {
  const { t } = useI18n()
  const [sections, setSections] = useState<GenreSection[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    document.title = `${t('genres.title')} — Cinemate`
    fetchGenres()
      .then(setSections)
      .catch(() => setError(t('genres.error')))
      .finally(() => setLoading(false))
  }, [t])

  if (loading) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center gap-2 text-white/60">
        <LoaderCircle className="animate-spin" size={20} /> {t('genres.loading')}
      </div>
    )
  }

  if (error || sections.length === 0) {
    return (
      <div className="mx-auto max-w-xl px-4 py-20 text-center">
        <p className="text-red-300">{error || t('genres.empty')}</p>
        <Link to="/" className="mt-4 inline-block min-h-11 rounded-full px-4 py-2 text-[#f5c518] hover:bg-white/5">{t('genres.back')}</Link>
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 md:px-6">
      <div className="mb-8">
        <h1 className="text-4xl font-bold">{t('genres.title')}</h1>
        <p className="mt-2 text-white/60">{t('genres.subtitle')}</p>
      </div>

      {sections.map((section) => (
        <section key={section.name} className="mb-10">
          <h2 className="mb-4 text-2xl font-semibold">{section.name}</h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {section.movies.map((movie) => (
              <MovieCard
                key={`${section.name}-${movie.title}`}
                title={movie.title}
                poster={movie.poster}
                subtitle={movie.overview}
                rating={movie.imdb_rating}
                showQuickSave
                to={`/movie/${encodeURIComponent(movie.title)}`}
              />
            ))}
          </div>
        </section>
      ))}
    </div>
  )
}
