import { Link } from 'react-router-dom'
import { Clapperboard } from 'lucide-react'
import { useI18n } from '../lib/useI18n'

export function CinemateLogo() {
  const { t } = useI18n()
  return (
    <Link
      to="/"
      aria-label="Cinemate home"
      className="group inline-flex min-h-11 items-center gap-3 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f5c518] focus-visible:ring-offset-2 focus-visible:ring-offset-black"
    >
      <span className="cinemate-mark flex h-11 w-11 items-center justify-center rounded-2xl border border-[#f5c518]/30 bg-gradient-to-br from-[#f5c518]/25 to-[#f5c518]/5 text-[#f5c518] shadow-[0_8px_30px_rgba(245,197,24,0.12)] transition duration-300 group-hover:rotate-[-6deg] group-hover:scale-105">
        <Clapperboard size={22} strokeWidth={1.8} aria-hidden="true" />
      </span>
      <span className="min-w-0">
        <span className="block text-lg font-extrabold tracking-tight text-white">Cinemate</span>
        <span className="block text-[10px] font-bold tracking-[0.08em] text-white/50">{t('brand.caption')}</span>
      </span>
    </Link>
  )
}
