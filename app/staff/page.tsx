'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import dynamic from 'next/dynamic'
import { createClient } from '@/lib/supabase/client'
import StaffAlerts, { type StaffAlert } from '@/components/StaffAlerts'
import ThemeToggle from '@/components/ThemeToggle'
import { playOrderChime, playWaiterChime } from '@/lib/notifications'
import type {
  Request,
  OrderRequest,
  MenuItem,
  MenuCategory,
  Promotion,
  CafeTable,
  RecommendationItem,
} from './types'

// Carga dividida de pestañas con next/dynamic para optimizar el bundle de Staff
const ActivityTab = dynamic(() => import('./tabs/ActivityTab'), {
  loading: () => <div className="tab-loading-skeleton">Cargando actividad...</div>,
})
const MenuTab = dynamic(() => import('./tabs/MenuTab'), {
  loading: () => <div className="tab-loading-skeleton">Cargando catálogo...</div>,
})
const CategoriesTab = dynamic(() => import('./tabs/CategoriesTab'), {
  loading: () => <div className="tab-loading-skeleton">Cargando categorías...</div>,
})
const PromotionsTab = dynamic(() => import('./tabs/PromotionsTab'), {
  loading: () => <div className="tab-loading-skeleton">Cargando promociones...</div>,
})
const QrTab = dynamic(() => import('./tabs/QrTab'), {
  loading: () => <div className="tab-loading-skeleton">Cargando códigos QR...</div>,
})
const RecommendationsTab = dynamic(() => import('./tabs/RecommendationsTab'), {
  loading: () => <div className="tab-loading-skeleton">Cargando opiniones...</div>,
})
const SettingsTab = dynamic(() => import('./tabs/SettingsTab'), {
  loading: () => <div className="tab-loading-skeleton">Cargando ajustes...</div>,
})
const UserAdmin = dynamic(() => import('@/components/UserAdmin'), {
  loading: () => <div className="tab-loading-skeleton">Cargando usuarios...</div>,
})
const HelpTab = dynamic(() => import('./tabs/HelpTab'), {
  loading: () => <div className="tab-loading-skeleton">Cargando centro de ayuda...</div>,
})

type StaffTab =
  | 'activity'
  | 'menu'
  | 'categories'
  | 'promotions'
  | 'recommendations'
  | 'qr'
  | 'users'
  | 'settings'
  | 'help'

const VALID_STAFF_TABS: StaffTab[] = [
  'activity',
  'menu',
  'categories',
  'promotions',
  'recommendations',
  'qr',
  'users',
  'settings',
  'help',
]

const VALID_STAFF_ROLES = new Set(['owner', 'manager', 'staff'])

const ORDER_SELECT_FIELDS =
  'id, table_id, status, notes, source, payment_method, paid_at, created_at, acknowledged_at, delivered_at, table:cafe_tables(label), items:order_request_items(id, name_snapshot, price_cop_snapshot, quantity, item_notes)'

type AuthErrorNotice = {
  title: string
  message: string
}

type ChannelState = 'connected' | 'connecting' | 'disconnected'

