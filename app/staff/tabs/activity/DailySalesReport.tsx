'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { DailySalesSummary, OrderRequest } from '../../types'
import { formatCop } from '@/lib/format'
import { getPaymentMethodLabel } from './PaymentMethodPicker'

export function getBogotaDateString(date: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Bogota',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date)
  const map = Object.fromEntries(parts.map((p) => [p.type, p.value]))
  return `${map.year}-${map.month}-${map.day}`
}

function getOrderBogotaDate(iso: string): string {
  return getBogotaDateString(new Date(iso))
}

function formatBogotaTime(iso: string): string {
  try {
    return new Date(iso).toLocaleTimeString('es-CO', {
      timeZone: 'America/Bogota',
      hour: '2-digit',
      minute: '2-digit',
    })
  } catch {
    return ''
  }
}

function csvSafeCell(value: string | number): string {
  const raw = String(value)
  const sanitized = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw
  return `"${sanitized.replace(/"/g, '""')}"`
}

const EMPTY_SUMMARY = (date: string): DailySalesSummary => ({
  date,
  total_cop: 0,
  orders_count: 0,
  by_method: {
    cash: { total_cop: 0, count: 0 },
    transfer: { total_cop: 0, count: 0 },
    card: { total_cop: 0, count: 0 },
    unset: { total_cop: 0, count: 0 },
  },
})

type DailySalesReportProps = {
  supabase: SupabaseClient
  orders: OrderRequest[]
  refreshSignal: number
}

