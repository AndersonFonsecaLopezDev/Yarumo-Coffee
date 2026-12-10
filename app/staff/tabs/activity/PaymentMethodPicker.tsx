'use client'

import { useEffect } from 'react'
import type { PaymentMethod } from '../../types'

export const PAYMENT_METHOD_OPTIONS: Array<{
  value: PaymentMethod
  label: string
  icon: string
}> = [
  { value: 'cash', label: 'Efectivo', icon: '💵' },
  { value: 'transfer', label: 'Transferencia', icon: '📲' },
  { value: 'card', label: 'Tarjeta', icon: '💳' },
]

export function getPaymentMethodLabel(method?: PaymentMethod | null): string {
  switch (method) {
    case 'cash':
      return 'Efectivo'
    case 'transfer':
      return 'Transferencia'
    case 'card':
      return 'Tarjeta'
    default:
      return 'Sin definir'
  }
}

type PaymentMethodPickerProps = {
  value: PaymentMethod | null | undefined
  disabled?: boolean
  onChange: (next: PaymentMethod | null) => void
  compact?: boolean
  orderCode?: string
}

export function PaymentMethodPicker({
  value,
  disabled = false,
  onChange,
  compact = true,
  orderCode,
}: PaymentMethodPickerProps) {
  return (
    <div
      className={`payment-method-picker ${compact ? 'is-compact' : ''}`}
      role="group"
      aria-label={`Método de pago${orderCode ? ` comanda ${orderCode}` : ''}`}
    >
      <span
        className={`payment-method-badge payment-badge-${value || 'unset'}`}
        data-testid="payment-method-badge"
      >
        {getPaymentMethodLabel(value)}
      </span>

      <div className="payment-pills-row">
        {PAYMENT_METHOD_OPTIONS.map((opt) => {
          const active = value === opt.value
          return (
            <button
              key={opt.value}
              type="button"
              disabled={disabled}
              aria-pressed={active}
              className={`payment-pill-btn ${active ? 'active' : ''}`}
              onClick={() => onChange(active ? null : opt.value)}
              title={active ? `Quitar ${opt.label}` : `Marcar como ${opt.label}`}
            >
              <span aria-hidden="true">{opt.icon}</span>
              <span>{opt.label}</span>
            </button>
          )
        })}
      </div>
    </div>
  )
}

type DeliveryPaymentModalProps = {
  orderCode: string
  tableLabel: string
  totalLabel: string
  submitting?: boolean
  onConfirm: (method: PaymentMethod | null) => void
  onClose: () => void
}

export function DeliveryPaymentModal({
  orderCode,
  tableLabel,
  totalLabel,
  submitting = false,
  onConfirm,
  onClose,
}: DeliveryPaymentModalProps) {
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape' && !submitting) {
        onClose()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onClose, submitting])

  return (
    <div
      className="confirm-modal-overlay"
      role="dialog"
      aria-modal="true"
      aria-labelledby="delivery-payment-title"
      onClick={() => {
        if (!submitting) onClose()
      }}
    >
      <div
        className="confirm-modal-card payment-delivery-modal"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="payment-delivery-header">
          <div>
            <span className="eyebrow">Confirmar entrega y cobro</span>
            <h3 id="delivery-payment-title">
              Comanda #{orderCode} · Mesa {tableLabel}
            </h3>
            <p className="payment-delivery-subtitle">
              Total a registrar: <strong>{totalLabel}</strong>. Selecciona el método de pago:
            </p>
          </div>
          <button
            type="button"
            className="cart-modal-close"
            onClick={onClose}
            disabled={submitting}
            aria-label="Cerrar selector de pago"
          >
            ×
          </button>
        </div>

        <div className="payment-delivery-grid">
          {PAYMENT_METHOD_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              className="btn btn-outline payment-delivery-choice"
              disabled={submitting}
              onClick={() => onConfirm(opt.value)}
            >
              <span className="payment-choice-icon" aria-hidden="true">
                {opt.icon}
              </span>
              <span>{opt.label}</span>
            </button>
          ))}
        </div>

        <div className="payment-delivery-footer">
          <button
            type="button"
            className="btn btn-outline btn-sm"
            disabled={submitting}
            onClick={() => onConfirm(null)}
          >
            Entregar sin definir pago
          </button>
          <button
            type="button"
            className="btn btn-sm"
            disabled={submitting}
            onClick={onClose}
          >
            Cancelar
          </button>
        </div>
      </div>
    </div>
  )
}
