'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/client'
import { useScrollLock } from '@/lib/use-scroll-lock'
import { useI18n } from '@/lib/i18n'
import { useConfirm } from '@/components/ConfirmModal'
import { CartIcon, DeliveryScooterIcon, HotCoffeeIcon } from '@/components/icons/CategoryIcons'
import { SITE_URL } from '@/lib/site-url'
import { SITE_CONFIG } from '@/lib/site-config'
import { formatCop } from '@/lib/format'
import type { CartItem, TableOrder, TableOrderItem } from '@/lib/types'

export type { CartItem, TableOrder, TableOrderItem }

type DeliveryPaymentMethod = 'Efectivo' | 'Llave (Transferencia)'

type OrderCartProps = {
  cart: CartItem[]
  table: { id: string; label: string } | null
  mesaToken: string | null
  tableOrders?: TableOrder[]
  whatsappNumber?: string
  estimatedWaitTime?: string
  onOrdersRefresh?: () => void
  onUpdateQuantity: (indexOrId: number | string, delta: number) => void
  onUpdateItemNotes: (indexOrId: number | string, notes: string) => void
  onRemoveItem: (indexOrId: number | string) => void
  onClearCart: () => void
  onOrderSuccess: (orderId: string) => void
}

export default function OrderCart({
  cart,
  table,
  mesaToken,
  tableOrders: propTableOrders,
  whatsappNumber = SITE_CONFIG.phone.whatsapp,
  estimatedWaitTime,
  onOrdersRefresh,
  onUpdateQuantity,
  onUpdateItemNotes,
  onRemoveItem,
  onClearCart,
  onOrderSuccess,
}: OrderCartProps) {
  const { t, language, branding } = useI18n()
  const [supabase] = useState(() => createClient())
  const { confirm, ConfirmDialog } = useConfirm()
  const [isOpen, setIsOpen] = useState(false)
  const [orderNotes, setOrderNotes] = useState('')
  const [customerName, setCustomerName] = useState('')
  const [deliveryAddress, setDeliveryAddress] = useState('')
  const [customerPhone, setCustomerPhone] = useState('')
  const [paymentMethod, setPaymentMethod] = useState<DeliveryPaymentMethod>('Efectivo')
  const [submitting, setSubmitting] = useState(false)
  const [errorMessage, setErrorMessage] = useState('')
  const [internalOrders, setInternalOrders] = useState<TableOrder[]>([])

  const isInsideTable = Boolean(table && mesaToken)
  const effectiveOrders = propTableOrders ?? internalOrders
  const totalItems = cart.reduce((acc, curr) => acc + curr.quantity, 0)
  const totalPrice = cart.reduce(
    (acc, curr) => acc + (curr.effectivePrice ?? curr.item.price_cop) * curr.quantity,
    0,
  )
  const hasContent = totalItems > 0 || effectiveOrders.length > 0
  const drawerOpen = isOpen && hasContent

  const overlayRef = useRef<HTMLDivElement>(null)
  const dialogRef = useRef<HTMLDivElement>(null)
  const closeBtnRef = useRef<HTMLButtonElement>(null)
  const previousFocusRef = useRef<HTMLElement | null>(null)
  const dragStateRef = useRef<{
    pointerId: number | null
    startX: number
    startY: number
    startTime: number
    lastX: number
    lockedAxis: 'x' | 'y' | null
  }>({ pointerId: null, startX: 0, startY: 0, startTime: 0, lastX: 0, lockedAxis: null })

  function resetDrawerDragStyles() {
    const dialog = dialogRef.current
    const overlay = overlayRef.current
    if (dialog) {
      delete dialog.dataset.swiping
      dialog.style.transform = ''
    }
    if (overlay) {
      delete overlay.dataset.swiping
      overlay.style.opacity = ''
    }
  }

  function handleDrawerPointerDown(e: React.PointerEvent<HTMLDivElement>) {
    if (e.pointerType === 'mouse' && e.button !== 0) return
    const target = e.target as HTMLElement | null
    if (target?.closest('input, textarea, select, button, a')) return
    dragStateRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      startTime: performance.now(),
      lastX: e.clientX,
      lockedAxis: null,
    }
  }

  function handleDrawerPointerMove(e: React.PointerEvent<HTMLDivElement>) {
    const state = dragStateRef.current
    if (state.pointerId !== e.pointerId) return
    const dx = e.clientX - state.startX
    const dy = e.clientY - state.startY

    if (!state.lockedAxis) {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return
      if (Math.abs(dy) > Math.abs(dx)) {
        state.lockedAxis = 'y'
        return
      }
      state.lockedAxis = 'x'
      dialogRef.current?.setPointerCapture?.(e.pointerId)
    }

    if (state.lockedAxis !== 'x') return
    state.lastX = e.clientX

    const dialog = dialogRef.current
    const overlay = overlayRef.current
    if (!dialog) return

    const clampedX = dx < 0 ? dx * 0.2 : dx
    dialog.dataset.swiping = 'true'
    dialog.style.transform = `translate3d(${clampedX}px, 0, 0)`

    if (overlay) {
      overlay.dataset.swiping = 'true'
      const width = dialog.offsetWidth || 360
      const progress = Math.min(1, Math.max(0, clampedX / width))
      overlay.style.opacity = String(1 - progress * 0.75)
    }
  }

  function handleDrawerPointerEnd(e: React.PointerEvent<HTMLDivElement>) {
    const state = dragStateRef.current
    if (state.pointerId !== e.pointerId) return
    state.pointerId = null

    if (state.lockedAxis !== 'x') {
      state.lockedAxis = null
      return
    }
    state.lockedAxis = null

    const dialog = dialogRef.current
    const dx = Math.max(0, state.lastX - state.startX)
    const elapsed = Math.max(1, performance.now() - state.startTime)
    const velocity = dx / elapsed
    const width = dialog?.offsetWidth || 360

    resetDrawerDragStyles()
    if (dx > width * 0.35 || velocity > 0.45) {
      setIsOpen(false)
    }
  }

  const [prevHasContent, setPrevHasContent] = useState(hasContent)
  if (prevHasContent !== hasContent) {
    setPrevHasContent(hasContent)
    if (!hasContent && isOpen) {
      setIsOpen(false)
    }
  }

  useScrollLock(drawerOpen)

  useEffect(() => {
    if (!drawerOpen) return
    previousFocusRef.current = document.activeElement as HTMLElement | null
    closeBtnRef.current?.focus()

    function handleKeyDown(e: KeyboardEvent) {
      // No cerrar el carrito si hay un diálogo de confirmación abierto encima
      if (document.querySelector('[data-confirm-modal="true"]')) return

      if (e.key === 'Escape') {
        setIsOpen(false)
      } else if (e.key === 'Tab') {
        const dialog = dialogRef.current
        if (!dialog) return
        const focusables = dialog.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), input:not([disabled]), textarea:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])',
        )
        if (focusables.length === 0) return
        const first = focusables[0]
        const last = focusables[focusables.length - 1]
        if (e.shiftKey) {
          if (document.activeElement === first || !dialog.contains(document.activeElement)) {
            e.preventDefault()
            last.focus()
          }
        } else {
          if (document.activeElement === last || !dialog.contains(document.activeElement)) {
            e.preventDefault()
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
  }, [drawerOpen])

  function getStatusLabel(status: TableOrder['status']) {
    switch (status) {
      case 'pending':
        return { text: t('cart_status_pending_label'), className: 'status-pending' }
      case 'acknowledged':
        return { text: t('cart_status_acknowledged_label'), className: 'status-acknowledged' }
      case 'preparing':
        return { text: t('cart_status_preparing_label'), className: 'status-preparing' }
      case 'delivered':
        return { text: t('cart_status_delivered_label'), className: 'status-delivered' }
      case 'cancelled':
        return { text: t('cart_status_cancelled_label'), className: 'status-cancelled' }
      default:
        return { text: status, className: 'status-pending' }
    }
  }

  const fetchOrdersForTable = useCallback(
    async (tableId: string, token: string) => {
      if (propTableOrders && onOrdersRefresh) {
        onOrdersRefresh()
        return
      }
      try {
        const { data, error } = await supabase.rpc('get_table_orders', {
          p_table_id: tableId,
          p_table_token: token,
        })
        if (!error && data) {
          setInternalOrders(data as TableOrder[])
        }
      } catch {}
    },
    [propTableOrders, onOrdersRefresh, supabase],
  )

  useEffect(() => {
    let active = true
    if (!table?.id || !mesaToken || propTableOrders) return
    const tableId = table.id

    void Promise.resolve().then(() => {
      if (active) {
        void fetchOrdersForTable(tableId, mesaToken)
      }
    })

    const channel = supabase
      .channel(`table-orders-${tableId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'order_requests',
          filter: `table_id=eq.${tableId}`,
        },
        () => {
          if (active) void fetchOrdersForTable(tableId, mesaToken)
        },
      )
      .subscribe()

    return () => {
      active = false
      void supabase.removeChannel(channel)
    }
  }, [table?.id, mesaToken, propTableOrders, fetchOrdersForTable, supabase])

  const accumulatedTotalCop = effectiveOrders
    .filter((o) => o.status !== 'cancelled')
    .reduce((acc, o) => {
      const orderSum = (o.items || []).reduce(
        (sum, it) => sum + (it.price_cop_snapshot || 0) * (it.quantity ?? 1),
        0,
      )
      return acc + orderSum
    }, 0)

  async function handleSendOrder() {
    if (!cart.length) {
      setErrorMessage(t('cart_err_empty'))
      return
    }

    setErrorMessage('')

    // FLUJO 1: SERVICIO EN MESA (Comanda a cocina por Supabase)
    if (isInsideTable) {
      if (!table || !mesaToken) {
        setErrorMessage(t('cart_err_scan_qr'))
        return
      }

      setSubmitting(true)

      const payloadItems = cart.map((ci) => ({
        menu_item_id: ci.item.id,
        quantity: Math.min(20, Math.max(1, ci.quantity)),
        item_notes: ci.notes.trim().slice(0, 150),
        option_choice_ids: ci.selectedChoiceIds || [],
      }))

      try {
        const { data, error } = await supabase.rpc('submit_order_request', {
          p_table_id: table.id,
          p_table_token: mesaToken,
          p_notes: orderNotes.trim().slice(0, 400),
          p_items: payloadItems,
        })

        if (error) {
          setErrorMessage(
            error.message.includes('No es posible crear el pedido')
              ? t('cart_err_wait_seconds')
              : error.message || t('cart_err_generic'),
          )
          return
        }

        const orderData = data as { success: boolean; order_id: string; created_at: string } | null
        const orderId = orderData?.order_id || 'ok'

        onClearCart()
        setOrderNotes('')
        setIsOpen(false)
        void fetchOrdersForTable(table.id, mesaToken)
        onOrderSuccess(orderId)
      } catch {
        setErrorMessage(t('cart_err_connection'))
      } finally {
        setSubmitting(false)
      }
      return
    }

    // FLUJO 2: PEDIDO A DOMICILIO (Envío estructurado a WhatsApp)
    if (!customerName.trim()) {
      setErrorMessage(t('cart_err_name_req'))
      return
    }

    if (!deliveryAddress.trim()) {
      setErrorMessage(t('cart_err_address_req'))
      return
    }

    if (!customerPhone.trim()) {
      setErrorMessage(t('cart_err_phone_req'))
      return
    }

    try {
      localStorage.setItem(
        'yarumo_delivery_customer',
        JSON.stringify({
          name: customerName.trim(),
          address: deliveryAddress.trim(),
          phone: customerPhone.trim(),
          paymentMethod,
        }),
      )
    } catch {}

    const lines = [
      `*¡Hola ${branding.siteName || 'Yarumo Coffee'}! Quiero hacer un pedido a domicilio:*`,
      '',
      `*Cliente:* ${customerName.trim()}`,
      `*Dirección:* ${deliveryAddress.trim()}`,
      `*Teléfono:* ${customerPhone.trim()}`,
      `*Forma de pago:* ${paymentMethod}`,
      '',
      '*PRODUCTOS:*',
    ]

    cart.forEach((ci) => {
      const unitPrice = ci.effectivePrice ?? ci.item.price_cop
      const itemTotal = unitPrice * ci.quantity
      const choicesText = (ci.selectedChoices || []).map((c) => c.label).join(', ')
      const combinedDetail = [choicesText, ci.notes.trim()].filter(Boolean).join(' | ')
      const notePart = combinedDetail ? ` _(${combinedDetail})_` : ''
      lines.push(`- ${ci.quantity}x ${ci.item.name}${notePart} — ${formatCop(itemTotal)}`)
    })

    if (orderNotes.trim()) {
      lines.push('')
      lines.push(`*Notas / Instrucciones:* ${orderNotes.trim()}`)
    }

    lines.push('')
    lines.push(`*TOTAL PRODUCTOS:* ${formatCop(totalPrice)}`)
    lines.push(
      '_(Nota: El costo de domicilio aún no está incluido. Quedo atento a que me confirmen el valor de la entrega y el total final)_',
    )
    lines.push('')
    const siteDomain = SITE_URL.replace(/^https?:\/\//, '')
    lines.push(`_Pedido generado desde ${siteDomain}_`)

    const cleanNumber = (whatsappNumber || SITE_CONFIG.phone.whatsapp).replace(/\D/g, '')
    const message = lines.join('\n')
    const whatsappUrl = `https://wa.me/${cleanNumber}?text=${encodeURIComponent(message)}`

    const opened = window.open(whatsappUrl, '_blank', 'noopener,noreferrer')
    if (!opened) {
      // Fallback cuando el navegador bloquea popups en móvil: navegar en la misma pestaña sin perder el pedido
      window.location.assign(whatsappUrl)
    }

    onClearCart()
    setIsOpen(false)
    onOrderSuccess('whatsapp')
  }

  function openCartDrawer() {
    try {
      const saved = typeof window !== 'undefined' ? localStorage.getItem('yarumo_delivery_customer') : null
      if (saved) {
        const parsed = JSON.parse(saved)
        if (typeof parsed.name === 'string') setCustomerName(parsed.name)
        if (typeof parsed.address === 'string') setDeliveryAddress(parsed.address)
        if (typeof parsed.phone === 'string') setCustomerPhone(parsed.phone)
        if (parsed.paymentMethod === 'Efectivo' || parsed.paymentMethod === 'Llave (Transferencia)') {
          setPaymentMethod(parsed.paymentMethod)
        }
      }
    } catch {}
    setIsOpen(true)
  }

  async function handleClearCartClick() {
    const ok = await confirm({
      title: t('cart_clear_confirm_title'),
      message: t('cart_clear_confirm_msg'),
      confirmText: t('cart_clear'),
      cancelText: t('btn_cancel') || 'Cancelar',
      danger: true,
    })
    if (ok) {
      onClearCart()
    }
  }

  if (!hasContent) {
    return null
  }

  const timeLocale = language === 'en' ? 'en-US' : 'es-CO'

  return (
    <>
      <button
        type="button"
        className="floating-cart-btn"
        onClick={openCartDrawer}
        aria-label={`${t('cart_floating_aria_prefix')} (${totalItems} ${t('cart_floating_products_suffix')})`}
      >
        <div className="cart-badge-icon">
          <span>{isInsideTable ? <CartIcon size={20} /> : <DeliveryScooterIcon size={20} />}</span>
          {totalItems > 0 && <span className="cart-count-badge">{totalItems}</span>}
        </div>
        <div className="cart-btn-info">
          <span className="cart-btn-label">
            {isInsideTable ? `${t('cart_floating_table_prefix')} ${table?.label}` : t('cart_floating_delivery')}
          </span>
          <strong className="cart-btn-price">
            {totalItems > 0 ? formatCop(totalPrice) : `${effectiveOrders.length} ${t('cart_floating_orders_suffix')}`}
          </strong>
        </div>
        <span className="cart-btn-arrow" aria-hidden="true">→</span>
      </button>

      {drawerOpen && (
        <div
          ref={overlayRef}
          className="cart-modal-overlay"
          role="dialog"
          aria-modal="true"
          aria-label={isInsideTable ? t('cart_dialog_table_aria') : t('cart_dialog_delivery_aria')}
          onClick={() => setIsOpen(false)}
        >
          <div
            ref={dialogRef}
            className="cart-modal-dialog"
            onClick={(e) => e.stopPropagation()}
            onPointerDown={handleDrawerPointerDown}
            onPointerMove={handleDrawerPointerMove}
            onPointerUp={handleDrawerPointerEnd}
            onPointerCancel={handleDrawerPointerEnd}
          >
            <div className="cart-modal-header">
              <div>
                <span className="eyebrow">
                  {isInsideTable ? `${t('cart_floating_table_prefix')} ${table?.label}` : t('cart_eyebrow_delivery')}
                </span>
                <h2>{isInsideTable ? t('cart_title_table') : t('cart_title')}</h2>
              </div>
              <div className="cart-header-actions">
                {cart.length > 0 && (
                  <button
                    type="button"
                    className="cart-clear-btn"
                    onClick={handleClearCartClick}
                    id="btn-clear-cart"
                  >
                    <span aria-hidden="true">🗑️</span>
                    <span>{t('cart_clear')}</span>
                  </button>
                )}
                <button
                  ref={closeBtnRef}
                  type="button"
                  className="cart-modal-close"
                  onClick={() => setIsOpen(false)}
                  aria-label={t('cart_close_aria')}
                >
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <line x1="18" y1="6" x2="6" y2="18" />
                    <line x1="6" y1="6" x2="18" y2="18" />
                  </svg>
                </button>
              </div>
            </div>

            {errorMessage && (
              <div className="admin-error" style={{ margin: '12px 16px' }} role="alert">
                {errorMessage}
              </div>
            )}

            <div className="cart-modal-body">
              {estimatedWaitTime && (
                <div
                  className="cart-wait-time-banner"
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                    padding: '8px 12px',
                    margin: '0 0 12px',
                    background: 'var(--surface)',
                    border: '1px solid var(--border)',
                    borderRadius: 10,
                    fontSize: '0.82rem',
                    color: 'var(--text-muted)',
                  }}
                >
                  <span aria-hidden="true">⏱️</span>
                  <span>
                    {t('service_estimated_wait')}: <strong>{estimatedWaitTime}</strong>
                  </span>
                </div>
              )}

              {cart.length === 0 ? (
                <div className="cart-empty-message">
                  <span className="cart-empty-icon">
                    <HotCoffeeIcon size={44} />
                  </span>
                  <p>{t('cart_empty_msg')}</p>
                </div>
              ) : (
                <div className="cart-items-list">
                  {cart.map((cartEntry, index) => {
                    const lineId = cartEntry.id || index
                    const { item, quantity, notes, selectedChoices } = cartEntry
                    const displayName = language === 'en' && item.name_en ? item.name_en : item.name
                    const hasSelectedChoices = Array.isArray(selectedChoices) && selectedChoices.length > 0

                    return (
                      <div className="cart-item-row" key={cartEntry.id || `${item.id}-${index}`}>
                        <div className="cart-item-main">
                          <div>
                            <strong className="cart-item-name">{displayName}</strong>
                            <span className="cart-item-unit-price">
                              {formatCop(cartEntry.effectivePrice ?? item.price_cop)} {t('cart_each_suffix')}
                            </span>
                            {hasSelectedChoices && (
                              <div className="cart-item-notes-wrap">
                                {selectedChoices.map((ch) => (
                                  <span key={ch.id} className="cart-item-notes-badge">
                                    {ch.label}
                                    {ch.price_delta_cop > 0 ? ` (+${formatCop(ch.price_delta_cop)})` : ''}
                                  </span>
                                ))}
                              </div>
                            )}
                            {notes && (
                              <div className="cart-item-notes-wrap">
                                <span className="cart-item-notes-badge">
                                  <HotCoffeeIcon size={13} /> {notes}
                                </span>
                              </div>
                            )}
                          </div>
                          <strong className="cart-item-total-price">
                            {formatCop((cartEntry.effectivePrice ?? item.price_cop) * quantity)}
                          </strong>
                        </div>

                        <div className="cart-item-controls">
                          <div className="cart-qty-picker">
                            <button
                              type="button"
                              onClick={() => onUpdateQuantity(lineId, -1)}
                              aria-label={`${t('cart_qty_minus_prefix')} ${displayName}`}
                            >
                              −
                            </button>
                            <span>{quantity}</span>
                            <button
                              type="button"
                              onClick={() => onUpdateQuantity(lineId, 1)}
                              disabled={quantity >= 20}
                              aria-label={`${t('cart_qty_plus_prefix')} ${displayName}`}
                            >
                              +
                            </button>
                          </div>
                          <button
                            type="button"
                            className="cart-remove-btn"
                            onClick={() => onRemoveItem(lineId)}
                            aria-label={`${t('cart_remove_aria_prefix')} ${displayName}`}
                          >
                            {t('cart_remove_btn')}
                          </button>
                        </div>

                        <div className="cart-item-note-input-wrap">
                          <input
                            type="text"
                            placeholder={t('cart_item_note_ph')}
                            value={notes}
                            onChange={(e) => onUpdateItemNotes(lineId, e.target.value)}
                            maxLength={150}
                            aria-label={`${t('cart_item_note_aria_prefix')} ${displayName}`}
                          />
                        </div>
                      </div>
                    )
                  })}

                  {!isInsideTable && (
                    <div className="delivery-form-section">
                      <div className="delivery-form-title">
                        <span>{t('cart_delivery_section_title')}</span>
                      </div>

                      <div className="delivery-field-group">
                        <label htmlFor="delivery-name">{t('cart_delivery_name_label')}</label>
                        <input
                          id="delivery-name"
                          type="text"
                          autoComplete="name"
                          enterKeyHint="next"
                          placeholder={t('cart_delivery_name_ph')}
                          value={customerName}
                          onChange={(e) => setCustomerName(e.target.value)}
                          maxLength={80}
                          required
                          className="delivery-input"
                        />
                      </div>

                      <div className="delivery-field-group">
                        <label htmlFor="delivery-address">{t('cart_delivery_address_label')}</label>
                        <input
                          id="delivery-address"
                          type="text"
                          autoComplete="street-address"
                          enterKeyHint="next"
                          placeholder={t('cart_delivery_address_ph')}
                          value={deliveryAddress}
                          onChange={(e) => setDeliveryAddress(e.target.value)}
                          maxLength={180}
                          required
                          className="delivery-input"
                        />
                      </div>

                      <div className="delivery-field-group">
                        <label htmlFor="delivery-phone">{t('cart_delivery_phone_label')}</label>
                        <input
                          id="delivery-phone"
                          type="tel"
                          inputMode="tel"
                          autoComplete="tel"
                          enterKeyHint="done"
                          placeholder={t('cart_delivery_phone_ph')}
                          value={customerPhone}
                          onChange={(e) => setCustomerPhone(e.target.value)}
                          maxLength={20}
                          required
                          className="delivery-input"
                        />
                      </div>

                      <div className="delivery-field-group">
                        <label>{t('cart_delivery_payment_label')}</label>
                        <div className="delivery-payment-options">
                          <button
                            type="button"
                            className={`delivery-payment-btn ${paymentMethod === 'Efectivo' ? 'active' : ''}`}
                            onClick={() => setPaymentMethod('Efectivo')}
                          >
                            <span aria-hidden="true">💵</span>
                            <span>{t('cart_payment_cash')}</span>
                          </button>
                          <button
                            type="button"
                            className={`delivery-payment-btn ${paymentMethod === 'Llave (Transferencia)' ? 'active' : ''}`}
                            onClick={() => setPaymentMethod('Llave (Transferencia)')}
                          >
                            <span aria-hidden="true">🔑</span>
                            <span>{t('cart_payment_transfer')}</span>
                          </button>
                        </div>
                      </div>

                      <div
                        style={{
                          fontSize: '11px',
                          color: 'var(--text-muted)',
                          background: 'color-mix(in srgb, var(--orange) 10%, var(--surface))',
                          border: '1px dashed color-mix(in srgb, var(--orange) 40%, transparent)',
                          borderRadius: '8px',
                          padding: '8px 10px',
                          lineHeight: '1.4',
                        }}
                      >
                        {t('cart_delivery_disclaimer')}
                      </div>
                    </div>
                  )}

                  <div className="cart-general-notes">
                    <label htmlFor="order-general-notes">
                      {isInsideTable ? t('cart_notes_table_label') : t('cart_notes_delivery_label')}
                    </label>
                    <textarea
                      id="order-general-notes"
                      rows={2}
                      placeholder={isInsideTable ? t('cart_notes_table_ph') : t('cart_notes_delivery_ph')}
                      value={orderNotes}
                      onChange={(e) => setOrderNotes(e.target.value)}
                      maxLength={400}
                    />
                  </div>
                </div>
              )}

              {isInsideTable && effectiveOrders.length > 0 && (
                <div className="cart-session-history">
                  <div className="cart-history-header-row">
                    <h3>{t('cart_history_title')}</h3>
                    <small className="cart-history-total-tag">
                      {t('cart_history_consumption_prefix')} {formatCop(accumulatedTotalCop)}
                    </small>
                  </div>
                  <div className="session-orders-list">
                    {effectiveOrders.map((ord, idx) => {
                      const statusInfo = getStatusLabel(ord.status)
                      const orderSum = (ord.items || []).reduce(
                        (sum, it) => sum + (it.price_cop_snapshot || 0) * (it.quantity ?? 1),
                        0,
                      )
                      return (
                        <div className="session-order-badge" key={ord.id || idx}>
                          <div className="session-order-header">
                            <span>
                              {t('cart_order_order_prefix')}
                              {effectiveOrders.length - idx}{' '}
                              {ord.source === 'staff' && (
                                <small style={{ color: 'var(--text-muted)' }}>{t('cart_order_waiter_tag')}</small>
                              )}
                            </span>
                            <span className={`order-status-pill ${statusInfo.className}`}>
                              {statusInfo.text}
                            </span>
                          </div>
                          <div style={{ fontSize: '12px', margin: '4px 0', color: 'var(--text)' }}>
                            {(ord.items || []).map((it) => (
                              <div key={it.id} style={{ display: 'flex', justifyContent: 'space-between' }}>
                                <span>
                                  {it.quantity}x {it.name_snapshot}
                                </span>
                                <span style={{ color: 'var(--text-muted)' }}>
                                  {formatCop((it.price_cop_snapshot || 0) * (it.quantity ?? 1))}
                                </span>
                              </div>
                            ))}
                          </div>
                          <small style={{ color: 'var(--text-muted)' }}>
                            {new Date(ord.created_at).toLocaleTimeString(timeLocale, {
                              hour: '2-digit',
                              minute: '2-digit',
                            })}{' '}
                            · {t('cart_order_subtotal_prefix')} {formatCop(orderSum)}
                          </small>
                        </div>
                      )
                    })}
                  </div>
                </div>
              )}
            </div>

            {cart.length > 0 && (
              <div className="cart-modal-footer">
                <div className="cart-footer-summary">
                  <div>
                    <span>{isInsideTable ? t('cart_total_to_send') : t('cart_total_products')}</span>
                    {!isInsideTable && (
                      <small style={{ display: 'block', fontSize: '11px', color: 'var(--text-muted)', fontWeight: 500 }}>
                        {t('cart_delivery_not_included')}
                      </small>
                    )}
                  </div>
                  <strong>{formatCop(totalPrice)}</strong>
                </div>
                <button
                  type="button"
                  className={`cart-submit-order-btn ${!isInsideTable ? 'btn-whatsapp-submit' : ''}`}
                  onClick={handleSendOrder}
                  disabled={submitting}
                >
                  {isInsideTable
                    ? submitting
                      ? t('cart_btn_sending_kitchen')
                      : `${t('cart_btn_send_table_prefix')} ${table?.label}`
                    : t('cart_btn_send_whatsapp_cta')}
                </button>
                <p
                  style={{
                    margin: '8px 0 0',
                    fontSize: '11px',
                    color: 'var(--text-muted)',
                    textAlign: 'center',
                    lineHeight: 1.35,
                  }}
                >
                  {t('cart_legal_notice_prefix')}{' '}
                  <Link href="/terminos" style={{ textDecoration: 'underline' }}>
                    {t('cart_legal_terms')}
                  </Link>{' '}
                  {t('cart_legal_and')}{' '}
                  <Link href="/privacidad" style={{ textDecoration: 'underline' }}>
                    {t('cart_legal_privacy')}
                  </Link>
                  .
                </p>
              </div>
            )}
          </div>
        </div>
      )}
      <ConfirmDialog />
    </>
  )
}
