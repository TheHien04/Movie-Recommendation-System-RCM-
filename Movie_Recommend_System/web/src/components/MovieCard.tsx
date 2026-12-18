import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Bookmark, BookmarkCheck, Star } from 'lucide-react'
import { toggleWatchlist } from '../lib/watchlist'
import { toast } from '../lib/toast'
import { useIsInWatchlist } from '../lib/useWatchlist'
import { useI18n } from '../lib/useI18n'
import { StarRating } from './StarRating'

type Props = {
  title: string
  poster?: string
  subtitle?: string
  rating?: number
  explanation?: string
  onClick?: () => void
  to?: string
  showQuickSave?: boolean
  showUserRating?: boolean
  horizontalOnMobile?: boolean
  onUserSignal?: () => void
}

export function MovieCard({
  title,
  poster,
  subtitle,
  rating,
  explanation,
  onClick,
  to,
  showQuickSave,
  showUserRating,
  horizontalOnMobile,
  onUserSignal,
}: Props) {
  const [failedPoster, setFailedPoster] = useState('')
  const saved = useIsInWatchlist(title)
  const { t } = useI18n()
  const showPoster = Boolean(poster) && failedPoster !== poster

  async function onQuickSave() {
    const adding = await toggleWatchlist(title)
    toast(`${adding ? t('watchlist.saved') : t('watchlist.removed')}: ${title}`)
    onUserSignal?.()
  }

  const posterFrame = (
    <div className={`relative aspect-[2/3] overflow-hidden bg-gradient-to-br from-white/10 to-white/5 ${horizontalOnMobile ? 'w-20 shrink-0 sm:w-full' : ''}`}>
      {showPoster ? (
        <img
          src={poster}
          alt={title}
          loading="lazy"
          onError={() => setFailedPoster(poster || '')}
          className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
        />
      ) : (
        <div className="flex h-full w-full flex-col items-center justify-center gap-3 p-6 text-center">
          <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-[#f5c518]/15 text-2xl font-bold text-[#f5c518]">
            {title.charAt(0).toUpperCase()}
          </div>
          <p className="line-clamp-3 text-sm text-white/50">{title}</p>
        </div>
      )}
    </div>
  )

  const details = (
    <div className={`min-w-0 space-y-2 p-4 ${horizontalOnMobile ? 'flex-1 sm:flex-none' : ''}`}>
      <h3 className="line-clamp-2 font-semibold">{title}</h3>
      {subtitle && <p className="line-clamp-2 text-sm text-white/60">{subtitle}</p>}
      {typeof rating === 'number' && rating > 0 && (
        <p className="inline-flex items-center gap-1 text-sm text-[#f5c518]">
          <Star size={14} fill="currentColor" aria-hidden="true" /> IMDb {rating.toFixed(1)}
        </p>
      )}
      {explanation && <p className="line-clamp-3 text-xs text-white/45">{explanation}</p>}
    </div>
  )

  return (
    <article className="group glass-panel relative w-full overflow-hidden rounded-2xl text-left transition duration-200 hover:-translate-y-1 hover:border-[#f5c518]/40 focus-within:border-[#f5c518]/50">
      <div className={horizontalOnMobile ? 'flex items-stretch sm:block' : ''}>
        {to ? (
          <Link to={to} onClick={onClick} className={`w-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#f5c518] ${horizontalOnMobile ? 'flex min-w-0 flex-1 items-start gap-3 sm:block sm:gap-0' : 'block'}`}>
            {posterFrame}
            {details}
          </Link>
        ) : (
          <button type="button" onClick={onClick} className={`w-full border-0 bg-transparent p-0 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#f5c518] ${horizontalOnMobile ? 'flex min-w-0 flex-1 items-start gap-3 sm:block sm:gap-0' : 'block'}`}>
            {posterFrame}
            {details}
          </button>
        )}

        {showQuickSave && (
          <button
            type="button"
            onClick={() => void onQuickSave()}
            aria-label={`${saved ? t('watchlist.remove') : t('watchlist.add')}: ${title}`}
            aria-pressed={saved}
            className={`absolute top-2 z-10 grid h-11 w-11 place-items-center rounded-full backdrop-blur-md transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f5c518] focus-visible:ring-offset-2 focus-visible:ring-offset-black ${horizontalOnMobile ? 'left-2 sm:left-auto sm:right-2' : 'right-2'} ${
              saved ? 'bg-emerald-500/90 text-white' : 'bg-black/60 text-white hover:bg-[#f5c518] hover:text-black'
            }`}
          >
            {saved ? <BookmarkCheck size={17} aria-hidden="true" /> : <Bookmark size={17} aria-hidden="true" />}
          </button>
        )}
      </div>

      {showUserRating && (
        <div className="border-t border-white/10 px-2 py-2">
          <p className="mb-1 px-1 text-xs font-semibold text-white/45">{t('profile.quickRate')}</p>
          <StarRating title={title} size={16} showLabel={false} onRated={onUserSignal} />
        </div>
      )}
    </article>
  )
}
