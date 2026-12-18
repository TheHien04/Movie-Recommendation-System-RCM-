import { Moon, Sun, Languages } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useI18n } from '../lib/useI18n'
import { getTheme, setTheme, type Theme } from '../lib/theme'
import { RegionSelector } from './RegionSelector'

export function AppSettings() {
  const { locale, setLocale, t } = useI18n()
  const [theme, setThemeState] = useState<Theme>(getTheme)

  useEffect(() => {
    const onTheme = () => setThemeState(getTheme())
    window.addEventListener('cinemate:theme', onTheme)
    return () => window.removeEventListener('cinemate:theme', onTheme)
  }, [])

  function toggleTheme() {
    const next: Theme = theme === 'dark' ? 'light' : 'dark'
    setTheme(next)
    setThemeState(next)
  }

  function toggleLocale() {
    setLocale(locale === 'en' ? 'vi' : 'en')
  }

  return (
    <div className="flex items-center gap-1">
      <RegionSelector className="hidden sm:inline-flex" />
      <button
        type="button"
        onClick={toggleLocale}
        aria-label={locale === 'en' ? t('lang.switchToVietnamese') : t('lang.switchToEnglish')}
        className="inline-flex min-h-11 items-center gap-1 rounded-full border border-white/10 px-3 text-xs hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f5c518]"
      >
        <Languages size={14} aria-hidden="true" />
        {locale === 'en' ? t('lang.vi') : t('lang.en')}
      </button>
      <button
        type="button"
        onClick={toggleTheme}
        aria-label={theme === 'dark' ? t('theme.light') : t('theme.dark')}
        className="grid min-h-11 min-w-11 place-items-center rounded-full border border-white/10 hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f5c518]"
      >
        {theme === 'dark' ? <Sun size={16} aria-hidden="true" /> : <Moon size={16} aria-hidden="true" />}
      </button>
    </div>
  )
}
