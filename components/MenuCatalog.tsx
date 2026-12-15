'use client'

import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react'
import Image from 'next/image'
import dynamic from 'next/dynamic'
import type {
  MenuItem,
  MenuCategory,
  CartItem,
  TableOrder,
  MenuItemOptionChoice,
  MenuItemOptionGroup,
} from '@/lib/types'
import { createClient } from '@/lib/supabase/client'
import { ArCubeIcon, CategoryIcon, SearchIcon } from '@/components/icons/CategoryIcons'
import { ProductPlaceholder } from '@/components/ProductPlaceholder'
import { useI18n } from '@/lib/i18n'
import { normalizeText } from '@/lib/filters'
import { formatCop } from '@/lib/format'

export type { MenuItem, MenuCategory, CartItem, MenuItemOptionChoice, MenuItemOptionGroup }

const OrderCart = dynamic(() => import('./OrderCart'), { ssr: false })
const GalleryModal = dynamic(() => import('./GalleryModal'), { ssr: false })
const ProductArModal = dynamic(() => import('./ProductArModal'), { ssr: false })
const CustomerOrderTracker = dynamic(() => import('./CustomerOrderTracker'), { ssr: false })

type MenuCatalogProps = {
  initialMenu: MenuItem[]
  initialCategories: MenuCategory[]
  table: { id: string; label: string } | null
  mesaToken: string | null
  whatsappDeliveryNumber: string
  initialItemId?: string
  requestedItemRequest?: { id: string; nonce: number } | null
  estimatedWaitTime?: string
}

const CART_STORAGE_KEY_V1 = 'yarumo_customer_cart_v1'
const CART_STORAGE_KEY = 'yarumo_customer_cart_v2'
const FAVORITES_STORAGE_KEY = 'yarumo_user_favorites'
const MAX_LINE_QTY = 20

function generateLineId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return `line-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`
}

function normalizeChoiceIds(ids?: string[]): string[] {
  if (!Array.isArray(ids)) return []
  return Array.from(new Set(ids.filter((x) => typeof x === 'string' && x.length > 0))).sort()
}

function reconcileCartItems(rawItems: unknown[], menu: MenuItem[]): CartItem[] {
  const menuById = new Map(menu.map((m) => [m.id, m]))
  const reconciled: CartItem[] = []

  for (const raw of rawItems) {
    if (!raw || typeof raw !== 'object') continue
    const entry = raw as Partial<CartItem>
    if (!entry.item || typeof entry.item !== 'object' || typeof entry.item.id !== 'string') continue

    const qty = typeof entry.quantity === 'number' && Number.isFinite(entry.quantity)
      ? Math.min(MAX_LINE_QTY, Math.max(1, Math.floor(entry.quantity)))
      : 1

    const liveItem = menuById.get(entry.item.id)
    // Si hay catálogo cargado y el producto ya no está en el catálogo activo, omitirlo salvo mocks sintéticos
    const item = liveItem ?? (menu.length === 0 ? (entry.item as MenuItem) : null)
    if (!item) continue

    const choiceIds = normalizeChoiceIds(entry.selectedChoiceIds)
    let resolvedChoices: MenuItemOptionChoice[] = []
    let delta = 0

    if (liveItem && choiceIds.length > 0 && Array.isArray(liveItem.option_groups)) {
      const choiceMap = new Map<string, MenuItemOptionChoice>()
      for (const grp of liveItem.option_groups) {
        for (const ch of grp.choices || []) {
          choiceMap.set(ch.id, ch)
        }
      }
      resolvedChoices = choiceIds
        .map((id) => choiceMap.get(id))
        .filter((ch): ch is MenuItemOptionChoice => Boolean(ch))
      delta = resolvedChoices.reduce((sum, ch) => sum + (ch.price_delta_cop || 0), 0)
    } else if (!liveItem && Array.isArray(entry.selectedChoices)) {
      resolvedChoices = entry.selectedChoices
      delta = resolvedChoices.reduce((sum, ch) => sum + (ch.price_delta_cop || 0), 0)
    }

    const effectivePrice = liveItem
      ? liveItem.price_cop + delta
      : typeof entry.effectivePrice === 'number' && Number.isFinite(entry.effectivePrice) && entry.effectivePrice >= 0
        ? entry.effectivePrice
        : item.price_cop + delta

    reconciled.push({
      id: typeof entry.id === 'string' && entry.id ? entry.id : generateLineId(),
      item,
      quantity: qty,
      notes: typeof entry.notes === 'string' ? entry.notes.slice(0, 200) : '',
      selectedChoiceIds: liveItem ? resolvedChoices.map((c) => c.id).sort() : choiceIds,
      selectedChoices: resolvedChoices,
      effectivePrice,
    })
  }

  return reconciled
}

