import { Globe2 } from 'lucide-react'
import { useI18n } from '../lib/useI18n'
import { setWatchRegion, useWatchRegion, WATCH_REGIONS } from '../lib/region'

type Props = { className?: string }

export function RegionSelector({ className = '' }: Props) {
  const { t } = useI18n()
  const region = useWatchRegion()

  return (
    <label className={`relative inline-flex min-h-11 items-center rounded-full border border-white/10 bg-white/[0.03] pl-2 pr-1.5 focus-within:ring-2 focus-within:ring-[#f5c518] ${className}`}>
      <Globe2 size={14} className="pointer-events-none text-white/55" aria-hidden="true" />
      <span className="sr-only">{t('detail.region')}</span>
      <select
        value={region}
        onChange={(event) => setWatchRegion(event.target.value)}
        aria-label={t('detail.region')}
        className="min-h-10 max-w-[4.5rem] cursor-pointer border-0 bg-transparent py-1 pl-1 pr-1 text-xs text-white outline-none"
      >
        {WATCH_REGIONS.map(({ code, label }) => <option key={code} value={code}>{label}</option>)}
      </select>
    </label>
  )
}