function parseAuthError(): AuthErrorNotice | null {
  if (typeof window === 'undefined') return null

  const searchParams = new URLSearchParams(window.location.search)
  let errorParam = searchParams.get('error')
  let errorCode = searchParams.get('error_code')
  let errorDesc = searchParams.get('error_description')

  if (!errorParam && !errorCode && window.location.hash) {
    const hash = window.location.hash.replace(/^#/, '')
    const hashParams = new URLSearchParams(hash)
    errorParam = hashParams.get('error')
    errorCode = hashParams.get('error_code')
    errorDesc = hashParams.get('error_description')
  }

  if (!errorParam && !errorCode) return null

  if (
    errorCode === 'signup_disabled' ||
    errorDesc?.toLowerCase().includes('signup') ||
    errorDesc?.toLowerCase().includes('not allowed')
  ) {
    return {
      title: 'Usuario no identificado',
      message:
        'Tu cuenta de Google no está registrada en el sistema del establecimiento. El administrador debe dar de alta tu correo antes de poder ingresar.',
    }
  }
  if (errorParam === 'not_authorized') {
    return {
      title: 'Usuario no autorizado',
      message: 'Tu correo de Google no tiene permisos de staff asignados en este panel.',
    }
  }
  if (errorParam === 'access_denied') {
    return {
      title: 'Usuario no identificado',
      message: 'Acceso denegado o no autorizado para esta cuenta. Consulta con el administrador.',
    }
  }
  if (errorParam === 'oauth_error') {
    return {
      title: 'Error de autenticación',
      message: 'No se pudo completar la conexión con Google. Intenta nuevamente.',
    }
  }

  // URLSearchParams.get() ya decodifica la cadena; evitar doble decodeURIComponent
  const clean = errorDesc
    ? errorDesc.replace(/\+/g, ' ')
    : 'Usuario no identificado o sin permisos de acceso.'
  return {
    title: 'Usuario no identificado',
    message: clean,
  }
}

function extractRoleString(raw: unknown): string {
  if (typeof raw === 'string') return raw.trim().toLowerCase()
  if (Array.isArray(raw) && raw.length > 0) return extractRoleString(raw[0])
  if (raw && typeof raw === 'object' && 'role' in raw) {
    return String((raw as { role?: string }).role || '').trim().toLowerCase()
  }
  return ''
}

export default function StaffPage() {
  const supabase = useMemo(() => createClient(), [])
  const [user, setUser] = useState<string | null>(null)
  const [role, setRole] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [isLoggingIn, setIsLoggingIn] = useState(false)
  const [isGoogleLoggingIn, setIsGoogleLoggingIn] = useState(false)
  const [authErrorNotice, setAuthErrorNotice] = useState<AuthErrorNotice | null>(null)
  const [error, setError] = useState<string>('')
  const [loadError, setLoadError] = useState<string>('')

  // Leer y limpiar errores de auth solo en cliente (evita hydration mismatch)
  useEffect(() => {
    if (typeof window === 'undefined') return
    const parsed = parseAuthError()
    const hasError =
      window.location.search.includes('error') || window.location.hash.includes('error')
    if (hasError) {
      window.history.replaceState(window.history.state, '', '/staff')
    }
    if (parsed) {
      void Promise.resolve().then(() => {
        setAuthErrorNotice(parsed)
        setError(parsed.message)
      })
    }
  }, [])

  // Auto-descartar alerta flotante tras 14 segundos
  useEffect(() => {
    if (!authErrorNotice) return
    const timer = setTimeout(() => {
      setAuthErrorNotice(null)
    }, 14000)
    return () => clearTimeout(timer)
  }, [authErrorNotice])

  // Listas de datos
  const [requests, setRequests] = useState<Request[]>([])
  const [orders, setOrders] = useState<OrderRequest[]>([])
  const [items, setItems] = useState<MenuItem[]>([])
  const [categories, setCategories] = useState<MenuCategory[]>([])
  const [promotions, setPromotions] = useState<Promotion[]>([])
  const [recommendations, setRecommendations] = useState<RecommendationItem[]>([])
  const [tables, setTables] = useState<CafeTable[]>([])
  const tablesRef = useRef<CafeTable[]>([])
  const [heroImageUrl, setHeroImageUrl] = useState('/yarumo-cover-cafe.webp')
  const [whatsappDeliveryNumber, setWhatsappDeliveryNumber] = useState('573192208938')
  const [siteName, setSiteName] = useState('Yarumo Coffee')
  const [siteIcon, setSiteIcon] = useState({
    '512': '/icon-512.png',
    '192': '/icon-192.png',
    '180': '/apple-touch-icon.png',
    '32': '/icon-32.png',
  })
  const [estimatedWaitTime, setEstimatedWaitTime] = useState('15–20 min')
  const [siteSettingsMap, setSiteSettingsMap] = useState<Record<string, string>>({})
  const [settingsLoaded, setSettingsLoaded] = useState(false)
  const [settingsVersion, setSettingsVersion] = useState(0)

  const staffTabsRef = useRef<HTMLElement>(null)
  const [tabsCanScrollLeft, setTabsCanScrollLeft] = useState(false)
  const [tabsCanScrollRight, setTabsCanScrollRight] = useState(false)

  useEffect(() => {
    tablesRef.current = tables
  }, [tables])

  const updateStaffTabsOverflow = useCallback(() => {
    const el = staffTabsRef.current
    if (!el) return
    setTabsCanScrollLeft(el.scrollLeft > 2)
    setTabsCanScrollRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 2)
  }, [])

  // Registrar observer de pestañas cada vez que el panel autenticado se monta o cambia el rol
  useEffect(() => {
    const el = staffTabsRef.current
    if (!el || !user) return
    updateStaffTabsOverflow()
    el.addEventListener('scroll', updateStaffTabsOverflow, { passive: true })
    const ro = new ResizeObserver(updateStaffTabsOverflow)
    ro.observe(el)
    return () => {
      el.removeEventListener('scroll', updateStaffTabsOverflow)
      ro.disconnect()
    }
  }, [updateStaffTabsOverflow, user, role])

  const [tab, setTab] = useState<StaffTab>('activity')

  useEffect(() => {
    if (typeof window === 'undefined') return
    const params = new URLSearchParams(window.location.search)
    const urlTab = params.get('tab')
    if (urlTab && VALID_STAFF_TABS.includes(urlTab as StaffTab)) {
      void Promise.resolve().then(() => {
        setTab(urlTab as StaffTab)
      })
    }
  }, [])

  const handleSelectTab = useCallback((newTab: StaffTab) => {
    setTab(newTab)
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href)
      url.searchParams.set('tab', newTab)
      window.history.replaceState(window.history.state, '', url.toString())
    }
  }, [])

  const [alerts, setAlerts] = useState<StaffAlert[]>([])
  const handleDismissAlert = useCallback((id: string) => {
    setAlerts((prev) => prev.filter((a) => a.id !== id))
  }, [])
  const handleAlertClick = useCallback(() => {
    handleSelectTab('activity')
  }, [handleSelectTab])

  const [soundEnabled, setSoundEnabled] = useState<boolean>(true)
  const soundRef = useRef(true)

  useEffect(() => {
    if (typeof window === 'undefined') return
    try {
      const saved = localStorage.getItem('yarumo_staff_sound')
      if (saved !== null) {
        const parsed = saved !== 'false'
        soundRef.current = parsed
        void Promise.resolve().then(() => {
          setSoundEnabled(parsed)
        })
      }
    } catch {}
  }, [])

  const [serviceChannelStatus, setServiceChannelStatus] = useState<ChannelState>('connecting')
  const [orderChannelStatus, setOrderChannelStatus] = useState<ChannelState>('connecting')
  const realtimeStatus: ChannelState =
    serviceChannelStatus === 'disconnected' || orderChannelStatus === 'disconnected'
      ? 'disconnected'
      : serviceChannelStatus === 'connected' && orderChannelStatus === 'connected'
        ? 'connected'
        : 'connecting'

  const [isManualRefreshing, setIsManualRefreshing] = useState(false)
  const inFlightLoadRef = useRef<Promise<void> | null>(null)

  const toggleSound = useCallback(() => {
    setSoundEnabled((prev) => {
      const next = !prev
      soundRef.current = next
      if (typeof window !== 'undefined') {
        try {
          localStorage.setItem('yarumo_staff_sound', next ? 'true' : 'false')
        } catch {}
      }
      if (next) {
        void playWaiterChime()
      }
      return next
    })
  }, [])

  const clearSessionState = useCallback(() => {
    setUser(null)
    setRole('')
    setEmail('')
    setPassword('')
    setRequests([])
    setOrders([])
    setItems([])
    setCategories([])
    setPromotions([])
    setRecommendations([])
    setTables([])
    setAlerts([])
    setSiteSettingsMap({})
    setSettingsLoaded(false)
    setLoadError('')
  }, [])

  const load = useCallback(async () => {
    if (inFlightLoadRef.current) {
      return inFlightLoadRef.current
    }

    const run = (async () => {
      try {
        // Verificar usuario autenticado contra servidor (fallback a sesión si el mock E2E solo responde getSession)
        const { data: userData, error: userErr } = await supabase.auth.getUser()
        let activeUser = userData?.user ?? null
        if (!activeUser && userErr) {
          const { data: sessionData } = await supabase.auth.getSession()
          activeUser = sessionData.session?.user ?? null
        }

        if (!activeUser) {
          setUser(null)
          setRole('')
          return
        }

        // 1. Verificar rol de staff antes de montar el panel
        const roleRes = await supabase.rpc('get_my_role')
        const roleStr = extractRoleString(roleRes.data)

        if (roleRes.error || !VALID_STAFF_ROLES.has(roleStr)) {
          await supabase.auth.signOut().catch(() => {})
          clearSessionState()
          const msg = 'Tu cuenta no tiene un perfil de staff autorizado en el establecimiento.'
          setError(msg)
          setAuthErrorNotice({ title: 'Usuario no autorizado', message: msg })
          return
        }

        setRole(roleStr)
        setUser(activeUser.email || 'Staff')
        setLoadError('')

        // 2. Consultas en paralelo (evita cascada secuencial de 9 viajes)
        const [reqRes, ordRes, itemsRes, catRes, promoRes, tblRes, recRes, setRes] =
          await Promise.all([
            supabase
              .from('service_requests')
              .select('id, table_id, type, status, created_at, table:cafe_tables(label)')
              .order('created_at', { ascending: false })
              .limit(60),
            supabase
              .from('order_requests')
              .select(ORDER_SELECT_FIELDS)
              .order('created_at', { ascending: false })
              .limit(100),
            supabase
              .from('menu_items')
              .select('id, name, name_en, slug, description, description_en, price_cop, category, category_id, available, sort_order, image_url, gallery_urls, tags, model_glb_url, model_usdz_url, model_poster_url')
              .order('sort_order')
              .order('name'),
            supabase
              .from('menu_categories')
              .select('id, name, name_en, slug, icon, sort_order, active, created_at')
              .order('sort_order'),
            supabase
              .from('promotions')
              .select('id, title, title_en, description, description_en, badge_text, image_url, linked_menu_item_id, starts_at, ends_at, active, sort_order')
              .order('sort_order'),
            supabase
              .from('cafe_tables')
              .select('id, label, public_token, active')
              .order('label'),
            supabase
              .from('recommendations')
              .select('id, name, rating, comment, table_number, status, created_at')
              .order('created_at', { ascending: false })
              .limit(50),
            supabase.from('site_settings').select('key, value'),
          ])

        const failedSections: string[] = []
        if (reqRes.error) failedSections.push('solicitudes')
        else if (reqRes.data) setRequests(reqRes.data as unknown as Request[])

        if (ordRes.error) failedSections.push('comandas')
        else if (ordRes.data) setOrders(ordRes.data as unknown as OrderRequest[])

        if (itemsRes.error) failedSections.push('menú')
        else if (itemsRes.data) setItems(itemsRes.data as MenuItem[])

        if (catRes.error) failedSections.push('categorías')
        else if (catRes.data) setCategories(catRes.data as MenuCategory[])

        if (promoRes.error) failedSections.push('promociones')
        else if (promoRes.data) setPromotions(promoRes.data as Promotion[])

        if (tblRes.error) failedSections.push('mesas')
        else if (tblRes.data) setTables(tblRes.data as CafeTable[])

        if (recRes.error) failedSections.push('opiniones')
        else if (recRes.data) setRecommendations(recRes.data as RecommendationItem[])

        if (setRes.error) {
          failedSections.push('ajustes')
        } else if (setRes.data) {
          const map = Object.fromEntries(setRes.data.map((row) => [row.key, row.value]))
          setSiteSettingsMap(map)
          if (map['hero_image_url']) setHeroImageUrl(map['hero_image_url'])
          if (map['whatsapp_delivery_number']) setWhatsappDeliveryNumber(map['whatsapp_delivery_number'])
          if (map['site_name']) setSiteName(map['site_name'])
          if (map['site_icon']) {
            try {
              const parsed = JSON.parse(map['site_icon'])
              if (parsed && typeof parsed === 'object') {
                setSiteIcon((prev) => ({ ...prev, ...parsed }))
              }
            } catch {}
          }
          if (map['estimated_wait_time']) setEstimatedWaitTime(map['estimated_wait_time'])
          setSettingsLoaded(true)
          setSettingsVersion((v) => v + 1)
        }

        if (failedSections.length > 0) {
          setLoadError(`No se pudieron cargar: ${failedSections.join(', ')}. Pulsa Refrescar para reintentar.`)
        }
      } catch {
        setLoadError('Error de conexión al cargar los datos del panel. Pulsa Refrescar para reintentar.')
      } finally {
        inFlightLoadRef.current = null
      }
    })()

    inFlightLoadRef.current = run
    return run
  }, [supabase, clearSessionState])

  // Carga inicial y suscripción a cambios de autenticación
  useEffect(() => {
    let mounted = true
    void Promise.resolve().then(() => {
      if (mounted) void load()
    })

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event) => {
      if (!mounted) return
      if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED' || event === 'USER_UPDATED') {
        void load()
      } else if (event === 'SIGNED_OUT') {
        clearSessionState()
      }
    })

    return () => {
      mounted = false
      subscription.unsubscribe()
    }
  }, [supabase, load, clearSessionState])

  // Canales Realtime activos únicamente cuando hay sesión autorizada
  useEffect(() => {
    if (!user) return
    let mounted = true

    const reloadServiceRequests = async () => {
      if (!mounted) return
      const reqRes = await supabase
        .from('service_requests')
        .select('id, table_id, type, status, created_at, table:cafe_tables(label)')
        .order('created_at', { ascending: false })
        .limit(60)
      if (mounted && !reqRes.error && reqRes.data) {
        setRequests(reqRes.data as unknown as Request[])
      }
    }

    const reloadOrderRequests = async () => {
      if (!mounted) return
      const ordRes = await supabase
        .from('order_requests')
        .select(ORDER_SELECT_FIELDS)
        .order('created_at', { ascending: false })
        .limit(100)
      if (mounted && !ordRes.error && ordRes.data) {
        setOrders(ordRes.data as unknown as OrderRequest[])
      }
    }

    let serviceTimer: ReturnType<typeof setTimeout> | null = null
    let orderTimer: ReturnType<typeof setTimeout> | null = null

    const debouncedReloadServices = () => {
      if (serviceTimer) clearTimeout(serviceTimer)
      serviceTimer = setTimeout(() => {
        void reloadServiceRequests()
      }, 350)
    }

    const debouncedReloadOrders = () => {
      if (orderTimer) clearTimeout(orderTimer)
      orderTimer = setTimeout(() => {
        void reloadOrderRequests()
      }, 350)
    }

    const resolveTableLabel = (tableId?: string) => {
      if (!tableId) return 'Mesa'
      const found = tablesRef.current.find((t) => t.id === tableId)
      return found ? `Mesa ${found.label}` : 'Mesa'
    }

    const serviceChannel = supabase
      .channel('staff-service-requests-channel')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'service_requests' }, (payload) => {
        if (!mounted) return
        if (payload.eventType === 'INSERT') {
          if (soundRef.current) void playWaiterChime()
          const newRow = payload.new as { id?: string; type?: 'waiter' | 'bill'; table_id?: string }
          setAlerts((prev) => [
            {
              id: crypto.randomUUID(),
              sourceId: newRow?.id || '',
              type: newRow?.type === 'bill' ? 'bill' : 'waiter',
              tableLabel: resolveTableLabel(newRow?.table_id),
              title: newRow?.type === 'bill' ? 'Piden la cuenta' : 'Llaman al mesero',
              subtitle: 'Atención solicitada en mesa',
              createdAt: Date.now(),
            },
            ...prev.slice(0, 3),
          ])
        }
        debouncedReloadServices()
      })
      .subscribe((status) => {
        if (!mounted) return
        if (status === 'SUBSCRIBED') setServiceChannelStatus('connected')
        else if (status === 'TIMED_OUT' || status === 'CHANNEL_ERROR') setServiceChannelStatus('disconnected')
        else setServiceChannelStatus('connecting')
      })

    const orderChannel = supabase
      .channel('staff-orders-channel')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'order_requests' }, (payload) => {
        if (!mounted) return
        if (payload.eventType === 'INSERT') {
          if (soundRef.current) void playOrderChime()
          const newOrder = payload.new as { id?: string; notes?: string; table_id?: string }
          setAlerts((prev) => [
            {
              id: crypto.randomUUID(),
              sourceId: newOrder?.id || '',
              type: 'order',
              tableLabel: resolveTableLabel(newOrder?.table_id),
              title: 'Nueva comanda de pedido',
              subtitle: newOrder?.notes ? `Nota: ${newOrder.notes}` : 'Comanda enviada a cocina',
              createdAt: Date.now(),
            },
            ...prev.slice(0, 3),
          ])
        }
        debouncedReloadOrders()
      })
      .subscribe((status) => {
        if (!mounted) return
        if (status === 'SUBSCRIBED') setOrderChannelStatus('connected')
        else if (status === 'TIMED_OUT' || status === 'CHANNEL_ERROR') setOrderChannelStatus('disconnected')
        else setOrderChannelStatus('connecting')
      })

    return () => {
      mounted = false
      if (serviceTimer) clearTimeout(serviceTimer)
      if (orderTimer) clearTimeout(orderTimer)
      void supabase.removeChannel(serviceChannel)
      void supabase.removeChannel(orderChannel)
    }
  }, [supabase, user])

  async function login(e: React.FormEvent) {
    e.preventDefault()
    setError('')
    setAuthErrorNotice(null)
    setIsLoggingIn(true)
    try {
      const { error: authError } = await supabase.auth.signInWithPassword({ email, password })
      if (authError) {
        const msg = 'Correo o contraseña incorrectos.'
        setError(msg)
        setAuthErrorNotice({ title: 'Usuario no identificado', message: msg })
      } else {
        setEmail('')
        setPassword('')
        await load()
      }
    } catch {
      const msg = 'Error de conexión al intentar iniciar sesión.'
      setError(msg)
      setAuthErrorNotice({ title: 'Error de conexión', message: msg })
    } finally {
      setIsLoggingIn(false)
    }
  }

  async function loginWithGoogle() {
    setError('')
    setAuthErrorNotice(null)
    setIsGoogleLoggingIn(true)
    try {
      const { error: oauthError } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: `${window.location.origin}/auth/callback?next=/staff`,
        },
      })
      if (oauthError) {
        const notice = {
          title: 'Error de conexión',
          message:
            'No se pudo iniciar sesión con Google. Asegúrate de que el proveedor Google esté activo en Supabase.',
        }
        setError(notice.message)
        setAuthErrorNotice(notice)
        setIsGoogleLoggingIn(false)
      }
    } catch {
      const notice = {
        title: 'Error de conexión',
        message: 'No se pudo iniciar sesión con Google en este momento.',
      }
      setError(notice.message)
      setAuthErrorNotice(notice)
      setIsGoogleLoggingIn(false)
    }
  }

  async function logout() {
    try {
      await supabase.auth.signOut()
    } finally {
      clearSessionState()
    }
  }

  if (!user) {
    return (
      <main id="main-content" className="login-page">
        {authErrorNotice && (
          <aside className="staff-alerts-container" style={{ zIndex: 999 }} aria-label="Notificaciones del sistema">
            <div className="staff-toast-item toast-type-error" role="alert" aria-live="assertive">
              <div className="toast-icon">⚠️</div>
              <div className="toast-content">
                <strong className="toast-title">{authErrorNotice.title}</strong>
                <span className="toast-subtitle">{authErrorNotice.message}</span>
              </div>
              <button
                type="button"
                className="toast-close-btn"
                onClick={() => setAuthErrorNotice(null)}
                aria-label="Cerrar notificación"
              >
                ✕
              </button>
            </div>
          </aside>
        )}

        <section className="login-card">
          <div className="login-brand">
            <div className="login-logo-wrap">
              <Image src="/yarumo-logo.webp" alt="Yarumo Coffee" width={80} height={80} priority />
            </div>
            <span className="eyebrow">Yarumo Coffee · Armenia</span>
            <h1>El café también se <em>coordina.</em></h1>
            <p>Gestiona la actividad de tus mesas en tiempo real y atiende cada comanda con agilidad.</p>
          </div>

          <div className="login-form-panel">
            <div className="login-form-heading">
              <span className="eyebrow">Acceso del equipo</span>
              <h2>Bienvenido de nuevo</h2>
            </div>

            {error && <div className="alert alert-error" role="alert">{error}</div>}

            <button
              type="button"
              className="google-auth-button"
              onClick={loginWithGoogle}
              disabled={isGoogleLoggingIn || isLoggingIn}
            >
              <svg className="google-icon" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
                <path
                  fill="#4285F4"
                  d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                />
                <path
                  fill="#34A853"
                  d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
                />
                <path
                  fill="#EA4335"
                  d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
                />
              </svg>
              <span>{isGoogleLoggingIn ? 'Conectando con Google…' : 'Continuar con Google'}</span>
            </button>

            <div className="login-divider">
              <span>o ingresa con tu correo</span>
            </div>

            <form onSubmit={login} className="login-form">
              <div>
                <label htmlFor="staff-email">Correo electrónico</label>
                <input
                  id="staff-email"
                  type="email"
                  required
                  autoComplete="username"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="barista@yarumocoffee.com"
                />
              </div>

              <div>
                <label htmlFor="staff-password">Contraseña</label>
                <input
                  id="staff-password"
                  type="password"
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                />
              </div>

              <button
                type="submit"
                className="login-submit-button btn btn-primary btn-lg"
                disabled={isLoggingIn}
              >
                {isLoggingIn ? (
                  'Iniciando sesión…'
                ) : (
                  <>
                    <span>Ingresar al Panel</span>
                    <span className="submit-arrow" aria-hidden="true">→</span>
                  </>
                )}
              </button>
            </form>
          </div>
        </section>
      </main>
    )
  }

  return (
    <div className="staff">
      <StaffAlerts alerts={alerts} onAlertClick={handleAlertClick} onDismiss={handleDismissAlert} />

      <header className="staff-head">
        <div className="staff-brand-identity">
          <Image
            src={siteIcon['180'] || siteIcon['512'] || '/yarumo-logo.webp'}
            alt={siteName}
            width={46}
            height={46}
            className="staff-logo-img"
            priority
          />
          <div className="staff-brand-text">
            <div className="staff-brand-badges">
              <span className="staff-role-badge">
                <span className="role-dot" />
                {role ? role.toUpperCase() : 'STAFF'}
              </span>
              <span className="staff-city-badge">
                {siteSettingsMap['business_city_region'] || 'Armenia · Quindío'}
              </span>
            </div>
            <h1 className="staff-brand-title">{siteName}</h1>
          </div>
        </div>

        <div className="staff-header-actions">
          <div className="staff-user-chip" title={`Sesión activa: ${user}`}>
            <small>Usuario</small>
            <strong>{user.split('@')[0]}</strong>
          </div>

          <div
            className="staff-connection-badge"
            title={
              realtimeStatus === 'connected'
                ? 'Conexión en tiempo real activa'
                : realtimeStatus === 'connecting'
                  ? 'Conectando con el servidor...'
                  : 'Desconectado de Realtime. Pulsa Refrescar.'
            }
            aria-live="polite"
          >
            <span className={`connection-dot connection-${realtimeStatus}`} />
            <span className="connection-text">
              {realtimeStatus === 'connected'
                ? 'En vivo'
                : realtimeStatus === 'connecting'
                  ? 'Conectando…'
                  : 'Desconectado'}
            </span>
          </div>

          <button
            type="button"
            className="staff-header-btn btn-sound-toggle"
            onClick={toggleSound}
            title={soundEnabled ? 'Silenciar alertas sonoras' : 'Activar alertas sonoras'}
            aria-label={soundEnabled ? 'Silenciar alertas sonoras' : 'Activar alertas sonoras'}
            id="btn-staff-sound-toggle"
          >
            <span>{soundEnabled ? '🔔' : '🔕'}</span>
          </button>

          <button
            type="button"
            className="staff-header-btn btn-refresh-data"
            onClick={async () => {
              setIsManualRefreshing(true)
              try {
                await load()
              } finally {
                setIsManualRefreshing(false)
              }
            }}
            disabled={isManualRefreshing}
            title="Recargar todos los datos manualmente"
            id="btn-staff-manual-refresh"
          >
            <span className={isManualRefreshing ? 'spin-icon' : ''}>↻</span>
            <span className="refresh-btn-label">Refrescar</span>
          </button>

          <ThemeToggle />

          <Link
            href="/"
            className="staff-header-btn btn-view-menu"
            title="Ir al menú principal de clientes"
            aria-label="Ver menú"
          >
            <span>← Ver menú</span>
          </Link>

          <button
            type="button"
            className="staff-header-btn button-logout"
            onClick={logout}
            title="Cerrar sesión de staff"
            aria-label="Cerrar sesión de staff"
          >
            <span>Salir</span>
            <span>↗</span>
          </button>
        </div>
      </header>

      <div
        className={`staff-tabs-container ${tabsCanScrollLeft ? 'has-overflow-left' : ''} ${tabsCanScrollRight ? 'has-overflow-right' : ''}`}
      >
        <nav className="staff-tabs" role="tablist" ref={staffTabsRef}>
          <button type="button" role="tab" data-tab="activity" aria-selected={tab === 'activity'} className={tab === 'activity' ? 'active' : ''} onClick={() => handleSelectTab('activity')}>
            Actividad ({orders.filter((o) => o.status !== 'delivered' && o.status !== 'cancelled').length})
          </button>
          <button type="button" role="tab" data-tab="menu" aria-selected={tab === 'menu'} className={tab === 'menu' ? 'active' : ''} onClick={() => handleSelectTab('menu')}>
            Menú ({items.length})
          </button>
          <button type="button" role="tab" data-tab="categories" aria-selected={tab === 'categories'} className={tab === 'categories' ? 'active' : ''} onClick={() => handleSelectTab('categories')}>
            Categorías ({categories.length})
          </button>
          <button type="button" role="tab" data-tab="promotions" aria-selected={tab === 'promotions'} className={tab === 'promotions' ? 'active' : ''} onClick={() => handleSelectTab('promotions')}>
            Promociones ({promotions.length})
          </button>
          <button type="button" role="tab" data-tab="recommendations" aria-selected={tab === 'recommendations'} className={tab === 'recommendations' ? 'active' : ''} onClick={() => handleSelectTab('recommendations')}>
            Opiniones ({recommendations.length})
          </button>
          <button type="button" role="tab" data-tab="qr" aria-selected={tab === 'qr'} className={tab === 'qr' ? 'active' : ''} onClick={() => handleSelectTab('qr')}>
            Mesas y QR ({tables.length})
          </button>
          {(role === 'owner' || role === 'manager') && (
            <button type="button" role="tab" data-tab="users" aria-selected={tab === 'users'} className={tab === 'users' ? 'active' : ''} onClick={() => handleSelectTab('users')}>
              Usuarios
            </button>
          )}
          <button type="button" role="tab" data-tab="settings" aria-selected={tab === 'settings'} className={tab === 'settings' ? 'active' : ''} onClick={() => handleSelectTab('settings')}>
            Ajustes
          </button>
          <button type="button" role="tab" data-tab="help" aria-selected={tab === 'help'} className={tab === 'help' ? 'active' : ''} onClick={() => handleSelectTab('help')}>
            Ayuda
          </button>
        </nav>
      </div>

      <main id="main-content" className="staff-main">
        {loadError && (
          <div className="admin-error" role="alert" style={{ marginBottom: 14 }}>
            {loadError}
          </div>
        )}
        {tab === 'activity' && (
          <ActivityTab
            orders={orders}
            requests={requests}
            tables={tables}
            items={items}
            categories={categories}
            onRefresh={load}
          />
        )}
        {tab === 'menu' && (
          <MenuTab
            items={items}
            categories={categories}
            siteName={siteName}
            siteLogo={siteIcon['512'] || siteIcon['180']}
            onRefresh={load}
          />
        )}
        {tab === 'categories' && (
          <CategoriesTab categories={categories} onRefresh={load} />
        )}
        {tab === 'promotions' && (
          <PromotionsTab promotions={promotions} items={items} onRefresh={load} />
        )}
        {tab === 'recommendations' && (
          <RecommendationsTab recommendations={recommendations} onRefresh={load} />
        )}
        {tab === 'qr' && (
          <QrTab tables={tables} />
        )}
        {tab === 'users' && (role === 'owner' || role === 'manager') && (
          <UserAdmin />
        )}
        {tab === 'settings' && (
          settingsLoaded ? (
            <SettingsTab
              key={`settings-v${settingsVersion}`}
              heroImageUrl={heroImageUrl}
              whatsappDeliveryNumber={whatsappDeliveryNumber}
              initialSiteName={siteName}
              initialSiteIcon={JSON.stringify(siteIcon)}
              initialEstimatedWaitTime={estimatedWaitTime}
              initialSettings={siteSettingsMap}
              onRefresh={load}
            />
          ) : (
            <div className="tab-loading-skeleton">Cargando configuración del sitio...</div>
          )
        )}
        {tab === 'help' && (
          <HelpTab />
        )}
      </main>
    </div>
  )
}
