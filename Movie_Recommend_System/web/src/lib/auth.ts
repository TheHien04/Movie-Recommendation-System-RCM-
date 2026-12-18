import { getStoredItem, removeStoredItem, setStoredItem } from './storage'
import { getApiBase } from './runtime-api'

const TOKEN_KEY = 'cinemate_token'
const USER_KEY = 'cinemate_user'
let volatileToken: string | null = null

function usesSameOriginApi() {
  if (typeof window === 'undefined') return false
  const base = getApiBase()
  if (!base) return true
  try {
    return new URL(base, window.location.origin).origin === window.location.origin
  } catch {
    return false
  }
}

function readSessionToken() {
  try {
    return window.sessionStorage.getItem(TOKEN_KEY)
  } catch {
    return volatileToken
  }
}

export type AuthUser = { id: number; email: string; display_name: string }

export function getToken() {
  if (typeof window === 'undefined') return null
  if (usesSameOriginApi()) {
    removeStoredItem(TOKEN_KEY)
    try { window.sessionStorage.removeItem(TOKEN_KEY) } catch { /* storage can be disabled */ }
    volatileToken = null
    return null
  }

  let token = readSessionToken()
  if (!token) {
    // Migrate old cross-origin sessions out of persistent localStorage.
    token = getStoredItem(TOKEN_KEY)
    if (token) {
      try { window.sessionStorage.setItem(TOKEN_KEY, token) } catch { volatileToken = token }
      removeStoredItem(TOKEN_KEY)
    }
  }
  return token
}

export function getUser(): AuthUser | null {
  try {
    const raw = getStoredItem(USER_KEY)
    return raw ? JSON.parse(raw) as AuthUser : null
  } catch {
    return null
  }
}

export function setAuth(token: string | undefined, user: AuthUser) {
  removeStoredItem(TOKEN_KEY)
  if (typeof window !== 'undefined' && !usesSameOriginApi() && token) {
    volatileToken = token
    try { window.sessionStorage.setItem(TOKEN_KEY, token) } catch { /* keep only in memory */ }
  } else {
    volatileToken = null
    try { window.sessionStorage.removeItem(TOKEN_KEY) } catch { /* storage can be disabled */ }
  }
  setStoredItem(USER_KEY, JSON.stringify(user))
}

export function clearAuth() {
  removeStoredItem(TOKEN_KEY)
  removeStoredItem(USER_KEY)
  volatileToken = null
  try { window.sessionStorage.removeItem(TOKEN_KEY) } catch { /* storage can be disabled */ }
}

export function hasAuthSession() {
  return Boolean(getUser())
}

export function apiCredentialsMode(): RequestCredentials {
  return usesSameOriginApi() ? 'include' : 'omit'
}

export function authHeaders(): Record<string, string> {
  const token = getToken()
  return token ? { Authorization: `Bearer ${token}` } : {}
}
