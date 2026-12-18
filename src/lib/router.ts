import { useEffect, useState } from 'react'

function currentRoute(): string {
  if (typeof window === 'undefined') return '/'
  return window.location.hash.replace(/^#/, '') || '/'
}

export function useHashRoute(): string {
  const [route, setRoute] = useState(currentRoute)

  useEffect(() => {
    const handleHashChange = () => setRoute(currentRoute())
    window.addEventListener('hashchange', handleHashChange)
    return () => window.removeEventListener('hashchange', handleHashChange)
  }, [])

  return route
}

export function navigate(path: string): void {
  const normalized = path.startsWith('/') ? path : `/${path}`
  if (window.location.hash === `#${normalized}`) return
  window.location.hash = normalized
}

export function trackRoute(key: string): string {
  return `/track/${key}`
}
