import { Bookmark, BookmarkCheck } from 'lucide-react'
import { toggleWatchlist } from '../lib/watchlist'
import { toast } from '../lib/toast'
import { useIsInWatchlist } from '../lib/useWatchlist'
import { useI18n } from '../lib/useI18n'

type Props = {
  title: string
  className?: string
}

export function SaveWatchlistButton({ title, className = '' }: Props) {
  const saved = useIsInWatchlist(title)
  const { t } = useI18n()

  async function handleClick() {
    const adding = await toggleWatchlist(title)
    toast(`${adding ? t('watchlist.saved') : t('watchlist.removed')}: ${title}`)
  }

  return (
    <button
      type="button"
      onClick={handleClick}
      aria-pressed={saved}
      className={`inline-flex min-h-11 items-center gap-2 rounded-full px-5 py-3 font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f5c518] ${
        saved
          ? 'bg-emerald-500/20 border border-emerald-400/50 text-emerald-300'
          : 'border border-white/20 hover:border-[#f5c518]/50 hover:bg-white/5'
      } ${className}`}
    >
      {saved ? <BookmarkCheck size={16} aria-hidden="true" /> : <Bookmark size={16} aria-hidden="true" />}
      {saved ? t('watchlist.remove') : t('watchlist.add')}
    </button>
  )
}
