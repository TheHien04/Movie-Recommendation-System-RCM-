import { useEffect, useState } from 'react'
import { TOAST_EVENT } from '../lib/toast'

export function ToastHost() {
  const [message, setMessage] = useState('')
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    let hideTimer: ReturnType<typeof setTimeout> | undefined
    const onToast = (event: Event) => {
      const nextMessage = (event as CustomEvent<string>).detail
      if (!nextMessage) return
      setMessage(nextMessage)
      setVisible(true)
      if (hideTimer) clearTimeout(hideTimer)
      hideTimer = setTimeout(() => setVisible(false), 2800)
    }
    window.addEventListener(TOAST_EVENT, onToast)
    return () => {
      window.removeEventListener(TOAST_EVENT, onToast)
      if (hideTimer) clearTimeout(hideTimer)
    }
  }, [])

  if (!visible) return null

  return (
    <div role="status" aria-live="polite" aria-atomic="true" className="fixed bottom-6 left-1/2 z-[200] max-w-[calc(100vw-2rem)] -translate-x-1/2 rounded-full bg-[#f5c518] px-6 py-3 text-center font-semibold text-black shadow-lg">
      {message}
    </div>
  )
}
