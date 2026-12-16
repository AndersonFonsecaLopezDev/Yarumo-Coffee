'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { useI18n } from '@/lib/i18n'

type TableServiceSectionProps = {
  onTableResolved?: (table: { id: string; label: string } | null, token: string | null) => void
  onToastNotice?: (message: string) => void
  estimatedWaitTime?: string
}

export default function TableServiceSection({
  onTableResolved,
  onToastNotice,
  estimatedWaitTime,
}: TableServiceSectionProps) {
  const { t } = useI18n()
  const [supabase] = useState(() => createClient())
  const [table, setTable] = useState<{ id: string; label: string } | null>(null)
  const [mesaToken, setMesaToken] = useState<string | null>(null)
  const [tableChecked, setTableChecked] = useState(false)
  const [networkError, setNetworkError] = useState(false)
  const [loadingAction, setLoadingAction] = useState<'waiter' | 'bill' | null>(null)

  const onTableResolvedRef = useRef(onTableResolved)
  const onToastNoticeRef = useRef(onToastNotice)
  const tRef = useRef(t)

  useEffect(() => {
    onTableResolvedRef.current = onTableResolved
    onToastNoticeRef.current = onToastNotice
    tRef.current = t
  }, [onTableResolved, onToastNotice, t])

  const verifyTableToken = useCallback(async (token: string, isActive: () => boolean) => {
    setNetworkError(false)
    try {
      const { data, error } = await supabase.rpc('get_table_by_token', { token })
      if (!isActive()) return
      if (error) {
        setNetworkError(true)
        setTable(null)
        onTableResolvedRef.current?.(null, token)
      } else if (data && data[0]) {
        const resolvedTable = data[0] as { id: string; label: string }
        setTable(resolvedTable)
        onTableResolvedRef.current?.(resolvedTable, token)
      } else {
        setTable(null)
        onTableResolvedRef.current?.(null, token)
        onToastNoticeRef.current?.(tRef.current('toast_qr_expired'))
      }
      setTableChecked(true)
    } catch {
      if (!isActive()) return
      setNetworkError(true)
      setTableChecked(true)
    }
  }, [supabase])

  useEffect(() => {
    let active = true

    void Promise.resolve().then(() => {
      if (!active) return
      const params = new URLSearchParams(window.location.search)
      const token = params.get('mesa') || params.get('token')

      if (!token) {
        setTableChecked(true)
        onTableResolvedRef.current?.(null, null)
        return
      }

      setMesaToken(token)
      void verifyTableToken(token, () => active)
    })

    return () => {
      active = false
    }
  }, [verifyTableToken])

  async function handleServiceRequest(type: 'waiter' | 'bill') {
    if (!table || !mesaToken) {
      onToastNoticeRef.current?.(t('toast_scan_qr_prompt'))
      return
    }

    setLoadingAction(type)
    try {
      const { error } = await supabase.from('service_requests').insert({
        table_id: table.id,
        table_token: mesaToken,
        type,
      })

      if (error) {
        const isCooldown = error.code === '42501'
        onToastNoticeRef.current?.(
          isCooldown ? t('cart_err_wait_seconds') : t('toast_service_error'),
        )
      } else if (type === 'waiter') {
        onToastNoticeRef.current?.(t('toast_waiter_sent'))
      } else {
        onToastNoticeRef.current?.(t('toast_bill_sent'))
      }
    } catch {
      onToastNoticeRef.current?.(t('toast_service_error'))
    } finally {
      setLoadingAction(null)
    }
  }

  // Si aún se está verificando el token (o no ha montado en cliente), mostrar esqueleto fiel sin parpadeo
  if (!tableChecked) {
    return (
      <section className="service" aria-label={t('service_checking_aria')}>
        <div className="service-skeleton">
          <div className="service-info">
            <div className="sk-eyebrow skeleton-pulse" />
            <div className="sk-title skeleton-pulse" />
            <div className="sk-sub skeleton-pulse" />
          </div>
          <div className="service-actions">
            <div className="sk-btn skeleton-pulse" />
          </div>
        </div>
      </section>
    )
  }

  if (mesaToken && !table && networkError) {
    return (
      <section className="service" id="servicio-mesa" aria-label={t('service_notice_aria')}>
        <div className="service-card" style={{ borderLeft: '4px solid var(--amber, #f59e0b)' }}>
          <div className="service-info">
            <span className="eyebrow" style={{ color: 'var(--amber, #f59e0b)' }}>
              {t('service_notice_aria')}
            </span>
            <h2>{t('cart_err_connection')}</h2>
            <p>{t('toast_service_error')}</p>
          </div>
          <div className="service-actions">
            <button
              type="button"
              className="service-btn primary"
              onClick={() => {
                setTableChecked(false)
                void verifyTableToken(mesaToken, () => true)
              }}
            >
              <span>↻</span>
              <span>Reintentar</span>
            </button>
          </div>
        </div>
      </section>
    )
  }

  // Si el token es inválido o no existe la mesa, mostrar aviso amigable para pedir en barra
  if (mesaToken && !table) {
    return (
      <section className="service" id="servicio-mesa" aria-label={t('service_notice_aria')}>
        <div className="service-card" style={{ borderLeft: '4px solid var(--amber, #f59e0b)' }}>
          <div className="service-info">
            <span className="eyebrow" style={{ color: 'var(--amber, #f59e0b)' }}>
              {t('service_qr_invalid_title')}
            </span>
            <h2>{t('service_qr_invalid_heading')}</h2>
            <p>{t('service_qr_invalid_desc')}</p>
          </div>
          <div className="service-actions">
            <a href="#menu" className="service-btn primary" id="btn-continuar-barra">
              <span>☕</span>
              <span>{t('service_continue_counter')}</span>
            </a>
          </div>
        </div>
      </section>
    )
  }

  return (
    <section className="service" id="servicio-mesa" aria-label={t('service_aria')}>
      <div className="service-card">
        <div className="service-info">
          <span className="eyebrow">
            {table ? `${t('service_eyebrow_table_prefix')} ${table.label}` : t('service_eyebrow_delivery')}
          </span>
          <h2>{table ? `${t('table_label_prefix')} ${table.label} ${t('service_heading_table_suffix')}` : t('service_heading_general')}</h2>
          <p>
            {table
              ? t('service_desc_table')
              : t('service_desc_general')}
          </p>
          {estimatedWaitTime && (
            <div className="service-wait-time" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: '0.85rem', color: 'var(--text-muted)', marginTop: 8 }}>
              <span>⏱️ {t('service_estimated_wait')}: <strong>{estimatedWaitTime}</strong></span>
            </div>
          )}
        </div>

        <div className="service-actions">
          {table ? (
            <>
              <button
                type="button"
                className="service-btn"
                onClick={() => handleServiceRequest('waiter')}
                disabled={loadingAction !== null}
                aria-label={t('service_call_waiter_aria')}
                id="btn-llamar-mesero"
              >
                <span>🛎️</span>
                <span>{loadingAction === 'waiter' ? t('service_calling_waiter') : t('service_call_waiter')}</span>
              </button>
              <button
                type="button"
                className="service-btn primary"
                onClick={() => handleServiceRequest('bill')}
                disabled={loadingAction !== null}
                aria-label={t('service_request_bill_aria')}
                id="btn-pedir-cuenta"
              >
                <span>🧾</span>
                <span>{loadingAction === 'bill' ? t('service_requesting_bill') : t('service_request_bill')}</span>
              </button>
            </>
          ) : (
            <a href="#menu" className="service-btn primary" id="btn-explorar-carta">
              <span>☕</span>
              <span>{t('service_explore_menu')}</span>
            </a>
          )}
        </div>
      </div>
    </section>
  )
}
