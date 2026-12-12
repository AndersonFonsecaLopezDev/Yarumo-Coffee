'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import Image from 'next/image'
import type { MenuItem } from '@/lib/types'
import type { ModelViewerHTMLElement } from '@/lib/model-viewer'
import { ProductPlaceholder } from '@/components/ProductPlaceholder'
import { ArCubeIcon } from '@/components/icons/CategoryIcons'
import { useI18n } from '@/lib/i18n'
import { useScrollLock } from '@/lib/use-scroll-lock'
import { formatCop } from '@/lib/format'

type ProductArModalProps = {
  item: MenuItem | null
  onClose: () => void
}

type DeviceType = 'ios' | 'android' | 'desktop' | 'mobile' | 'unknown'
type ArSupportState = 'checking' | 'supported' | 'unsupported'

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

function detectDeviceType(): DeviceType {
  if (typeof navigator === 'undefined') return 'unknown'
  const ua = navigator.userAgent || ''
  const isIOS =
    /iPad|iPhone|iPod/.test(ua) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  if (isIOS) return 'ios'
  if (/Android/i.test(ua)) return 'android'
  if (/Mobile|Tablet/i.test(ua)) return 'mobile'
  return 'desktop'
}

async function detectPlatformArCapability(deviceType: DeviceType): Promise<{
  supported: boolean
  mode: string | null
}> {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return { supported: false, mode: null }
  }

  // 1. iOS AR Quick Look
  if (deviceType === 'ios') {
    try {
      const a = document.createElement('a')
      if (a.relList && typeof a.relList.supports === 'function' && a.relList.supports('ar')) {
        return { supported: true, mode: 'quick-look' }
      }
    } catch {}
  }

  // 2. WebXR immersive-ar (Android Chrome / dispositivos XR)
  try {
    const xr = (navigator as Navigator & { xr?: { isSessionSupported?: (mode: string) => Promise<boolean> } }).xr
    if (xr && typeof xr.isSessionSupported === 'function') {
      const immersiveAr = await xr.isSessionSupported('immersive-ar')
      if (immersiveAr) {
        return { supported: true, mode: 'webxr' }
      }
    }
  } catch {}

  // 3. Android Scene Viewer (navegadores Android modernos que lanzan intent de Google AR)
  if (deviceType === 'android') {
    const ua = navigator.userAgent || ''
    const isModernAndroidBrowser = /Chrome\/|SamsungBrowser\/|EdgA\//i.test(ua) && !/wv\)/i.test(ua)
    if (isModernAndroidBrowser) {
      return { supported: true, mode: 'scene-viewer' }
    }
  }

  return { supported: false, mode: null }
}

function sendArAnalyticsEvent(
  menuItemId: string,
  eventType: 'ar_open' | 'ar_launch',
  deviceType: DeviceType,
  arMode?: string | null,
) {
  if (!UUID_RE.test(menuItemId)) return
  const payload = JSON.stringify({
    menu_item_id: menuItemId,
    event_type: eventType,
    device_type: deviceType,
    ar_mode: arMode || null,
  })

  try {
    if (typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
      const blob = new Blob([payload], { type: 'application/json' })
      if (navigator.sendBeacon('/api/ar-events', blob)) {
        return
      }
    }
  } catch {}

  void fetch('/api/ar-events', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: payload,
    keepalive: true,
  }).catch(() => {})
}