export default function DailySalesReport({
  supabase,
  orders,
  refreshSignal,
}: DailySalesReportProps) {
  const todayBogota = useMemo(() => getBogotaDateString(), [])
  const [selectedDate, setSelectedDate] = useState<string>(todayBogota)
  const [summary, setSummary] = useState<DailySalesSummary | null>(null)
  const [loading, setLoading] = useState<boolean>(true)
  const [error, setError] = useState<string>('')
  const [showPrintPreview, setShowPrintPreview] = useState<boolean>(false)
  const [portalNode, setPortalNode] = useState<HTMLElement | null>(null)

  const fetchSales = useCallback(
    async (dateStr: string) => {
      setLoading(true)
      setError('')
      try {
        const { data, error: rpcErr } = await supabase.rpc('get_daily_sales', {
          p_date: dateStr,
        })
        if (rpcErr) {
          throw rpcErr
        }
        if (data && typeof data === 'object') {
          setSummary(data as DailySalesSummary)
        } else {
          setSummary(EMPTY_SUMMARY(dateStr))
        }
      } catch (err) {
        setError(
          err instanceof Error
            ? `No se pudo cargar el resumen de ventas: ${err.message}`
            : 'No se pudo cargar el resumen de ventas del día.',
        )
      } finally {
        setLoading(false)
      }
    },
    [supabase],
  )

  useEffect(() => {
    let active = true
    void Promise.resolve().then(() => {
      if (active) void fetchSales(selectedDate)
    })
    return () => {
      active = false
    }
  }, [selectedDate, refreshSignal, fetchSales])

  // Gestionar nodo portal #print-root limpiamente dentro de useEffect (sin mutar DOM en render)
  useEffect(() => {
    if (!showPrintPreview) return
    let active = true
    let node = document.getElementById('print-root')
    let created = false
    if (!node) {
      node = document.createElement('div')
      node.id = 'print-root'
      document.body.appendChild(node)
      created = true
    }
    const targetNode = node
    void Promise.resolve().then(() => {
      if (active) setPortalNode(targetNode)
    })

    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') setShowPrintPreview(false)
    }
    window.addEventListener('keydown', onKeyDown)

    return () => {
      active = false
      window.removeEventListener('keydown', onKeyDown)
      if (created && targetNode.parentNode && targetNode.childNodes.length === 0) {
        targetNode.parentNode.removeChild(targetNode)
      }
    }
  }, [showPrintPreview])

  // Comandas entregadas del día seleccionado disponibles en memoria para el detalle del reporte
  const deliveredOrdersForDate = useMemo(() => {
    return orders
      .filter((o) => o.status === 'delivered' && getOrderBogotaDate(o.created_at) === selectedDate)
      .map((o) => {
        const total = (o.items || []).reduce(
          (sum, it) => sum + (it.price_cop_snapshot || 0) * (it.quantity ?? 1),
          0,
        )
        return {
          ...o,
          totalCop: total,
        }
      })
  }, [orders, selectedDate])

  function handleDownloadCsv() {
    const data = summary || EMPTY_SUMMARY(selectedDate)
    const rows: string[] = [
      ['Fecha (Bogotá)', 'Comanda', 'Mesa', 'Hora', 'Método de pago', 'Total COP'].map(csvSafeCell).join(','),
      ...deliveredOrdersForDate.map((o) =>
        [
          selectedDate,
          `#${o.id.slice(0, 5).toUpperCase()}`,
          o.table?.label || 'General',
          formatBogotaTime(o.created_at),
          getPaymentMethodLabel(o.payment_method),
          o.totalCop,
        ]
          .map(csvSafeCell)
          .join(','),
      ),
      '',
      ['Resumen', 'Comandas', 'Total COP'].map(csvSafeCell).join(','),
      ['Total Vendido', data.orders_count, data.total_cop].map(csvSafeCell).join(','),
      ['Efectivo', data.by_method.cash.count, data.by_method.cash.total_cop].map(csvSafeCell).join(','),
      ['Transferencia', data.by_method.transfer.count, data.by_method.transfer.total_cop].map(csvSafeCell).join(','),
      ['Tarjeta', data.by_method.card.count, data.by_method.card.total_cop].map(csvSafeCell).join(','),
      ['Sin definir', data.by_method.unset.count, data.by_method.unset.total_cop].map(csvSafeCell).join(','),
    ]

    const blob = new Blob(['\uFEFF' + rows.join('\r\n')], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `yarumo-ventas-${selectedDate}.csv`
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    URL.revokeObjectURL(url)
  }

  const effective = summary || EMPTY_SUMMARY(selectedDate)
  const hasUnset = effective.by_method.unset.count > 0

  return (
    <section className="daily-sales-panel" aria-label="Resumen de Ventas Diarias" data-testid="daily-sales-panel">
      <div className="daily-sales-header">
        <div>
          <span className="eyebrow">Cierre y control de caja (America/Bogotá)</span>
          <h3>Resumen de Ventas Diarias</h3>
        </div>

        <div className="daily-sales-controls">
          <label htmlFor="daily-sales-date" className="daily-sales-date-label">
            <span>Fecha:</span>
            <input
              id="daily-sales-date"
              type="date"
              className="input input-sm daily-sales-date-input"
              value={selectedDate}
              max={todayBogota}
              onChange={(e) => {
                const next = e.target.value
                if (!next) return
                setSelectedDate(next > todayBogota ? todayBogota : next)
              }}
            />
          </label>

          <button
            type="button"
            className="btn btn-sm btn-outline daily-sales-action-btn"
            onClick={() => setShowPrintPreview(true)}
            disabled={loading}
            id="btn-print-daily-sales"
          >
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <polyline points="6 9 6 2 18 2 18 9" />
              <path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2" />
              <rect x="6" y="14" width="12" height="8" />
            </svg>
            <span>Imprimir reporte</span>
          </button>

          <button
            type="button"
            className="btn btn-sm btn-outline daily-sales-action-btn"
            onClick={handleDownloadCsv}
            disabled={loading}
            id="btn-export-daily-sales-csv"
          >
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
              <polyline points="7 10 12 15 17 10" />
              <line x1="12" y1="15" x2="12" y2="3" />
            </svg>
            <span>CSV</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="alert alert-error daily-sales-alert" role="alert">
          <span>{error}</span>
          <button
            type="button"
            className="btn btn-sm btn-outline"
            onClick={() => void fetchSales(selectedDate)}
          >
            Reintentar
          </button>
        </div>
      )}

      {loading ? (
        <div className="daily-sales-kpi-grid" aria-busy="true">
          {[0, 1, 2, 3].map((idx) => (
            <div key={idx} className="daily-sales-kpi-card is-skeleton">
              <span className="kpi-label">Cargando…</span>
              <strong className="kpi-value">—</strong>
            </div>
          ))}
        </div>
      ) : (
        <>
          <div className="daily-sales-kpi-grid">
            <div className="daily-sales-kpi-card is-primary" data-testid="kpi-total-sales">
              <span className="kpi-label">Total vendido</span>
              <strong className="kpi-value">{formatCop(effective.total_cop)}</strong>
              <small className="kpi-meta">
                {effective.orders_count} {effective.orders_count === 1 ? 'comanda entregada' : 'comandas entregadas'}
              </small>
            </div>

            <div className="daily-sales-kpi-card" data-testid="kpi-cash-sales">
              <span className="kpi-label">Efectivo</span>
              <strong className="kpi-value">{formatCop(effective.by_method.cash.total_cop)}</strong>
              <small className="kpi-meta">
                {effective.by_method.cash.count} {effective.by_method.cash.count === 1 ? 'comanda' : 'comandas'}
              </small>
            </div>

            <div className="daily-sales-kpi-card" data-testid="kpi-transfer-sales">
              <span className="kpi-label">Transferencia</span>
              <strong className="kpi-value">{formatCop(effective.by_method.transfer.total_cop)}</strong>
              <small className="kpi-meta">
                {effective.by_method.transfer.count}{' '}
                {effective.by_method.transfer.count === 1 ? 'comanda' : 'comandas'}
              </small>
            </div>

            <div className="daily-sales-kpi-card" data-testid="kpi-card-sales">
              <span className="kpi-label">Tarjeta</span>
              <strong className="kpi-value">{formatCop(effective.by_method.card.total_cop)}</strong>
              <small className="kpi-meta">
                {effective.by_method.card.count} {effective.by_method.card.count === 1 ? 'comanda' : 'comandas'}
              </small>
            </div>

            {hasUnset && (
              <div className="daily-sales-kpi-card is-warning" data-testid="kpi-unset-sales">
                <span className="kpi-label">Sin definir</span>
                <strong className="kpi-value">{formatCop(effective.by_method.unset.total_cop)}</strong>
                <small className="kpi-meta">
                  {effective.by_method.unset.count}{' '}
                  {effective.by_method.unset.count === 1 ? 'comanda pendiente de método' : 'comandas sin método'}
                </small>
              </div>
            )}
          </div>

          {effective.orders_count === 0 && !error && (
            <p className="daily-sales-empty">
              No hay comandas entregadas registradas para el {selectedDate}.
            </p>
          )}
        </>
      )}

      {showPrintPreview &&
        portalNode &&
        createPortal(
          <div
            className="print-modal-overlay no-print-backdrop"
            role="dialog"
            aria-modal="true"
            aria-label="Imprimir reporte de ventas diarias"
            onClick={() => setShowPrintPreview(false)}
          >
            <div className="print-modal-container daily-report-modal" onClick={(e) => e.stopPropagation()}>
              <div className="print-modal-toolbar no-print">
                <div className="toolbar-left">
                  <h3 style={{ margin: 0 }}>🖨️ Reporte de Ventas · {selectedDate}</h3>
                  <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                    Zona horaria: America/Bogotá (solo comandas entregadas)
                  </span>
                </div>
                <div className="toolbar-actions">
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => window.print()}
                    id="btn-confirm-print-daily-report"
                  >
                    🖨️ Imprimir / Guardar PDF
                  </button>
                  <button
                    type="button"
                    className="btn btn-outline"
                    onClick={() => setShowPrintPreview(false)}
                  >
                    Cerrar
                  </button>
                </div>
              </div>

              <div className="daily-report-print-sheet" id="printable-daily-sales">
                <header className="daily-report-print-head">
                  <h1>YARUMO COFFEE — REPORTE DE VENTAS DIARIAS</h1>
                  <p>Fecha: {selectedDate} · Zona: America/Bogotá</p>
                </header>

                <div className="daily-report-print-kpis">
                  <div>
                    <span>Total vendido</span>
                    <strong>{formatCop(effective.total_cop)}</strong>
                    <small>{effective.orders_count} comandas</small>
                  </div>
                  <div>
                    <span>Efectivo</span>
                    <strong>{formatCop(effective.by_method.cash.total_cop)}</strong>
                    <small>{effective.by_method.cash.count} comandas</small>
                  </div>
                  <div>
                    <span>Transferencia</span>
                    <strong>{formatCop(effective.by_method.transfer.total_cop)}</strong>
                    <small>{effective.by_method.transfer.count} comandas</small>
                  </div>
                  <div>
                    <span>Tarjeta</span>
                    <strong>{formatCop(effective.by_method.card.total_cop)}</strong>
                    <small>{effective.by_method.card.count} comandas</small>
                  </div>
                  {hasUnset && (
                    <div>
                      <span>Sin definir</span>
                      <strong>{formatCop(effective.by_method.unset.total_cop)}</strong>
                      <small>{effective.by_method.unset.count} comandas</small>
                    </div>
                  )}
                </div>

                <table className="daily-report-table">
                  <thead>
                    <tr>
                      <th>Comanda</th>
                      <th>Mesa</th>
                      <th>Hora</th>
                      <th>Método de pago</th>
                      <th style={{ textAlign: 'right' }}>Total</th>
                    </tr>
                  </thead>
                  <tbody>
                    {deliveredOrdersForDate.length === 0 ? (
                      <tr>
                        <td colSpan={5} style={{ textAlign: 'center', padding: '16px' }}>
                          Sin detalle de comandas entregadas en la vista actual para esta fecha.
                        </td>
                      </tr>
                    ) : (
                      deliveredOrdersForDate.map((ord) => (
                        <tr key={ord.id}>
                          <td>#{ord.id.slice(0, 5).toUpperCase()}</td>
                          <td>Mesa {ord.table?.label || 'General'}</td>
                          <td>{formatBogotaTime(ord.created_at)}</td>
                          <td>{getPaymentMethodLabel(ord.payment_method)}</td>
                          <td style={{ textAlign: 'right', fontWeight: 700 }}>{formatCop(ord.totalCop)}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>,
          portalNode,
        )}
    </section>
  )
}
