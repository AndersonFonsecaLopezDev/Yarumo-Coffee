'use client'

import { useEffect, useMemo, useState } from 'react'
import type {
  CafeTable,
  MenuCategory,
  MenuItem,
  OrderRequest,
  PaymentMethod,
  Request,
} from '../types'
import { createClient } from '@/lib/supabase/client'
import { useUrlFilters, useDebouncedValue, normalizeText } from '@/lib/filters'
import { useConfirm } from '@/components/ConfirmModal'
import { formatCop } from '@/lib/format'
import ActivityFilters, { type ActivityFilterState } from './activity/ActivityFilters'
import ManualOrderModal from './activity/ManualOrderModal'
import DailySalesReport from './activity/DailySalesReport'
import { DeliveryPaymentModal, PaymentMethodPicker } from './activity/PaymentMethodPicker'

const DEFAULT_ACTIVITY_FILTERS: ActivityFilterState = {
  type: 'all',
  status: 'active',
  table: 'all',
  payment: 'all',
  q: '',
}

type ActivityTabProps = {
  orders: OrderRequest[]
  requests: Request[]
  tables: CafeTable[]
  items: MenuItem[]
  categories: MenuCategory[]
  onRefresh: () => void
}

function getOrderStatusText(status: string): string {
  switch (status) {
    case 'pending':
      return 'Pendiente'
    case 'acknowledged':
      return 'Recibido'
    case 'preparing':
      return 'En preparación'
    case 'delivered':
      return 'Entregado'
    case 'cancelled':
      return 'Cancelado'
    default:
      return status
  }
}

