const memory = new Map<string, string>()
const memoryOnly = new Set<string>()
let listeningForStorage = false

function listenForStorageChanges() {
  if (listeningForStorage || typeof window === 'undefined') return
  window.addEventListener('storage', (event) => {
    if (event.key === null) {
      memory.clear()
      memoryOnly.clear()
    } else if (event.newValue === null) {
      memory.delete(event.key)
      memoryOnly.delete(event.key)
    } else {
      memory.set(event.key, event.newValue)
      memoryOnly.delete(event.key)
    }
  })
  listeningForStorage = true
}

export function getStoredItem(key: string): string | null {
  listenForStorageChanges()
  try {
    const value = window.localStorage.getItem(key)
    if (value !== null) {
      memory.set(key, value)
      memoryOnly.delete(key)
      return value
    }
    return memoryOnly.has(key) ? memory.get(key) ?? null : null
  } catch {
    return memory.get(key) ?? null
  }
}

export function setStoredItem(key: string, value: string): void {
  listenForStorageChanges()
  memory.set(key, value)
  try {
    window.localStorage.setItem(key, value)
    memoryOnly.delete(key)
  } catch {
    memoryOnly.add(key)
  }
}

export function removeStoredItem(key: string): void {
  listenForStorageChanges()
  memory.delete(key)
  memoryOnly.delete(key)
  try {
    window.localStorage.removeItem(key)
  } catch {
    // The in-memory copy is already cleared.
  }
}