export default function ProductArModal({ item, onClose }: ProductArModalProps) {
  const { t, language } = useI18n()
  const [viewerReady, setViewerReady] = useState(false)
  const [modelLoaded, setModelLoaded] = useState(false)
  const [loadProgress, setLoadProgress] = useState(0)
  const [hasError, setHasError] = useState(false)
  const [arSupport, setArSupport] = useState<ArSupportState>('checking')
  const [detectedArMode, setDetectedArMode] = useState<string | null>(null)
  const [retryKey, setRetryKey] = useState(0)

  const dialogRef = useRef<HTMLDivElement>(null)
  const closeButtonRef = useRef<HTMLButtonElement>(null)
  const previousFocusRef = useRef<HTMLElement | null>(null)
  const viewerRef = useRef<ModelViewerHTMLElement | null>(null)
  const launchTrackedRef = useRef(false)
  const deviceTypeRef = useRef<DeviceType>('unknown')

  useScrollLock(Boolean(item))

  // 1. Cargar @google/model-viewer dinámicamente solo en cliente cuando se abre el modal
  useEffect(() => {
    if (!item?.model_glb_url) return
    let active = true
    deviceTypeRef.current = detectDeviceType()

    // Registrar evento ar_open en analítica (no bloqueante)
    sendArAnalyticsEvent(item.id, 'ar_open', deviceTypeRef.current, null)

    void (async () => {
      try {
        await import('@google/model-viewer')
        if (!active) return
        setViewerReady(true)
      } catch {
        if (!active) return
        setHasError(true)
      }
    })()

    void detectPlatformArCapability(deviceTypeRef.current).then(({ supported, mode }) => {
      if (!active) return
      setDetectedArMode(mode)
      setArSupport(supported ? 'supported' : 'unsupported')
    })

    return () => {
      active = false
    }
  }, [item])

  // 2. Suscribir eventos del web component <model-viewer>
  useEffect(() => {
    const el = viewerRef.current
    if (!el || !viewerReady || !item?.model_glb_url) return

    const syncCanActivateAr = (authoritative = false) => {
      if (typeof el.canActivateAR === 'boolean') {
        if (el.canActivateAR) {
          setArSupport('supported')
        } else if (authoritative || deviceTypeRef.current === 'desktop') {
          setArSupport('unsupported')
        }
      }
    }

    const handleLoad = () => {
      setModelLoaded(true)
      setLoadProgress(100)
      setHasError(false)
      syncCanActivateAr(true)
    }

    const handleError = () => {
      setHasError(true)
      setModelLoaded(false)
    }

    const handleProgress = (event: Event) => {
      const detail = (event as CustomEvent<{ totalProgress?: number }>).detail
      if (typeof detail?.totalProgress === 'number') {
        setLoadProgress(Math.round(detail.totalProgress * 100))
      }
    }

    const handleArStatus = (event: Event) => {
      const detail = (event as CustomEvent<{ status?: string }>).detail
      if (detail?.status === 'session-started' && !launchTrackedRef.current) {
        launchTrackedRef.current = true
        sendArAnalyticsEvent(item.id, 'ar_launch', deviceTypeRef.current, detectedArMode || 'webxr')
      }
    }

    el.addEventListener('load', handleLoad)
    el.addEventListener('error', handleError)
    el.addEventListener('progress', handleProgress)
    el.addEventListener('ar-status', handleArStatus)

    const rafId = requestAnimationFrame(() => syncCanActivateAr(false))

    return () => {
      cancelAnimationFrame(rafId)
      el.removeEventListener('load', handleLoad)
      el.removeEventListener('error', handleError)
      el.removeEventListener('progress', handleProgress)
      el.removeEventListener('ar-status', handleArStatus)
    }
  }, [viewerReady, item, retryKey, detectedArMode])

  // 3. Accesibilidad: foco inicial, trap de Tab y tecla Escape
  useEffect(() => {
    if (!item) return
    previousFocusRef.current = document.activeElement as HTMLElement | null
    closeButtonRef.current?.focus()

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        onClose()
      } else if (event.key === 'Tab') {
        const dialog = dialogRef.current
        if (!dialog) return
        const focusables = dialog.querySelectorAll<HTMLElement>(
          'button:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])',
        )
        if (focusables.length === 0) return
        const first = focusables[0]
        const last = focusables[focusables.length - 1]
        if (event.shiftKey) {
          if (document.activeElement === first || !dialog.contains(document.activeElement)) {
            event.preventDefault()
            last.focus()
          }
        } else {
          if (document.activeElement === last || !dialog.contains(document.activeElement)) {
            event.preventDefault()
            first.focus()
          }
        }
      }
    }

    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('keydown', handleKeyDown)
      previousFocusRef.current?.focus()
    }
  }, [item, onClose])

  const handleLaunchAr = useCallback(() => {
    const el = viewerRef.current
    if (!el || !item) return
    launchTrackedRef.current = true
    sendArAnalyticsEvent(item.id, 'ar_launch', deviceTypeRef.current, detectedArMode)
    if (typeof el.activateAR === 'function') {
      void el.activateAR().catch(() => {
        setArSupport('unsupported')
      })
    }
  }, [item, detectedArMode])

  const handleRetry = useCallback(() => {
    setHasError(false)
    setModelLoaded(false)
    setLoadProgress(0)
    setRetryKey((prev) => prev + 1)
  }, [])

  if (!item || !item.model_glb_url) return null

  const displayName = language === 'en' && item.name_en ? item.name_en : item.name
  const posterUrl = item.model_poster_url || item.image_url || undefined
  const altText = `${t('ar_alt_prefix')} ${displayName}`

  return (
    <div
      className="ar-modal-overlay"
      role="dialog"
      aria-modal="true"
      aria-labelledby="ar-modal-title"
      data-ar-modal="true"
      onClick={onClose}
    >
      <div
        ref={dialogRef}
        className="ar-modal-card"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="ar-modal-header">
          <div className="ar-modal-title-group">
            <span className="ar-modal-eyebrow">
              <ArCubeIcon size={14} />
              <span>{t('ar_modal_eyebrow')}</span>
            </span>
            <h2 id="ar-modal-title" className="ar-modal-title">
              {displayName}
            </h2>
          </div>

          <button
            ref={closeButtonRef}
            type="button"
            className="ar-modal-close-btn"
            onClick={onClose}
            aria-label={t('ar_modal_close_aria')}
          >
            ✕
          </button>
        </div>

        <div className="ar-stage">
          {hasError ? (
            <div className="ar-error-fallback" role="alert">
              <div className="ar-error-media">
                {item.image_url ? (
                  <Image
                    src={item.image_url}
                    alt={displayName}
                    fill
                    sizes="(max-width: 640px) 100vw, 480px"
                    style={{ objectFit: 'cover' }}
                  />
                ) : (
                  <ProductPlaceholder category={item.category} />
                )}
              </div>
              <div className="ar-error-copy">
                <p className="ar-error-title">{t('ar_error_title')}</p>
                <p className="ar-error-desc">{t('ar_error_desc')}</p>
                <button type="button" className="ar-retry-btn" onClick={handleRetry}>
                  {t('ar_retry_btn')}
                </button>
              </div>
            </div>
          ) : (
            <>
              {viewerReady && (
                <model-viewer
                  key={`${item.id}-${retryKey}`}
                  ref={viewerRef}
                  className="ar-model-viewer"
                  src={item.model_glb_url}
                  ios-src={item.model_usdz_url || undefined}
                  ar
                  ar-modes="webxr scene-viewer quick-look"
                  ar-scale="fixed"
                  camera-controls
                  auto-rotate
                  shadow-intensity="1"
                  environment-image="neutral"
                  poster={posterUrl}
                  loading="lazy"
                  touch-action="pan-y"
                  alt={altText}
                >
                  {/* Ocultar el botón AR nativo por defecto para controlar el CTA y fallback de compatibilidad */}
                  <span slot="ar-button" hidden aria-hidden="true" />
                </model-viewer>
              )}

              {!modelLoaded && (
                <div className="ar-loading-overlay" role="status" aria-live="polite">
                  <div className="ar-loading-pill">
                    <span className="ar-spinner" aria-hidden="true" />
                    <span>
                      {t('ar_loading_label')}
                      {loadProgress > 0 && loadProgress < 100 ? ` ${loadProgress}%` : ''}
                    </span>
                  </div>
                </div>
              )}

              {modelLoaded && (
                <span className="ar-interact-badge" aria-hidden="true">
                  {t('ar_interact_hint')}
                </span>
              )}
            </>
          )}
        </div>

        <div className="ar-modal-footer">
          <div className="ar-footer-meta">
            <span className="ar-footer-price">{formatCop(item.price_cop)}</span>
            <p className="ar-tutorial-line">{t('ar_tutorial_line')}</p>
          </div>

          {!hasError && arSupport === 'supported' && (
            <button
              type="button"
              className="ar-launch-btn"
              onClick={handleLaunchAr}
              id="btn-ar-launch-camera"
            >
              <ArCubeIcon size={18} />
              <span>{t('ar_launch_btn')}</span>
            </button>
          )}

          {!hasError && arSupport === 'unsupported' && (
            <p className="ar-desktop-fallback" role="note" data-testid="ar-desktop-fallback">
              📱 {t('ar_desktop_fallback')}
            </p>
          )}
        </div>
      </div>
    </div>
  )
}
