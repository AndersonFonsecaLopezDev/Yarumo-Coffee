'use client'

import { useState } from 'react'
import type { MenuCategory } from '../../types'

type MenuBulkActionsProps = {
  selectedIds: string[]
  setSelectedIds: (ids: string[]) => void
  bulkActionLoading: boolean
  categories: MenuCategory[]
  onBulkAvailability: (avail: boolean) => Promise<void> | void
  onBulkCategoryChange: (categoryId: string) => Promise<void> | void
  onBulkPriceAdjust: (percent: number) => Promise<void> | void
}

export default function MenuBulkActions({
  selectedIds,
  setSelectedIds,
  bulkActionLoading,
  categories,
  onBulkAvailability,
  onBulkCategoryChange,
  onBulkPriceAdjust,
}: MenuBulkActionsProps) {
  const [showBulkPriceModal, setShowBulkPriceModal] = useState(false)
  const [showBulkCategoryModal, setShowBulkCategoryModal] = useState(false)
  const [bulkPercent, setBulkPercent] = useState('')
  const [percentError, setPercentError] = useState('')
  const [targetBulkCategory, setTargetBulkCategory] = useState(categories[0]?.id || '')

  if (selectedIds.length === 0) return null

  const effectiveCategoryId = targetBulkCategory || categories[0]?.id || ''

  return (
    <>
      <div className="bulk-actions-floating-bar" role="region" aria-label="Acciones masivas">
        <div className="bulk-actions-summary">
          ✓ {selectedIds.length} producto{selectedIds.length > 1 ? 's' : ''} seleccionado{selectedIds.length > 1 ? 's' : ''}
        </div>
        <div className="bulk-actions-buttons">
          <button
            type="button"
            className="btn btn-sm btn-outline"
            style={{ color: '#fff', borderColor: 'rgba(255,255,255,0.4)' }}
            disabled={bulkActionLoading}
            onClick={() => void onBulkAvailability(true)}
          >
            Marcar disponible
          </button>
          <button
            type="button"
            className="btn btn-sm btn-outline"
            style={{ color: '#fff', borderColor: 'rgba(255,255,255,0.4)' }}
            disabled={bulkActionLoading}
            onClick={() => void onBulkAvailability(false)}
          >
            Marcar agotado
          </button>
          <button
            type="button"
            className="btn btn-sm btn-outline"
            style={{ color: '#fff', borderColor: 'rgba(255,255,255,0.4)' }}
            disabled={bulkActionLoading}
            onClick={() => {
              if (!targetBulkCategory && categories[0]?.id) {
                setTargetBulkCategory(categories[0].id)
              }
              setShowBulkCategoryModal(true)
            }}
          >
            Cambiar categoría
          </button>
          <button
            type="button"
            className="btn btn-sm btn-outline"
            style={{ color: '#fff', borderColor: 'rgba(255,255,255,0.4)' }}
            disabled={bulkActionLoading}
            onClick={() => {
              setPercentError('')
              setShowBulkPriceModal(true)
            }}
          >
            Ajustar precios %
          </button>
          <button
            type="button"
            className="btn btn-sm"
            style={{ background: 'rgba(255,255,255,0.15)', color: '#fff' }}
            onClick={() => setSelectedIds([])}
          >
            Deseleccionar
          </button>
        </div>
      </div>

      {/* Modal Ajustar Precios en % */}
      {showBulkPriceModal && (
        <div
          className="bottom-sheet-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Ajustar Precios en Lote"
          onClick={() => {
            if (!bulkActionLoading) setShowBulkPriceModal(false)
          }}
        >
          <div
            className="card"
            style={{ maxWidth: 440, width: '90%', padding: 24, background: 'var(--surface-card)', borderRadius: 16 }}
            onClick={(e) => e.stopPropagation()}
          >
            <h3 style={{ margin: '0 0 8px' }}>Ajustar Precios en Lote</h3>
            <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)', margin: '0 0 16px' }}>
              Se recalculará el precio de {selectedIds.length} productos seleccionados, redondeando a centenas (COP).
            </p>
            {percentError && (
              <div className="alert alert-error" role="alert" style={{ marginBottom: 12 }}>
                {percentError}
              </div>
            )}
            <label htmlFor="bulk-percent-input" style={{ display: 'block', fontSize: '0.85rem', marginBottom: 6 }}>
              Porcentaje de ajuste (+10 para subir 10%, -5 para bajar 5%; rango -90 a 300):
            </label>
            <input
              id="bulk-percent-input"
              type="number"
              min={-90}
              max={300}
              step="0.5"
              placeholder="Ej: 10"
              value={bulkPercent}
              onChange={(e) => {
                setBulkPercent(e.target.value)
                setPercentError('')
              }}
              className="input"
              style={{ width: '100%', marginBottom: 16 }}
            />
            <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
              <button
                type="button"
                className="btn btn-outline"
                disabled={bulkActionLoading}
                onClick={() => setShowBulkPriceModal(false)}
              >
                Cancelar
              </button>
              <button
                type="button"
                className="btn btn-primary"
                disabled={!bulkPercent || bulkActionLoading}
                onClick={async () => {
                  const pct = Number(bulkPercent)
                  if (!Number.isFinite(pct) || pct === 0 || pct < -90 || pct > 300) {
                    setPercentError('Ingresa un porcentaje válido entre -90% y 300% (distinto de 0).')
                    return
                  }
                  await onBulkPriceAdjust(pct)
                  setBulkPercent('')
                  setShowBulkPriceModal(false)
                }}
              >
                {bulkActionLoading ? 'Aplicando...' : 'Aplicar Ajuste'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Cambiar Categoría en Lote */}
      {showBulkCategoryModal && (
        <div
          className="bottom-sheet-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Cambiar Categoría en Lote"
          onClick={() => {
            if (!bulkActionLoading) setShowBulkCategoryModal(false)
          }}
        >
          <div
            className="card"
            style={{ maxWidth: 440, width: '90%', padding: 24, background: 'var(--surface-card)', borderRadius: 16 }}
            onClick={(e) => e.stopPropagation()}
          >
            <h3 style={{ margin: '0 0 8px' }}>Cambiar Categoría en Lote</h3>
            <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)', margin: '0 0 16px' }}>
              Mover los {selectedIds.length} productos seleccionados a la categoría indicada:
            </p>
            <select
              value={effectiveCategoryId}
              onChange={(e) => setTargetBulkCategory(e.target.value)}
              className="input"
              style={{ width: '100%', marginBottom: 16 }}
              aria-label="Categoría destino"
            >
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
              <button
                type="button"
                className="btn btn-outline"
                disabled={bulkActionLoading}
                onClick={() => setShowBulkCategoryModal(false)}
              >
                Cancelar
              </button>
              <button
                type="button"
                className="btn btn-primary"
                disabled={bulkActionLoading || !effectiveCategoryId}
                onClick={async () => {
                  await onBulkCategoryChange(effectiveCategoryId)
                  setShowBulkCategoryModal(false)
                }}
              >
                {bulkActionLoading ? 'Moviendo...' : 'Cambiar'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
