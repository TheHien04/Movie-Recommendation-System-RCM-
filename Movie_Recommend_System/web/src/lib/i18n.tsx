import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { I18nContext } from './i18n-context'
import { getStoredItem, setStoredItem } from './storage'
import { messages } from './i18n-messages'
import type { MessageKey } from './i18n-messages'
export type { MessageKey } from './i18n-messages'

export type Locale = 'en' | 'vi'

const STORAGE_KEY = 'cinemate_locale'

export function I18nProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>(() => {
    const saved = getStoredItem(STORAGE_KEY)
    if (saved === 'vi' || saved === 'en') return saved
    return typeof navigator !== 'undefined' && navigator.language.toLowerCase().startsWith('vi') ? 'vi' : 'en'
  })

  const setLocale = useCallback((next: Locale) => {
    setLocaleState(next)
    setStoredItem(STORAGE_KEY, next)
    document.documentElement.lang = next
  }, [])

  useEffect(() => {
    document.documentElement.lang = locale
  }, [locale])

  const t = useCallback(
    (key: MessageKey) => messages[locale][key] ?? messages.en[key] ?? key,
    [locale],
  )

  const value = useMemo(() => ({ locale, setLocale, t }), [locale, setLocale, t])

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>
}
