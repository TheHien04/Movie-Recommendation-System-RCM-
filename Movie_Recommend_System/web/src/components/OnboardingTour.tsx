import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Sparkles, X } from 'lucide-react'
import { useI18n } from '../lib/useI18n'
import { getStoredItem, setStoredItem } from '../lib/storage'

const KEY = 'cinemate_onboarding_done'

export function OnboardingTour() {
  const navigate = useNavigate()
  const { t } = useI18n()
  const dialogRef = useRef<HTMLDivElement>(null)
  const closeButtonRef = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(() => {
    try {
      return typeof window !== 'undefined' && !getStoredItem(KEY)
    } catch {
      return false
    }
  })

  const dismiss = useCallback((start = false) => {
    setStoredItem(KEY, '1')
    setOpen(false)
    if (start) navigate('/chat')
  }, [navigate])

  useEffect(() => {
    if (!open) return
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    closeButtonRef.current?.focus()

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault()
        dismiss(false)
        return
      }
      if (event.key !== 'Tab') return
      const focusable = dialogRef.current?.querySelectorAll<HTMLElement>(
        'a[href], button:not([disabled]), input:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
      )
      if (!focusable?.length) {
        event.preventDefault()
        dialogRef.current?.focus()
        return
      }
      const first = focusable[0]
      const last = focusable[focusable.length - 1]
      const active = document.activeElement
      if (event.shiftKey && (active === first || !dialogRef.current?.contains(active))) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && (active === last || !dialogRef.current?.contains(active))) {
        event.preventDefault()
        first.focus()
      }
    }

    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      document.body.style.overflow = previousOverflow
      previousFocus?.focus()
    }
  }, [open, dismiss])

  if (!open) return null

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
      <div ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby="onboarding-title" tabIndex={-1} className="glass-panel relative max-w-md rounded-3xl p-7 shadow-2xl outline-none sm:p-8">
        <button
          ref={closeButtonRef}
          type="button"
          onClick={() => dismiss(false)}
          className="absolute right-4 top-4 grid min-h-11 min-w-11 place-items-center rounded-full hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f5c518]"
          aria-label={t('onboarding.close')}
        >
          <X size={18} />
        </button>
        <div className="mb-4 inline-flex rounded-full bg-[#f5c518]/15 p-3 text-[#f5c518]">
          <Sparkles size={24} />
        </div>
        <h2 id="onboarding-title" className="text-2xl font-bold">{t('onboarding.title')}</h2>
        <p className="mt-3 text-white/70">{t('onboarding.body')}</p>
        <div className="mt-6 flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => dismiss(true)}
            className="min-h-11 rounded-full bg-[#f5c518] px-5 py-2.5 font-semibold text-black transition hover:bg-[#ffda48] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-[#17151f]"
          >
            {t('onboarding.start')}
          </button>
          <Link
            to="/moods"
            onClick={() => dismiss(false)}
            className="inline-flex min-h-11 items-center rounded-full border border-white/20 px-5 py-2.5 transition hover:bg-white/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f5c518]"
          >
            {t('home.moods')}
          </Link>
          <button type="button" onClick={() => dismiss(false)} className="min-h-11 px-2 text-sm text-white/55 hover:text-white/85 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f5c518]">
            {t('onboarding.skip')}
          </button>
        </div>
      </div>
    </div>
  )
}
