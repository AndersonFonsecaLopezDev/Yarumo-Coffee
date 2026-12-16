'use client'

import { useState, useEffect, useSyncExternalStore } from 'react'
import { useI18n } from '@/lib/i18n'

const emptySubscribe = () => () => {}

function useIsMounted() {
  return useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false,
  )
}

function getInitialTheme(): 'light' | 'dark' {
  if (typeof window === 'undefined') return 'light'
  const attr = document.documentElement.getAttribute('data-theme')
  if (attr === 'dark' || attr === 'light') return attr
  try {
    const stored = localStorage.getItem('yarumo-theme')
    if (stored === 'dark' || stored === 'light') return stored
  } catch {}
  const prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches
  return prefersDark ? 'dark' : 'light'
}

export default function ThemeToggle() {
  const isMounted = useIsMounted()
  const { language } = useI18n()
  const [theme, setTheme] = useState<'light' | 'dark'>(getInitialTheme)

  // Sincronizar dinámicamente con el sistema operativo si el usuario aún no ha guardado una elección manual
  useEffect(() => {
    if (typeof window === 'undefined') return
    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)')
    const handleChange = (e: MediaQueryListEvent) => {
      try {
        const stored = localStorage.getItem('yarumo-theme')
        if (!stored) {
          const nextTheme = e.matches ? 'dark' : 'light'
          setTheme(nextTheme)
          document.documentElement.setAttribute('data-theme', nextTheme)
        }
      } catch {}
    }
    mediaQuery.addEventListener('change', handleChange)
    return () => mediaQuery.removeEventListener('change', handleChange)
  }, [])

  function syncThemeColorMeta(nextTheme: 'light' | 'dark') {
    const color = nextTheme === 'dark' ? '#12211c' : '#f7f1e8'
    document.querySelectorAll('meta[name="theme-color"]').forEach((meta) => {
      meta.setAttribute('content', color)
    })
  }

  function toggle() {
    const nextTheme: 'light' | 'dark' = theme === 'dark' ? 'light' : 'dark'
    setTheme(nextTheme)
    document.documentElement.setAttribute('data-theme', nextTheme)
    syncThemeColorMeta(nextTheme)
    try {
      localStorage.setItem('yarumo-theme', nextTheme)
    } catch {}
  }

  if (!isMounted) {
    return (
      <button
        type="button"
        className="theme-toggle-btn"
        disabled
        aria-hidden="true"
        tabIndex={-1}
        style={{ visibility: 'hidden' }}
      >
        <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" />
        <span className="theme-toggle-label">{language === 'en' ? 'Light' : 'Claro'}</span>
      </button>
    )
  }

  const label =
    language === 'en'
      ? theme === 'dark'
        ? 'Dark'
        : 'Light'
      : theme === 'dark'
        ? 'Oscuro'
        : 'Claro'
  const title =
    language === 'en'
      ? theme === 'dark'
        ? 'Switch to light mode'
        : 'Switch to dark mode'
      : theme === 'dark'
        ? 'Cambiar a modo claro'
        : 'Cambiar a modo oscuro'
  const ariaLabel =
    language === 'en'
      ? `${title}. Current mode: ${label}`
      : `${title}. Modo actual: ${label}`

  return (
    <button
      type="button"
      className="theme-toggle-btn"
      onClick={toggle}
      title={title}
      aria-label={ariaLabel}
    >
      {theme === 'dark' ? (
        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
        </svg>
      ) : (
        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <circle cx="12" cy="12" r="5" />
          <line x1="12" y1="1" x2="12" y2="3" />
          <line x1="12" y1="21" x2="12" y2="23" />
          <line x1="4.22" y1="4.22" x2="5.64" y2="5.64" />
          <line x1="18.36" y1="18.36" x2="19.78" y2="19.78" />
          <line x1="1" y1="12" x2="3" y2="12" />
          <line x1="21" y1="12" x2="23" y2="12" />
          <line x1="4.22" y1="19.78" x2="5.64" y2="18.36" />
          <line x1="18.36" y1="5.64" x2="19.78" y2="4.22" />
        </svg>
      )}
      <span className="theme-toggle-label">{label}</span>
    </button>
  )
}
