import { Star } from 'lucide-react'
import { useState, useSyncExternalStore } from 'react'
import { getLocalRating, setMovieRating, subscribeRatings } from '../lib/ratings'
import { useI18n } from '../lib/useI18n'

type Props = {
  title: string
  size?: number
  showLabel?: boolean
  onRated?: () => void
}

export function StarRating({ title, size = 20, showLabel = true, onRated }: Props) {
  const { t } = useI18n()
  const value = useSyncExternalStore(
    subscribeRatings,
    () => getLocalRating(title),
    () => null,
  )
  const [hover, setHover] = useState(0)

  async function rate(stars: number) {
    try {
      await setMovieRating(title, stars)
    } catch {
      // The local rating is saved before cloud sync, so keep it usable offline.
    } finally {
      onRated?.()
    }
  }

  return (
    <div className="flex items-center gap-2">
      <div className="flex gap-2" role="group" aria-label={t('rating.accessibleLabel')} onMouseLeave={() => setHover(0)}>
        {[1, 2, 3, 4, 5].map((star) => (
          <button
            key={star}
            type="button"
            aria-label={`${t('rating.rateMovie')} ${star}/5`}
            aria-pressed={value === star}
            onMouseEnter={() => setHover(star)}
            onClick={() => void rate(star)}
            className="grid min-h-11 min-w-11 place-items-center rounded-lg p-1 transition hover:scale-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f5c518]"
          >
            <Star
              size={size}
              className={
                (hover || value || 0) >= star
                  ? 'fill-[#f5c518] text-[#f5c518]'
                  : 'text-white/25'
              }
            />
          </button>
        ))}
      </div>
      {showLabel && (
        <span className="text-sm text-white/50">
          {value ? `${t('rating.yourRating')}: ${value}/5` : t('rating.ratePrompt')}
        </span>
      )}
    </div>
  )
}