// Componente para resaltar coincidencias en la búsqueda sin desfase por espacios o tildes
function HighlightMatch({ text, query }: { text: string; query: string }) {
  const trimmedQuery = query.trim()
  if (!trimmedQuery) return <>{text}</>

  const normQuery = normalizeText(trimmedQuery)
  if (!normQuery) return <>{text}</>

  const rawNorm = text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')

  const matchIndex = rawNorm.indexOf(normQuery)
  if (matchIndex === -1) return <>{text}</>

  const before = text.slice(0, matchIndex)
  const matched = text.slice(matchIndex, matchIndex + normQuery.length)
  const after = text.slice(matchIndex + normQuery.length)

  return (
    <>
      {before}
      <mark style={{ background: 'rgba(217, 232, 106, 0.45)', color: 'inherit', borderRadius: 3, padding: '0 2px' }}>
        {matched}
      </mark>
      {after}
    </>
  )
}

function getProductTags(item: MenuItem): string[] {
  return Array.isArray(item.tags) ? item.tags : []
}

function hasRequiredOptionGroups(item: MenuItem): boolean {
  return Boolean(item.option_groups?.some((g) => g.required && (g.choices?.length ?? 0) > 0))
}

function hasAnyOptionGroups(item: MenuItem): boolean {
  return Boolean(item.option_groups?.some((g) => (g.choices?.length ?? 0) > 0))
}

