export const TOAST_EVENT = 'cinemate:toast'

export function toast(message: string): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent<string>(TOAST_EVENT, { detail: message }))
  }
}
