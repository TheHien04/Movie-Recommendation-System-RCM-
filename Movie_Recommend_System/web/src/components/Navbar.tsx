import { NavLink, useNavigate } from 'react-router-dom'
import {
  MessageSquare, Home, Layers, Bookmark, Search, User, Heart, GitCompare, Trophy, UsersRound,
} from 'lucide-react'
import { AppSettings } from './AppSettings'
import { RegionSelector } from './RegionSelector'
import { CinemateLogo } from './CinemateLogo'
import { useWatchlistCount } from '../lib/useWatchlist'
import { useI18n } from '../lib/useI18n'
import type { MessageKey } from '../lib/i18n'
import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'

const linkDefs: { to: string; key: MessageKey; icon: typeof Home }[] = [
  { to: '/', key: 'nav.home', icon: Home },
  { to: '/search', key: 'nav.search', icon: Search },
  { to: '/genres', key: 'nav.genres', icon: Layers },
  { to: '/moods', key: 'nav.moods', icon: Heart },
  { to: '/leaderboard', key: 'nav.leaderboard', icon: Trophy },
  { to: '/compare', key: 'nav.compare', icon: GitCompare },
  { to: '/movie-night', key: 'nav.movieNight', icon: UsersRound },
  { to: '/chat', key: 'nav.chat', icon: MessageSquare },
  { to: '/watchlist', key: 'nav.watchlist', icon: Bookmark },
  { to: '/profile', key: 'nav.profile', icon: User },
]

export function Navbar() {
  const navigate = useNavigate()
  const { t } = useI18n()
  const [quick, setQuick] = useState('')
  const watchlistCount = useWatchlistCount()
  const searchRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === '/' && document.activeElement?.tagName !== 'INPUT' && document.activeElement?.tagName !== 'TEXTAREA') {
        e.preventDefault()
        searchRef.current?.focus()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  function onQuickSearch(e: FormEvent) {
    e.preventDefault()
    if (quick.trim()) navigate(`/search?q=${encodeURIComponent(quick.trim())}`)
  }

  return (
    <>
    <a href="#main-content" className="sr-only fixed left-4 top-4 z-[120] rounded-lg bg-[#f5c518] px-4 py-3 font-bold text-black focus:not-sr-only focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white">
      {t('common.skipToContent')}
    </a>
    <header className="site-header sticky top-0 z-50 border-b border-white/10 bg-[#09090d]/85 shadow-[0_8px_24px_rgba(0,0,0,0.12)] backdrop-blur-2xl">
      <div className="mx-auto max-w-7xl px-4 py-2.5 md:px-6">
        <div className="flex items-center justify-between gap-4">
          <CinemateLogo />
          <form onSubmit={onQuickSearch} className="hidden max-w-lg flex-1 md:block">
          <input
            ref={searchRef}
            value={quick}
            onChange={(e) => setQuick(e.target.value)}
            placeholder={t('nav.quickSearch')}
            aria-label={t('nav.quickSearch')}
            className="w-full rounded-full border border-white/10 bg-white/[0.04] px-4 py-2.5 text-sm text-white outline-none transition placeholder:text-white/40 focus:border-[#f5c518]/55 focus:ring-2 focus:ring-[#f5c518]/15"
          />
          </form>
          <div className="flex shrink-0 items-center gap-2">
          <AppSettings />
          </div>
        </div>

        <form onSubmit={onQuickSearch} className="mt-2.5 md:hidden">
          <input
            value={quick}
            onChange={(e) => setQuick(e.target.value)}
            placeholder={t('nav.quickSearch')}
            aria-label={t('nav.quickSearch')}
            className="w-full rounded-xl border border-white/10 bg-white/[0.04] px-4 py-2.5 text-sm text-white outline-none transition placeholder:text-white/40 focus:border-[#f5c518]/55 focus:ring-2 focus:ring-[#f5c518]/15"
          />
        </form>

        <div className="mt-2 flex justify-end md:hidden">
          <RegionSelector />
        </div>

        <nav aria-label={t('nav.main')} className="cinemate-nav mt-2.5 flex gap-1 overflow-x-auto pb-1">
          {linkDefs.map(({ to, key, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              aria-label={t(key)}
              title={t(key)}
              className={({ isActive }) =>
                `relative inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-xl px-3 text-xs transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f5c518] md:text-sm ${
                  isActive ? 'bg-[#f5c518] font-semibold text-black shadow-[0_4px_18px_rgba(245,197,24,0.18)]' : 'text-white/70 hover:bg-white/[0.08] hover:text-white'
                }`
              }
            >
              <Icon size={15} aria-hidden="true" />
              <span className="inline">{t(key)}</span>
              {to === '/watchlist' && watchlistCount > 0 && (
                <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-emerald-500 px-1 text-[10px] font-bold text-white">
                  {watchlistCount}
                </span>
              )}
            </NavLink>
          ))}
        </nav>
      </div>
    </header>
    </>
  )
}