export default function MenuCatalog({
  initialMenu,
  initialCategories,
  table,
  mesaToken,
  whatsappDeliveryNumber,
  initialItemId,
  requestedItemRequest,
  estimatedWaitTime,
}: MenuCatalogProps) {
  const { t, language } = useI18n()
  const [supabase] = useState(() => createClient())
  const [query, setQuery] = useState('')
  const deferredQuery = useDeferredValue(query)
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>('all')
  const [galleryItem, setGalleryItem] = useState<MenuItem | null>(() => {
    if (initialItemId) {
      return initialMenu.find((it) => it.id === initialItemId || it.slug === initialItemId) || null
    }
    return null
  })
  const [arItem, setArItem] = useState<MenuItem | null>(null)
  const [deepLinkNotice, setDeepLinkNotice] = useState<string>('')
  const [favorites, setFavorites] = useState<Set<string>>(() => new Set())
  const [cart, setCart] = useState<CartItem[]>([])
  const [storageHydrated, setStorageHydrated] = useState(false)
  const [tableOrders, setTableOrders] = useState<TableOrder[]>([])
  const [toastMessage, setToastMessage] = useState<string>('')
  const toastTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    return () => {
      if (toastTimeoutRef.current) {
        clearTimeout(toastTimeoutRef.current)
      }
    }
  }, [])

  // Hidratación segura de favoritos y carrito en cliente (evita Hydration Mismatch SSR y reconcilia precios)
  useEffect(() => {
    if (typeof window === 'undefined') return
    let active = true

    void Promise.resolve().then(() => {
      if (!active) return
      try {
        const rawFavs = localStorage.getItem(FAVORITES_STORAGE_KEY)
        if (rawFavs) {
          const parsedFavs = JSON.parse(rawFavs)
          if (Array.isArray(parsedFavs)) {
            setFavorites(new Set(parsedFavs.filter((id): id is string => typeof id === 'string')))
          }
        }
      } catch {}

      try {
        const now = Date.now()
        const rawV2 = localStorage.getItem(CART_STORAGE_KEY)
        if (rawV2) {
          const parsed = JSON.parse(rawV2)
          if (parsed?.savedAt && now - parsed.savedAt > 24 * 60 * 60 * 1000) {
            localStorage.removeItem(CART_STORAGE_KEY)
          } else if (Array.isArray(parsed?.items)) {
            setCart(reconcileCartItems(parsed.items, initialMenu))
          }
        } else {
          const rawV1 = localStorage.getItem(CART_STORAGE_KEY_V1)
          if (rawV1) {
            const parsedV1 = JSON.parse(rawV1)
            if (
              parsedV1?.savedAt &&
              now - parsedV1.savedAt <= 24 * 60 * 60 * 1000 &&
              Array.isArray(parsedV1.items)
            ) {
              setCart(reconcileCartItems(parsedV1.items, initialMenu))
              try {
                localStorage.removeItem(CART_STORAGE_KEY_V1)
              } catch {}
            }
          }
        }
      } catch {}

      setStorageHydrated(true)
    })

    return () => {
      active = false
    }
  }, [initialMenu])

  useEffect(() => {
    if (!storageHydrated) return
    try {
      localStorage.setItem(
        CART_STORAGE_KEY,
        JSON.stringify({
          version: 2,
          savedAt: Date.now(),
          items: cart,
        }),
      )
    } catch {}
  }, [cart, storageHydrated])

  // Referencia a las pestañas para navegación por teclado ARIA y carrusel
  const tabsContainerRef = useRef<HTMLDivElement>(null)
  const [canScrollLeft, setCanScrollLeft] = useState(false)
  const [canScrollRight, setCanScrollRight] = useState(false)
  const [hasAnyOverflow, setHasAnyOverflow] = useState(false)

  const updateScrollState = useCallback(() => {
    const el = tabsContainerRef.current
    if (!el) return
    const { scrollLeft, scrollWidth, clientWidth } = el
    const overflows = scrollWidth > clientWidth + 2
    setHasAnyOverflow(overflows)
    setCanScrollLeft(scrollLeft > 2)
    setCanScrollRight(scrollLeft + clientWidth < scrollWidth - 2)
  }, [])

  useEffect(() => {
    const el = tabsContainerRef.current
    if (!el) return

    updateScrollState()
    el.addEventListener('scroll', updateScrollState, { passive: true })

    const ro = new ResizeObserver(() => {
      updateScrollState()
    })
    ro.observe(el)

    const handleWheel = (e: WheelEvent) => {
      if (el.scrollWidth <= el.clientWidth) return
      if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
        const canScroll =
          (e.deltaY > 0 && el.scrollLeft + el.clientWidth < el.scrollWidth - 1) ||
          (e.deltaY < 0 && el.scrollLeft > 1)
        if (canScroll) {
          e.preventDefault()
          el.scrollLeft += e.deltaY
        }
      }
    }

    el.addEventListener('wheel', handleWheel, { passive: false })

    return () => {
      el.removeEventListener('scroll', updateScrollState)
      el.removeEventListener('wheel', handleWheel)
      ro.disconnect()
    }
  }, [updateScrollState, favorites.size, initialCategories.length])

  const scrollCategory = (direction: 'left' | 'right') => {
    const el = tabsContainerRef.current
    if (!el) return
    const scrollAmount = Math.round(el.clientWidth * 0.75)
    el.scrollBy({
      left: direction === 'left' ? -scrollAmount : scrollAmount,
      behavior: 'smooth',
    })
  }

  const cartQuantityMap = useMemo(() => {
    const map = new Map<string, number>()
    for (const entry of cart) {
      if (!entry?.item?.id) continue
      const current = map.get(entry.item.id) || 0
      map.set(entry.item.id, current + entry.quantity)
    }
    return map
  }, [cart])

  // Abrir producto solicitado desde una promoción destacada
  useEffect(() => {
    if (!requestedItemRequest?.id) return
    const foundItem = initialMenu.find(
      (it) => it.id === requestedItemRequest.id || it.slug === requestedItemRequest.id,
    )
    if (!foundItem) return

    const timer = setTimeout(() => {
      setGalleryItem(foundItem)
      const el = document.getElementById(`item-${foundItem.id}`)
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' })
      }
    }, 20)

    return () => clearTimeout(timer)
  }, [requestedItemRequest, initialMenu])

  // Deep link: abrir GalleryModal por initialItemId o ?item=id
  useEffect(() => {
    if (typeof window === 'undefined') return
    const params = new URLSearchParams(window.location.search)
    const urlItemId = params.get('item')
    const targetItemId = initialItemId || urlItemId

    if (targetItemId) {
      const foundItem = initialMenu.find(
        (it) => it.id === targetItemId || (it.slug && it.slug === targetItemId),
      )

      if (foundItem) {
        const timer = setTimeout(() => {
          setGalleryItem(foundItem)
          const el = document.getElementById(`item-${foundItem.id}`)
          if (el) {
            el.scrollIntoView({ behavior: 'smooth', block: 'center' })
          }
        }, 50)

        if (urlItemId) {
          params.delete('item')
          const remainingQuery = params.toString()
          const newUrl = `${window.location.pathname}${remainingQuery ? `?${remainingQuery}` : ''}${window.location.hash || ''}`
          window.history.replaceState(window.history.state, '', newUrl)
        }
        return () => clearTimeout(timer)
      } else {
        const timer = setTimeout(() => {
          setDeepLinkNotice(t('item_unavailable'))
        }, 50)
        const clearNotice = setTimeout(() => setDeepLinkNotice(''), 4500)
        return () => {
          clearTimeout(timer)
          clearTimeout(clearNotice)
        }
      }
    }
  }, [initialItemId, initialMenu, t])

  const toggleFavorite = useCallback((itemId: string) => {
    setFavorites((prev) => {
      const next = new Set(prev)
      if (next.has(itemId)) {
        next.delete(itemId)
      } else {
        next.add(itemId)
      }
      if (next.size === 0) {
        setSelectedCategoryId((curr) => (curr === 'favorites' ? 'all' : curr))
      }
      try {
        localStorage.setItem(FAVORITES_STORAGE_KEY, JSON.stringify(Array.from(next)))
      } catch {}
      return next
    })
  }, [])

  // Cargar comandas en tiempo real si hay mesa activa (clave estable por table?.id)
  const fetchTableOrders = useCallback(
    async (tableId: string, token: string) => {
      try {
        const { data, error } = await supabase.rpc('get_table_orders', {
          p_table_id: tableId,
          p_table_token: token,
        })
        if (!error && data) {
          setTableOrders(data as TableOrder[])
        }
      } catch {}
    },
    [supabase],
  )

  const activeTableId = table?.id ?? null

  const handleOrdersRefresh = useCallback(() => {
    if (activeTableId && mesaToken) {
      void fetchTableOrders(activeTableId, mesaToken)
    }
  }, [activeTableId, mesaToken, fetchTableOrders])

  useEffect(() => {
    let active = true
    if (!table?.id || !mesaToken) return
    const tableId = table.id

    void Promise.resolve().then(() => {
      if (active) void fetchTableOrders(tableId, mesaToken)
    })

    const channel = supabase
      .channel(`catalog-table-orders-${tableId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'order_requests',
          filter: `table_id=eq.${tableId}`,
        },
        () => {
          if (active) void fetchTableOrders(tableId, mesaToken)
        },
      )
      .subscribe()

    return () => {
      active = false
      void supabase.removeChannel(channel)
    }
  }, [table?.id, mesaToken, fetchTableOrders, supabase])

  const latestOrder = useMemo(() => {
    if (!tableOrders.length) return null
    const inFlight = tableOrders.find(
      (o) => o.status === 'pending' || o.status === 'acknowledged' || o.status === 'preparing',
    )
    return inFlight || tableOrders[0]
  }, [tableOrders])

  // Conteos por categoría y productos con 3D/AR para escaneo rápido en móvil
  const { categoryCounts, arItemsCount } = useMemo(() => {
    const counts = new Map<string, number>()
    let arCount = 0
    for (const item of initialMenu) {
      if (item.model_glb_url) arCount += 1
      if (item.category_id) {
        counts.set(item.category_id, (counts.get(item.category_id) || 0) + 1)
      }
      if (item.category) {
        counts.set(item.category, (counts.get(item.category) || 0) + 1)
      }
    }
    return { categoryCounts: counts, arItemsCount: arCount }
  }, [initialMenu])

  // Filtrado del menú por categoría y búsqueda bilingüe insensible a tildes
  const filteredMenu = useMemo(() => {
    const normalizedQuery = normalizeText(deferredQuery)

    return initialMenu.filter((item) => {
      if (selectedCategoryId === 'favorites') {
        if (!favorites.has(item.id)) return false
      } else if (selectedCategoryId === 'ar_3d') {
        if (!item.model_glb_url) return false
      } else if (selectedCategoryId !== 'all') {
        const matchesCategoryId = item.category_id === selectedCategoryId
        const matchesCategoryName = item.category === selectedCategoryId
        if (!matchesCategoryId && !matchesCategoryName) {
          return false
        }
      }

      if (!normalizedQuery) return true

      const fields = [
        item.name,
        item.name_en,
        item.description,
        item.description_en,
        item.category,
        ...(item.tags || []),
      ]
      return fields.some((f) => normalizeText(f).includes(normalizedQuery))
    })
  }, [initialMenu, deferredQuery, selectedCategoryId, favorites])

  // Si hay búsqueda sin resultados dentro de una categoría, calcular coincidencias en toda la carta
  const globalQueryMatchCount = useMemo(() => {
    const normalizedQuery = normalizeText(deferredQuery)
    if (!normalizedQuery || selectedCategoryId === 'all' || filteredMenu.length > 0) {
      return 0
    }
    let count = 0
    for (const item of initialMenu) {
      const fields = [
        item.name,
        item.name_en,
        item.description,
        item.description_en,
        item.category,
        ...(item.tags || []),
      ]
      if (fields.some((f) => normalizeText(f).includes(normalizedQuery))) {
        count += 1
      }
    }
    return count
  }, [initialMenu, deferredQuery, selectedCategoryId, filteredMenu.length])

  const hasActiveFilter = selectedCategoryId !== 'all' || query.trim().length > 0

  const addToCart = useCallback(
    (
      item: MenuItem,
      customNotes = '',
      extraPrice = 0,
      choiceIds: string[] = [],
      choices: MenuItemOptionChoice[] = [],
    ) => {
      const normalizedIds = normalizeChoiceIds(choiceIds)
      setCart((prev) => {
        const targetNotes = customNotes.trim().slice(0, 150)
        const effectivePrice = item.price_cop + (extraPrice > 0 ? extraPrice : 0)
        const idx = prev.findIndex(
          (entry) =>
            entry.item.id === item.id &&
            (entry.notes || '').trim() === targetNotes &&
            JSON.stringify(normalizeChoiceIds(entry.selectedChoiceIds)) === JSON.stringify(normalizedIds),
        )
        if (idx >= 0) {
          const copy = [...prev]
          copy[idx] = { ...copy[idx], quantity: Math.min(MAX_LINE_QTY, copy[idx].quantity + 1) }
          return copy
        }
        return [
          ...prev,
          {
            id: generateLineId(),
            item,
            quantity: 1,
            notes: targetNotes,
            selectedChoiceIds: normalizedIds,
            selectedChoices: choices,
            effectivePrice,
          },
        ]
      })
      if (toastTimeoutRef.current) {
        clearTimeout(toastTimeoutRef.current)
      }
      const localizedName = language === 'en' && item.name_en ? item.name_en : item.name
      setToastMessage(`✓ ${localizedName} ${t('toast_item_added')}`)
      toastTimeoutRef.current = setTimeout(() => {
        setToastMessage('')
        toastTimeoutRef.current = null
      }, 2400)
    },
    [t, language],
  )

  const updateCartQuantityByProduct = useCallback(
    (productId: string, delta: number) => {
      setCart((prev) => {
        let targetIdx = -1
        for (let i = prev.length - 1; i >= 0; i--) {
          if (prev[i].item.id === productId) {
            targetIdx = i
            break
          }
        }

        if (targetIdx === -1) {
          if (delta > 0) {
            const item = initialMenu.find((it) => it.id === productId)
            if (!item) return prev
            return [
              ...prev,
              {
                id: generateLineId(),
                item,
                quantity: 1,
                notes: '',
                effectivePrice: item.price_cop,
              },
            ]
          }
          return prev
        }

        const target = prev[targetIdx]
        const nextQty = Math.min(MAX_LINE_QTY, target.quantity + delta)
        const copy = [...prev]

        if (nextQty > 0) {
          copy[targetIdx] = { ...target, quantity: nextQty }
          return copy
        }

        copy.splice(targetIdx, 1)
        return copy
      })
    },
    [initialMenu],
  )

  const updateCartQuantity = useCallback((lineIdOrIndex: number | string, delta: number) => {
    setCart((prev) =>
      prev
        .map((entry, idx) => {
          const matches =
            typeof lineIdOrIndex === 'number'
              ? idx === lineIdOrIndex
              : entry.id === lineIdOrIndex || (entry.id == null && entry.item.id === lineIdOrIndex)
          if (matches) {
            const nextQty = Math.min(MAX_LINE_QTY, entry.quantity + delta)
            return nextQty > 0 ? { ...entry, quantity: nextQty } : null
          }
          return entry
        })
        .filter(Boolean) as CartItem[],
    )
  }, [])

  const updateCartItemNotes = useCallback((lineIdOrIndex: number | string, notes: string) => {
    setCart((prev) =>
      prev.map((entry, idx) => {
        const matches =
          typeof lineIdOrIndex === 'number'
            ? idx === lineIdOrIndex
            : entry.id === lineIdOrIndex || (entry.id == null && entry.item.id === lineIdOrIndex)
        return matches ? { ...entry, notes: notes.slice(0, 150) } : entry
      }),
    )
  }, [])

  const removeCartItem = useCallback((lineIdOrIndex: number | string) => {
    setCart((prev) =>
      prev.filter((entry, idx) => {
        return typeof lineIdOrIndex === 'number'
          ? idx !== lineIdOrIndex
          : entry.id !== lineIdOrIndex && (entry.id != null || entry.item.id !== lineIdOrIndex)
      }),
    )
  }, [])

  const clearCart = useCallback(() => {
    setCart([])
  }, [])

  const handleSelectCategory = (catId: string, event: React.MouseEvent<HTMLButtonElement>) => {
    setSelectedCategoryId(catId)
    event.currentTarget.scrollIntoView({
      behavior: 'smooth',
      inline: 'center',
      block: 'nearest',
    })
  }

  const handleTabKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    const tabs = Array.from(tabsContainerRef.current?.querySelectorAll<HTMLButtonElement>('[role="tab"]') || [])
    const currentIndex = tabs.findIndex((el) => el === document.activeElement)
    if (currentIndex === -1) return

    let nextIndex = currentIndex
    if (event.key === 'ArrowRight') {
      nextIndex = (currentIndex + 1) % tabs.length
    } else if (event.key === 'ArrowLeft') {
      nextIndex = (currentIndex - 1 + tabs.length) % tabs.length
    } else if (event.key === 'Home') {
      nextIndex = 0
    } else if (event.key === 'End') {
      nextIndex = tabs.length - 1
    } else {
      return
    }

    event.preventDefault()
    tabs[nextIndex]?.focus()
    tabs[nextIndex]?.click()
  }

  return (
    <>
      {table && mesaToken && latestOrder && <CustomerOrderTracker latestOrder={latestOrder} />}

      <section className="catalog-section" id="menu" aria-label={t('catalog_aria')}>
        <div className="catalog-header">
          <div>
            <span className="eyebrow">{t('catalog_eyebrow')}</span>
            <h2>{t('catalog_title')}</h2>
          </div>
        </div>

        {deepLinkNotice && (
          <div
            className="catalog-deeplink-notice alert alert-warning"
            role="status"
            aria-live="polite"
            style={{
              maxWidth: 640,
              margin: '0 auto 18px',
              padding: '12px 18px',
              borderRadius: 12,
              textAlign: 'center',
              fontWeight: 500,
            }}
          >
            <span>⚠️ {deepLinkNotice}</span>
          </div>
        )}

        <div className="sticky-filter-wrapper">
          <div className="filter-bar">
            <div className="search-container">
              <div className="search-input-wrap">
                <SearchIcon size={18} className="search-input-icon" />
                <input
                  type="search"
                  placeholder={t('search_placeholder')}
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  aria-label={t('search_aria')}
                />
                {query && (
                  <button
                    type="button"
                    className="search-clear-btn"
                    onClick={() => setQuery('')}
                    aria-label={t('clear_search')}
                  >
                    ✕
                  </button>
                )}
              </div>
            </div>

            <div
              className={`category-scroll-container ${hasAnyOverflow ? 'has-any-overflow' : ''} ${canScrollLeft ? 'has-overflow-left' : ''} ${canScrollRight ? 'has-overflow-right' : ''}`}
            >
              {canScrollLeft && (
                <button
                  type="button"
                  className="category-scroll-btn category-scroll-left"
                  onClick={() => scrollCategory('left')}
                  aria-label={language === 'en' ? 'Previous categories' : 'Categorías anteriores'}
                  tabIndex={-1}
                >
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <polyline points="15 18 9 12 15 6" />
                  </svg>
                </button>
              )}

              <div
                className="category-tabs"
                role="tablist"
                aria-label={t('catalog_aria')}
                ref={tabsContainerRef}
                onKeyDown={handleTabKeyDown}
              >
                <button
                  type="button"
                  role="tab"
                  id="tab-all"
                  aria-selected={selectedCategoryId === 'all'}
                  aria-controls="panel-menu"
                  tabIndex={selectedCategoryId === 'all' ? 0 : -1}
                  className={`category-tab ${selectedCategoryId === 'all' ? 'active' : ''}`}
                  onClick={(e) => handleSelectCategory('all', e)}
                >
                  <CategoryIcon category="Todos" size={17} />
                  <span>{t('tab_all')}</span>
                  {initialMenu.length > 0 && (
                    <span className="category-tab-count" aria-hidden="true">
                      {initialMenu.length}
                    </span>
                  )}
                </button>
                {arItemsCount > 0 && (
                  <button
                    type="button"
                    role="tab"
                    id="tab-ar_3d"
                    aria-selected={selectedCategoryId === 'ar_3d'}
                    aria-controls="panel-menu"
                    tabIndex={selectedCategoryId === 'ar_3d' ? 0 : -1}
                    className={`category-tab category-tab-ar ${selectedCategoryId === 'ar_3d' ? 'active' : ''}`}
                    onClick={(e) => handleSelectCategory('ar_3d', e)}
                  >
                    <ArCubeIcon size={16} />
                    <span>{t('tab_ar_3d')}</span>
                    <span className="category-tab-count" aria-hidden="true">
                      {arItemsCount}
                    </span>
                  </button>
                )}
                {favorites.size > 0 && (
                  <button
                    type="button"
                    role="tab"
                    id="tab-favorites"
                    aria-selected={selectedCategoryId === 'favorites'}
                    aria-controls="panel-menu"
                    tabIndex={selectedCategoryId === 'favorites' ? 0 : -1}
                    className={`category-tab ${selectedCategoryId === 'favorites' ? 'active' : ''}`}
                    onClick={(e) => handleSelectCategory('favorites', e)}
                  >
                    <CategoryIcon category="Favoritos" size={17} />
                    <span>
                      {t('tab_favorites')} ({favorites.size})
                    </span>
                  </button>
                )}
                {initialCategories.map((cat) => {
                  const catCount = categoryCounts.get(cat.id) ?? categoryCounts.get(cat.name) ?? 0
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      role="tab"
                      id={`tab-${cat.id}`}
                      aria-selected={selectedCategoryId === cat.id}
                      aria-controls="panel-menu"
                      tabIndex={selectedCategoryId === cat.id ? 0 : -1}
                      className={`category-tab ${selectedCategoryId === cat.id ? 'active' : ''}`}
                      onClick={(e) => handleSelectCategory(cat.id, e)}
                    >
                      <CategoryIcon category={cat.name} slug={cat.slug} icon={cat.icon} size={17} />
                      <span>{language === 'en' && cat.name_en ? cat.name_en : cat.name}</span>
                      {catCount > 0 && (
                        <span className="category-tab-count" aria-hidden="true">
                          {catCount}
                        </span>
                      )}
                    </button>
                  )
                })}
              </div>

              {canScrollRight && (
                <button
                  type="button"
                  className="category-scroll-btn category-scroll-right"
                  onClick={() => scrollCategory('right')}
                  aria-label={language === 'en' ? 'Next categories' : 'Siguientes categorías'}
                  tabIndex={-1}
                >
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <polyline points="9 18 15 12 9 6" />
                  </svg>
                </button>
              )}
            </div>
          </div>
        </div>

        {initialMenu.length > 0 && (
          <div className="catalog-results-bar" role="status" aria-live="polite">
            <span className="catalog-results-count">
              {t('showing_items')} <strong>{filteredMenu.length}</strong> {t('of_items')} {initialMenu.length} {t('products')}
            </span>
            {hasActiveFilter && (
              <button
                type="button"
                className="catalog-reset-btn"
                onClick={() => {
                  setQuery('')
                  setSelectedCategoryId('all')
                }}
              >
                {t('clear_filters')}
              </button>
            )}
          </div>
        )}

        <div
          id="panel-menu"
          role="tabpanel"
          aria-labelledby={selectedCategoryId === 'all' ? 'tab-all' : `tab-${selectedCategoryId}`}
        >
          {filteredMenu.length === 0 ? (
            <div className="catalog-empty-state">
              <p className="catalog-empty-text">
                {selectedCategoryId === 'favorites' ? t('no_favorites') : t('no_results')}
              </p>
              <div className="catalog-empty-actions">
                {globalQueryMatchCount > 0 && (
                  <button
                    type="button"
                    className="service-btn primary"
                    onClick={() => setSelectedCategoryId('all')}
                  >
                    {t('search_all_categories_prefix')} ({globalQueryMatchCount})
                  </button>
                )}
                <button
                  type="button"
                  className="service-btn"
                  onClick={() => {
                    setQuery('')
                    setSelectedCategoryId('all')
                  }}
                >
                  {t('view_all_products')}
                </button>
              </div>
            </div>
          ) : (
            <div className="menu-grid">
              {filteredMenu.map((item) => {
                const isFav = favorites.has(item.id)
                const hasGallery = (item.gallery_urls?.length ?? 0) > 0
                const tags = getProductTags(item)
                const cartQty = cartQuantityMap.get(item.id) || 0
                const displayName = language === 'en' && item.name_en ? item.name_en : item.name
                const displayDesc = language === 'en' && item.description_en ? item.description_en : item.description
                const matchedCat = initialCategories.find(
                  (c) => (item.category_id && c.id === item.category_id) || c.name === item.category,
                )
                const displayCategory =
                  language === 'en' && matchedCat?.name_en ? matchedCat.name_en : item.category
                const requiresModal = hasRequiredOptionGroups(item)
                const isCustomizable = hasAnyOptionGroups(item)

                return (
                  <article
                    key={item.id}
                    className={`item-card ${cartQty > 0 ? 'is-in-cart' : ''}`}
                    id={`item-${item.id}`}
                  >
                    {cartQty > 0 && (
                      <span className="item-in-cart-pill" aria-label={`${cartQty} ${t('in_order')}`}>
                        ✓ {cartQty} {t('in_order')}
                      </span>
                    )}

                    {item.image_url ? (
                      <div
                        className="item-media"
                        onClick={() => setGalleryItem(item)}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault()
                            setGalleryItem(item)
                          }
                        }}
                        aria-label={`${t('media_details_aria_prefix')} ${displayName}`}
                      >
                        <Image
                          src={item.image_url}
                          alt={displayName}
                          fill
                          sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 360px"
                          loading="lazy"
                          placeholder="blur"
                          blurDataURL="data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iOCIgaGVpZ2h0PSI2IiB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciPjxyZWN0IHdpZHRoPSI4IiBoZWlnaHQ9IjYiIGZpbGw9IiMxODM2MmYiLz48L3N2Zz4="
                        />
                        <span className="item-badge-category">{displayCategory}</span>
                        {hasGallery && (
                          <span className="item-gallery-badge">
                            📷 +{item.gallery_urls?.length ?? 0}
                          </span>
                        )}
                      </div>
                    ) : (
                      <div
                        className="item-media"
                        onClick={() => setGalleryItem(item)}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault()
                            setGalleryItem(item)
                          }
                        }}
                        aria-label={`${t('media_details_simple_prefix')} ${displayName}`}
                      >
                        <ProductPlaceholder category={item.category} />
                        <span className="item-badge-category">{displayCategory}</span>
                      </div>
                    )}

                    <button
                      type="button"
                      className={`item-fav-btn ${isFav ? 'is-favorite' : ''}`}
                      onClick={() => toggleFavorite(item.id)}
                      aria-label={
                        isFav
                          ? `${t('fav_remove_prefix')} ${displayName}`
                          : `${t('fav_add_prefix')} ${displayName}`
                      }
                      title={isFav ? t('fav_remove_prefix') : t('fav_add_prefix')}
                    >
                      <svg
                        viewBox="0 0 24 24"
                        fill={isFav ? '#e53e3e' : 'none'}
                        stroke={isFav ? '#e53e3e' : 'currentColor'}
                        strokeWidth="2.2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        className="fav-heart-icon"
                        aria-hidden="true"
                      >
                        <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" />
                      </svg>
                    </button>

                    <div className="item-body">
                      {(tags.length > 0 || isCustomizable) && (
                        <div className="item-tag-list">
                          {tags.map((tag) => (
                            <span key={tag} className="item-tag">
                              {tag}
                            </span>
                          ))}
                          {isCustomizable && (
                            <span className="item-tag item-tag-customizable">
                              {t('customizable_hint')}
                            </span>
                          )}
                        </div>
                      )}

                      <div className="item-title-row">
                        <h3 className="item-title">
                          <HighlightMatch text={displayName} query={deferredQuery} />
                        </h3>
                      </div>

                      {displayDesc && (
                        <p className="item-description">
                          <HighlightMatch text={displayDesc} query={deferredQuery} />
                        </p>
                      )}

                      {item.model_glb_url && (
                        <div className="item-ar-row">
                          <button
                            type="button"
                            className="item-ar-btn"
                            onClick={() => setArItem(item)}
                            aria-label={`${t('ar_btn_view_on_table_aria_prefix')} ${displayName}`}
                          >
                            <ArCubeIcon size={15} />
                            <span>{t('ar_btn_view_on_table')}</span>
                          </button>
                        </div>
                      )}

                      <div className="item-footer">
                        <span className="item-price">{formatCop(item.price_cop)}</span>

                        <div className="item-footer-actions">
                          {cartQty > 0 ? (
                            <div
                              className="item-stepper"
                              role="group"
                              aria-label={`${t('stepper_modify_prefix')} ${displayName}`}
                            >
                              <button
                                type="button"
                                className="stepper-btn stepper-btn-minus"
                                onClick={() => updateCartQuantityByProduct(item.id, -1)}
                                aria-label={`${t('stepper_minus_prefix')} ${displayName}`}
                              >
                                −
                              </button>
                              <span className="stepper-qty" aria-live="polite">
                                {cartQty}
                              </span>
                              <button
                                type="button"
                                className="stepper-btn stepper-btn-plus"
                                onClick={() => updateCartQuantityByProduct(item.id, 1)}
                                disabled={cartQty >= MAX_LINE_QTY}
                                aria-label={`${t('stepper_plus_prefix')} ${displayName}`}
                              >
                                +
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              className="item-add-btn add-to-cart-btn"
                              onClick={() => (requiresModal ? setGalleryItem(item) : addToCart(item))}
                              aria-label={`${t('btn_order')} ${displayName}`}
                            >
                              <span>+</span>
                              <span>{t('btn_order')}</span>
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  </article>
                )
              })}
            </div>
          )}
        </div>
      </section>

      <OrderCart
        cart={cart}
        table={table}
        mesaToken={mesaToken}
        tableOrders={tableOrders}
        whatsappNumber={whatsappDeliveryNumber}
        estimatedWaitTime={estimatedWaitTime}
        onOrdersRefresh={handleOrdersRefresh}
        onUpdateQuantity={updateCartQuantity}
        onUpdateItemNotes={updateCartItemNotes}
        onRemoveItem={removeCartItem}
        onClearCart={clearCart}
        onOrderSuccess={(orderId) => {
          setCart([])
          if (toastTimeoutRef.current) {
            clearTimeout(toastTimeoutRef.current)
          }
          setToastMessage(
            orderId === 'whatsapp'
              ? language === 'en'
                ? '✓ Order ready in WhatsApp'
                : '✓ Pedido enviado a WhatsApp'
              : `${t('toast_order_success_prefix')} #${orderId.slice(0, 5)}`,
          )
          toastTimeoutRef.current = setTimeout(() => {
            setToastMessage('')
            toastTimeoutRef.current = null
          }, 3000)
        }}
      />

      {galleryItem && (
        <GalleryModal
          key={galleryItem.id}
          item={galleryItem}
          cartQty={cartQuantityMap.get(galleryItem.id) || 0}
          onAddToCart={(it, notes, extra, choiceIds, choices) =>
            addToCart(it, notes, extra, choiceIds, choices)
          }
          onUpdateQuantity={(delta) => updateCartQuantityByProduct(galleryItem.id, delta)}
          onOpenAr={(it) => {
            setGalleryItem(null)
            setArItem(it)
          }}
          onClose={() => setGalleryItem(null)}
        />
      )}

      {arItem && (
        <ProductArModal
          key={arItem.id}
          item={arItem}
          onClose={() => setArItem(null)}
        />
      )}

      {toastMessage && (
        <div className="toast-notice" role="status" aria-live="polite">
          <span>{toastMessage}</span>
        </div>
      )}
    </>
  )
}
