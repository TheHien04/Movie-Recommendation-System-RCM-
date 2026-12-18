import { apiCredentialsMode, authHeaders } from '../auth'
import { getApiBase } from '../config'

export async function request<T>(path: string, init?: RequestInit, attempt = 0): Promise<T> {
  const controller = new AbortController()
  const timeoutMs =
    typeof window !== 'undefined' && window.location.hostname.endsWith('.onrender.com') ? 90_000 : 30_000
  const timer = setTimeout(() => controller.abort(), timeoutMs)

  try {
    const response = await fetch(`${getApiBase()}${path}`, {
      ...init,
      credentials: init?.credentials ?? apiCredentialsMode(),
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        ...authHeaders(),
        ...(init?.headers || {}),
      },
    })

    if (!response.ok) throw new Error(`Request failed: ${response.status}`)
    return response.json()
  } catch (error) {
    if (attempt < 1 && typeof window !== 'undefined' && window.location.hostname.endsWith('.onrender.com')) {
      await new Promise((resolve) => setTimeout(resolve, 3000))
      return request<T>(path, init, attempt + 1)
    }
    throw error
  } finally {
    clearTimeout(timer)
  }
}
