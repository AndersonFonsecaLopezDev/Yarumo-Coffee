'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

/**
 * Normaliza cadenas de texto para búsquedas insensibles a mayúsculas, minúsculas,
 * tildes y caracteres diacríticos (ej: "café" == "cafe").
 */
export function normalizeText(text?: string | null): string {
  if (!text) return ''
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
}

function readFiltersFromSearch<T extends Record<string, string>>(
  prefix: string,
  defaults: T,
  search: string,
): T {
  const params = new URLSearchParams(search)
  const initial = { ...defaults }
  for (const key of Object.keys(defaults) as Array<keyof T>) {
    const paramKey = prefix ? `${prefix}_${String(key)}` : String(key)
    const val = params.get(paramKey)
    if (val !== null && val !== undefined) {
      initial[key] = val as T[keyof T]
    }
  }
  return initial
}

/**
 * Hook reutilizable para gestionar filtros sincronizados bidireccionalmente con los
 * parámetros de búsqueda (query params) de la URL sin recargar la página.
 */
export function useUrlFilters<T extends Record<string, string>>(
  prefix: string,
  defaults: T,
) {
  const [stableDefaults] = useState<T>(() => ({ ...defaults }))
  const didHydrateRef = useRef(false)
  const [filters, setFiltersState] = useState<T>(() => ({ ...stableDefaults }))

  // Hidratar desde la URL tras el montaje en cliente y escuchar navegación popstate
  useEffect(() => {
    if (typeof window === 'undefined') return

    const syncFromLocation = () => {
      const next = readFiltersFromSearch(prefix, stableDefaults, window.location.search)
      setFiltersState(next)
    }

    void Promise.resolve().then(() => {
      syncFromLocation()
      didHydrateRef.current = true
    })

    window.addEventListener('popstate', syncFromLocation)
    return () => {
      window.removeEventListener('popstate', syncFromLocation)
    }
  }, [prefix, stableDefaults])

  // Sincronizar cambios de estado hacia la URL preservando history.state
  useEffect(() => {
    if (typeof window === 'undefined' || !didHydrateRef.current) return
    const url = new URL(window.location.href)
    let changed = false

    for (const [k, v] of Object.entries(filters)) {
      const paramKey = prefix ? `${prefix}_${k}` : k
      const currentParam = url.searchParams.get(paramKey)
      if (v && v !== stableDefaults[k]) {
        if (currentParam !== v) {
          url.searchParams.set(paramKey, v)
          changed = true
        }
      } else if (currentParam !== null) {
        url.searchParams.delete(paramKey)
        changed = true
      }
    }

    if (changed) {
      window.history.replaceState(
        window.history.state,
        '',
        `${url.pathname}${url.search}${url.hash}`,
      )
    }
  }, [filters, prefix, stableDefaults])

  const setFilter = useCallback(<K extends keyof T>(key: K, value: T[K]) => {
    didHydrateRef.current = true
    setFiltersState((prev) => ({ ...prev, [key]: value }))
  }, [])

  const setMultipleFilters = useCallback((partial: Partial<T>) => {
    didHydrateRef.current = true
    setFiltersState((prev) => ({ ...prev, ...partial }))
  }, [])

  const resetFilters = useCallback(() => {
    didHydrateRef.current = true
    setFiltersState({ ...stableDefaults })
  }, [stableDefaults])

  const activeCount = useMemo(() => {
    let count = 0
    for (const key of Object.keys(stableDefaults) as Array<keyof T>) {
      if (filters[key] !== stableDefaults[key]) {
        count++
      }
    }
    return count
  }, [filters, stableDefaults])

  const hasActiveFilters = activeCount > 0

  return {
    filters,
    setFilter,
    setMultipleFilters,
    resetFilters,
    hasActiveFilters,
    activeCount,
  }
}

/**
 * Hook para añadir debounce a valores que cambian frecuentemente (ej: inputs de búsqueda).
 */
export function useDebouncedValue<T>(value: T, delayMs: number = 250): T {
  const [debouncedValue, setDebouncedValue] = useState<T>(value)

  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedValue(value)
    }, delayMs)

    return () => {
      clearTimeout(handler)
    }
  }, [value, delayMs])

  return debouncedValue
}