export default function ActivityTab({
  orders,
  requests,
  tables,
  items,
  categories,
  onRefresh,
}: ActivityTabProps) {
  const [supabase] = useState(() => createClient())
  const [updatingId, setUpdatingId] = useState<string | null>(null)
  const [paymentUpdatingId, setPaymentUpdatingId] = useState<string | null>(null)
  const [optimisticPayments, setOptimisticPayments] = useState<Record<string, PaymentMethod | null>>({})
  const [actionError, setActionError] = useState<string>('')
  const [salesRefreshSignal, setSalesRefreshSignal] = useState<number>(0)
  const [deliveringOrder, setDeliveringOrder] = useState<{
    id: string
    code: string
    tableLabel: string
    totalLabel: string
  } | null>(null)
  const [now, setNow] = useState(() => Date.now())
  const { confirm, ConfirmDialog } = useConfirm()

  useEffect(() => {
    const timer = setInterval(() => {
      setNow(Date.now())
    }, 30000)
    return () => clearInterval(timer)
  }, [])

  // Filtros sincronizados con URL usando defaults estables
  const { filters, setFilter, resetFilters, hasActiveFilters } = useUrlFilters(
    'act',
    DEFAULT_ACTIVITY_FILTERS,
  )

  const debouncedQ = useDebouncedValue(filters.q, 200)
  const [manualOrderTable, setManualOrderTable] = useState<CafeTable | null>(null)

  const getEffectivePayment = (ord: OrderRequest): PaymentMethod | null => {
    if (Object.prototype.hasOwnProperty.call(optimisticPayments, ord.id)) {
      return optimisticPayments[ord.id]
    }
    return ord.payment_method ?? null
  }

  // Actualizar estado de comanda (con soporte opcional para registrar pago al entregar)
  async function updateOrderStatus(
    id: string,
    newStatus: 'acknowledged' | 'preparing' | 'delivered' | 'cancelled',
    paymentMethod?: PaymentMethod | null,
  ) {
    setUpdatingId(id)
    setActionError('')
    try {
      const nowIso = new Date().toISOString()
      const updates: Record<string, unknown> = { status: newStatus }
      if (newStatus === 'acknowledged') updates.acknowledged_at = nowIso
      if (newStatus === 'delivered') {
        updates.delivered_at = nowIso
        if (paymentMethod !== undefined) {
          updates.payment_method = paymentMethod
          updates.paid_at = paymentMethod ? nowIso : null
        }
      }

      const { error } = await supabase.from('order_requests').update(updates).eq('id', id)
      if (error) {
        setActionError(`No se pudo actualizar la comanda: ${error.message}`)
        return
      }

      if (newStatus === 'delivered' && paymentMethod !== undefined) {
        setOptimisticPayments((prev) => ({ ...prev, [id]: paymentMethod }))
      }
      if (newStatus === 'delivered' || newStatus === 'cancelled') {
        setSalesRefreshSignal((n) => n + 1)
      }
      onRefresh()
    } catch {
      setActionError('Error de conexión al actualizar la comanda.')
    } finally {
      setUpdatingId(null)
    }
  }

  // Actualizar método de pago directamente con actualización optimista y rollback en error
  async function updateOrderPaymentMethod(order: OrderRequest, nextMethod: PaymentMethod | null) {
    const previousMethod = getEffectivePayment(order)
    setPaymentUpdatingId(order.id)
    setActionError('')
    setOptimisticPayments((prev) => ({ ...prev, [order.id]: nextMethod }))

    try {
      const { error } = await supabase.rpc('update_order_payment_method', {
        p_order_id: order.id,
        p_payment_method: nextMethod,
      })

      if (error) {
        // Rollback en caso de error
        setOptimisticPayments((prev) => ({ ...prev, [order.id]: previousMethod }))
        setActionError(`No se pudo guardar el método de pago: ${error.message}`)
        return
      }

      setSalesRefreshSignal((n) => n + 1)
      onRefresh()
    } catch {
      setOptimisticPayments((prev) => ({ ...prev, [order.id]: previousMethod }))
      setActionError('Error de conexión al actualizar el método de pago.')
    } finally {
      setPaymentUpdatingId(null)
    }
  }

  // Completar solicitud de servicio (mesero o cuenta)
  async function completeRequest(id: string) {
    setUpdatingId(id)
    setActionError('')
    try {
      const { error } = await supabase
        .from('service_requests')
        .update({ status: 'done', completed_at: new Date().toISOString() })
        .eq('id', id)

      if (error) {
        setActionError(`No se pudo marcar la solicitud como atendida: ${error.message}`)
        return
      }
      onRefresh()
    } catch {
      setActionError('Error de conexión al actualizar la solicitud.')
    } finally {
      setUpdatingId(null)
    }
  }

  function openManualOrder(tableItem?: CafeTable | null) {
    const targetTable = tableItem || tables.find((t) => t.active) || tables[0] || null
    if (!targetTable) {
      setActionError('No hay mesas activas configuradas para crear una comanda manual.')
      return
    }
    setActionError('')
    setManualOrderTable(targetTable)
  }

  function getElapsedMinutes(isoString?: string | null): number {
    if (!isoString) return 0
    const diff = now - new Date(isoString).getTime()
    return Math.max(0, Math.floor(diff / 60000))
  }

  // Filtrar solicitudes antes del corte por tipo (para conteos precisos en pestañas segmentadas)
  const matchingRequests = useMemo(() => {
    const norm = normalizeText(debouncedQ)
    if (filters.payment !== 'all') return []

    return requests.filter((r) => {
      if (filters.status === 'active' && (r.status === 'done' || r.status === 'cancelled')) return false
      if (
        filters.status === 'delivered' ||
        filters.status === 'preparing' ||
        filters.status === 'acknowledged'
      ) {
        return false
      }
      if (filters.status === 'cancelled' && r.status !== 'cancelled') return false
      if (filters.status === 'pending' && r.status !== 'pending') return false

      if (filters.table !== 'all') {
        const matchTable = r.table_id === filters.table || r.table?.label === filters.table
        if (!matchTable) return false
      }

      if (norm) {
        const tableLabel = normalizeText(r.table?.label)
        const typeText = r.type === 'waiter' ? 'mesero llamado' : 'cuenta'
        if (!tableLabel.includes(norm) && !typeText.includes(norm)) return false
      }

      return true
    })
  }, [requests, filters.status, filters.table, filters.payment, debouncedQ])

  const matchingOrders = useMemo(() => {
    const norm = normalizeText(debouncedQ)

    return orders.filter((o) => {
      if (filters.status === 'active' && (o.status === 'delivered' || o.status === 'cancelled')) return false
      if (filters.status !== 'all' && filters.status !== 'active' && o.status !== filters.status) return false

      if (filters.table !== 'all') {
        const matchTable = o.table_id === filters.table || o.table?.label === filters.table
        if (!matchTable) return false
      }

      if (filters.payment !== 'all') {
        const effectivePayment = Object.prototype.hasOwnProperty.call(optimisticPayments, o.id)
          ? optimisticPayments[o.id]
          : o.payment_method ?? null
        if (filters.payment === 'unset') {
          if (effectivePayment !== null) return false
        } else if (effectivePayment !== filters.payment) {
          return false
        }
      }

      if (norm) {
        const tableLabel = normalizeText(o.table?.label)
        const notes = normalizeText(o.notes)
        const itemsMatch = (o.items || []).some(
          (it) =>
            normalizeText(it.name_snapshot).includes(norm) ||
            normalizeText(it.item_notes).includes(norm),
        )
        const orderId = (o.id || '').toLowerCase()
        if (!tableLabel.includes(norm) && !notes.includes(norm) && !itemsMatch && !orderId.includes(norm)) {
          return false
        }
      }

      return true
    })
  }, [orders, filters.status, filters.table, filters.payment, debouncedQ, optimisticPayments])

  const filteredRequests = filters.type === 'orders' ? [] : matchingRequests
  const filteredOrders = filters.type === 'requests' ? [] : matchingOrders

  return (
    <div className="tab-pane">
      <div
        className="section-header"
        style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 14 }}
      >
        <div>
          <h2>Actividad en Mesa y Comandas</h2>
          <p>Supervisa las solicitudes de mesero, pedidos, cobros y ventas del día en tiempo real.</p>
        </div>
        <button
          type="button"
          className="btn-manual-order-primary"
          onClick={() => {
            const firstActive = tables.find((t) => t.active) || tables[0]
            openManualOrder(firstActive || null)
          }}
          title="Crear nueva comanda manual para una mesa"
        >
          <span style={{ fontSize: '15px', fontWeight: 'bold' }}>+</span>
          <span>Solicitar comanda manual</span>
        </button>
      </div>

      {/* Panel Resumen de Ventas Diarias */}
      <DailySalesReport
        supabase={supabase}
        orders={orders}
        refreshSignal={salesRefreshSignal}
      />

      {actionError && (
        <div className="alert alert-error" role="alert" style={{ marginTop: 14 }}>
          {actionError}
        </div>
      )}

      {/* Barra de Filtros de Actividad */}
      <ActivityFilters
        filters={filters}
        setFilter={setFilter}
        resetFilters={resetFilters}
        hasActiveFilters={hasActiveFilters}
        tables={tables}
        pendingRequestsCount={matchingRequests.length}
        activeOrdersCount={matchingOrders.length}
        visibleTotalCount={filteredRequests.length + filteredOrders.length}
      />

      <div style={{ display: 'flex', flexDirection: 'column', gap: 20, marginTop: 14 }}>
        {/* Solicitudes de servicio (Mesero / Cuenta) */}
        {(filters.type === 'all' || filters.type === 'requests') && filteredRequests.length > 0 && (
          <div>
            <h3 style={{ fontSize: '1.1rem', margin: '0 0 12px', color: 'var(--orange)' }}>
              🛎️ Llamados y Cuentas ({filteredRequests.length})
            </h3>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: 14 }}>
              {filteredRequests.map((req) => {
                const isClosed = req.status === 'done' || req.status === 'cancelled'
                const elapsed = getElapsedMinutes(req.created_at)
                return (
                  <div
                    key={req.id}
                    className="card"
                    style={{
                      padding: 16,
                      background: req.type === 'bill' ? 'rgba(239, 128, 91, 0.12)' : 'rgba(217, 232, 106, 0.14)',
                      border: '1.5px solid var(--border)',
                      borderRadius: 14,
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: 10,
                    }}
                  >
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                        <strong style={{ fontSize: '1.05rem' }}>
                          {req.type === 'waiter' ? '🛎️ Llamar mesero' : '🧾 Pide la cuenta'}
                        </strong>
                        {!isClosed && (
                          <span className={`waiting-badge ${elapsed >= 5 ? 'waiting-delayed' : ''}`}>
                            {elapsed >= 5 ? `⚠️ Hace ${elapsed} min` : `🕒 Hace ${elapsed} min`}
                          </span>
                        )}
                      </div>
                      <div style={{ fontSize: '0.85rem', marginTop: 4 }}>
                        Mesa <strong>{req.table?.label || 'General'}</strong>
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: 6 }}>
                      {!isClosed && req.type === 'waiter' && (
                        <button
                          type="button"
                          className="btn btn-sm btn-outline"
                          onClick={() => {
                            const matched = tables.find(
                              (t) => t.id === req.table_id || t.label === req.table?.label,
                            )
                            openManualOrder(matched || null)
                          }}
                          title="Tomar comanda para esta mesa"
                        >
                          + Pedido
                        </button>
                      )}
                      {!isClosed && (
                        <button
                          type="button"
                          className="btn btn-sm btn-primary"
                          disabled={updatingId === req.id}
                          onClick={() => void completeRequest(req.id)}
                        >
                          Atendido ✓
                        </button>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        )}

        {/* Comandas de Pedidos */}
        {(filters.type === 'all' || filters.type === 'orders') && (
          <div>
            <h3 style={{ fontSize: '1.1rem', margin: '0 0 12px' }}>
              ☕ Comandas de Pedidos ({filteredOrders.length})
            </h3>
            {filteredOrders.length === 0 ? (
              <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem', margin: 0 }}>
                  No hay pedidos que coincidan con los filtros seleccionados.
                </p>
                <button
                  type="button"
                  className="btn btn-sm btn-outline"
                  onClick={() => {
                    const firstActive = tables.find((t) => t.active) || tables[0]
                    openManualOrder(firstActive || null)
                  }}
                >
                  + Tomar comanda ahora
                </button>
              </div>
            ) : (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))', gap: 16 }}>
                {filteredOrders.map((ord) => {
                  const total = (ord.items || []).reduce(
                    (sum, it) => sum + (it.price_cop_snapshot || 0) * (it.quantity ?? 1),
                    0,
                  )
                  const elapsedMins = getElapsedMinutes(ord.created_at)
                  const isDelayed =
                    ['pending', 'acknowledged', 'preparing'].includes(ord.status) && elapsedMins >= 15
                  const orderCode = ord.id.slice(0, 5).toUpperCase()
                  const effectivePayment = getEffectivePayment(ord)

                  return (
                    <div
                      key={ord.id}
                      className="card"
                      data-testid={`order-card-${ord.id}`}
                      style={{
                        padding: 18,
                        background: 'var(--surface-card)',
                        border: isDelayed ? '2px solid #ef4444' : '1.5px solid var(--border)',
                        borderRadius: 16,
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 12,
                      }}
                    >
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'flex-start',
                          flexWrap: 'wrap',
                          gap: 6,
                        }}
                      >
                        <div>
                          <strong>Mesa {ord.table?.label || 'Sin mesa'}</strong>
                          <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginLeft: 8 }}>
                            #{orderCode}
                          </span>
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                          {['pending', 'acknowledged', 'preparing'].includes(ord.status) && (
                            <span className={`waiting-badge ${isDelayed ? 'waiting-delayed' : ''}`}>
                              {isDelayed ? `⚠️ Demora: hace ${elapsedMins} min` : `🕒 Hace ${elapsedMins} min`}
                            </span>
                          )}
                          {ord.status === 'delivered' && (
                            <span className="waiting-badge" style={{ color: '#16a34a' }}>
                              ✓ Entregado {ord.delivered_at ? `hace ${getElapsedMinutes(ord.delivered_at)} min` : ''}
                            </span>
                          )}
                          <span className={`status-pill status-${ord.status}`}>
                            {getOrderStatusText(ord.status)}
                          </span>
                        </div>
                      </div>

                      <div
                        style={{
                          borderTop: '1px solid var(--border)',
                          paddingTop: 10,
                          display: 'flex',
                          flexDirection: 'column',
                          gap: 6,
                        }}
                      >
                        {(ord.items || []).map((it) => (
                          <div
                            key={it.id}
                            style={{ display: 'flex', flexDirection: 'column', gap: 2, fontSize: '0.875rem' }}
                          >
                            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                              <span>
                                <strong>{it.quantity}x</strong> {it.name_snapshot}
                              </span>
                              <span>{formatCop((it.price_cop_snapshot || 0) * (it.quantity ?? 1))}</span>
                            </div>
                            {it.item_notes && (
                              <span className="order-item-notes-line">↳ {it.item_notes}</span>
                            )}
                          </div>
                        ))}
                      </div>

                      {ord.notes && (
                        <p style={{ margin: 0, fontSize: '0.8rem', color: 'var(--text-muted)', fontStyle: 'italic' }}>
                          Nota: {ord.notes}
                        </p>
                      )}

                      <div
                        style={{
                          borderTop: '1px solid var(--border)',
                          paddingTop: 10,
                          display: 'flex',
                          flexDirection: 'column',
                          gap: 10,
                        }}
                      >
                        <div
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            flexWrap: 'wrap',
                            gap: 8,
                          }}
                        >
                          <strong>Total: {formatCop(total)}</strong>
                          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                            {ord.status === 'pending' && (
                              <button
                                type="button"
                                className="btn btn-sm btn-outline"
                                disabled={updatingId === ord.id}
                                onClick={() => void updateOrderStatus(ord.id, 'acknowledged')}
                              >
                                Recibir 👀
                              </button>
                            )}
                            {ord.status === 'acknowledged' && (
                              <button
                                type="button"
                                className="btn btn-sm btn-outline"
                                disabled={updatingId === ord.id}
                                onClick={() => void updateOrderStatus(ord.id, 'preparing')}
                              >
                                A preparación ☕
                              </button>
                            )}
                            {ord.status === 'preparing' && (
                              <button
                                type="button"
                                className="btn btn-sm btn-primary"
                                disabled={updatingId === ord.id}
                                onClick={() =>
                                  setDeliveringOrder({
                                    id: ord.id,
                                    code: orderCode,
                                    tableLabel: ord.table?.label || 'General',
                                    totalLabel: formatCop(total),
                                  })
                                }
                              >
                                Entregar ✓
                              </button>
                            )}
                            {ord.status !== 'cancelled' && ord.status !== 'delivered' && (
                              <button
                                type="button"
                                className="btn btn-sm btn-danger"
                                disabled={updatingId === ord.id}
                                onClick={async () => {
                                  const ok = await confirm({
                                    title: '¿Cancelar comanda?',
                                    message: `¿Estás seguro de que deseas cancelar la comanda #${orderCode} de la Mesa ${ord.table?.label || 'General'}?`,
                                    confirmText: 'Cancelar pedido',
                                    danger: true,
                                  })
                                  if (ok) {
                                    void updateOrderStatus(ord.id, 'cancelled')
                                  }
                                }}
                                title="Cancelar comanda"
                                aria-label={`Cancelar comanda #${orderCode}`}
                              >
                                ✕
                              </button>
                            )}
                          </div>
                        </div>

                        {ord.status !== 'cancelled' && (
                          <PaymentMethodPicker
                            value={effectivePayment}
                            disabled={paymentUpdatingId === ord.id || updatingId === ord.id}
                            orderCode={orderCode}
                            onChange={(nextMethod) => void updateOrderPaymentMethod(ord, nextMethod)}
                          />
                        )}
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Modal confirmar entrega + método de pago */}
      {deliveringOrder && (
        <DeliveryPaymentModal
          orderCode={deliveringOrder.code}
          tableLabel={deliveringOrder.tableLabel}
          totalLabel={deliveringOrder.totalLabel}
          submitting={updatingId === deliveringOrder.id}
          onConfirm={async (method) => {
            const targetId = deliveringOrder.id
            setDeliveringOrder(null)
            await updateOrderStatus(targetId, 'delivered', method)
          }}
          onClose={() => setDeliveringOrder(null)}
        />
      )}

      {/* Modal toma manual de pedidos */}
      {manualOrderTable && (
        <ManualOrderModal
          table={manualOrderTable}
          tables={tables}
          items={items}
          categories={categories}
          supabase={supabase}
          onClose={() => setManualOrderTable(null)}
          onRefresh={onRefresh}
        />
      )}
      <ConfirmDialog />
    </div>
  )
}
