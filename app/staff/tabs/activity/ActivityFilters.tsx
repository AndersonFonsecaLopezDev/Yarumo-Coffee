'use client'

import { SearchIcon } from '@/components/icons/CategoryIcons'
import type { CafeTable } from '../../types'

export type ActivityFilterState = {
  q: string
  type: string
  status: string
  table: string
  payment: string
}

const STATUS_LABELS: Record<string, string> = {
  active: 'Activos en cocina',
  pending: 'Solo pendientes',
  acknowledged: 'Recibidos',
  preparing: 'En preparación',
  delivered: 'Entregados',
  cancelled: 'Cancelados',
  all: 'Todos los estados',
}

const PAYMENT_LABELS: Record<string, string> = {
  all: 'Todos los pagos',
  cash: 'Efectivo',
  transfer: 'Transferencia',
  card: 'Tarjeta',
  unset: 'Sin definir',
}

type ActivityFiltersProps = {
  filters: ActivityFilterState
  setFilter: <K extends keyof ActivityFilterState>(key: K, value: ActivityFilterState[K]) => void
  resetFilters: () => void
  hasActiveFilters: boolean
  tables: CafeTable[]
  pendingRequestsCount: number
  activeOrdersCount: number
  visibleTotalCount: number
}

export default function ActivityFilters({
  filters,
  setFilter,
  resetFilters,
  hasActiveFilters,
  tables,
  pendingRequestsCount,
  activeOrdersCount,
  visibleTotalCount,
}: ActivityFiltersProps) {
  return (
    <div className="staff-filter-card" style={{ marginTop: 18 }}>
      <div className="filter-main-row">
        <div className="filter-input-wrap">
          <span className="filter-search-icon" aria-hidden="true">
            <SearchIcon size={16} />
          </span>
          <input
            type="search"
            id="activity-search-input"
            placeholder="Buscar por mesa, producto o nota..."
            value={filters.q}
            onChange={(e) => setFilter('q', e.target.value)}
            className="filter-control-input"
          />
        </div>

        {/* Selector de Tipo */}
        <div className="segmented-type-control" role="group" aria-label="Filtrar por tipo de actividad">
          <button
            type="button"
            className={`segmented-btn ${filters.type === 'all' ? 'active' : ''}`}
            onClick={() => setFilter('type', 'all')}
          >
            Todo ({pendingRequestsCount + activeOrdersCount})
          </button>
          <button
            type="button"
            className={`segmented-btn ${filters.type === 'orders' ? 'active' : ''}`}
            onClick={() => setFilter('type', 'orders')}
          >
            <span className="seg-emoji">☕ </span>
            <span>Comandas ({activeOrdersCount})</span>
          </button>
          <button
            type="button"
            className={`segmented-btn ${filters.type === 'requests' ? 'active' : ''}`}
            onClick={() => setFilter('type', 'requests')}
          >
            <span className="seg-emoji">🛎️ </span>
            <span>Solicitudes ({pendingRequestsCount})</span>
          </button>
        </div>

        {/* Selectores de Estado, Mesa y Método de Pago */}
        <div className="filter-selects-grid">
          <select
            id="activity-status-select"
            value={filters.status}
            onChange={(e) => setFilter('status', e.target.value)}
            className="filter-control-select"
            aria-label="Filtrar por estado"
          >
            <option value="active">Activos en cocina</option>
            <option value="pending">Solo pendientes</option>
            <option value="acknowledged">Recibidos</option>
            <option value="preparing">En preparación</option>
            <option value="delivered">Entregados (Historial)</option>
            <option value="cancelled">Cancelados (Historial)</option>
            <option value="all">Todos los estados</option>
          </select>

          <select
            id="activity-table-select"
            value={filters.table}
            onChange={(e) => setFilter('table', e.target.value)}
            className="filter-control-select"
            aria-label="Filtrar por mesa"
          >
            <option value="all">Todas las mesas</option>
            {tables.map((t) => (
              <option key={t.id} value={t.id}>
                Mesa {t.label || t.id}
              </option>
            ))}
          </select>

          <select
            id="activity-payment-select"
            value={filters.payment}
            onChange={(e) => setFilter('payment', e.target.value)}
            className="filter-control-select"
            aria-label="Filtrar por método de pago"
          >
            <option value="all">Todos los pagos</option>
            <option value="cash">Efectivo</option>
            <option value="transfer">Transferencia</option>
            <option value="card">Tarjeta</option>
            <option value="unset">Sin definir</option>
          </select>
        </div>
      </div>

      {/* Fila de Chips y Contador */}
      <div className="filter-chips-container">
        <span className="filter-count-badge" id="activity-counter">
          {visibleTotalCount} {visibleTotalCount === 1 ? 'registro' : 'registros'}
        </span>

        {filters.q && (
          <span className="filter-chip">
            <span>Búsqueda: «{filters.q}»</span>
            <button
              type="button"
              className="filter-chip-remove"
              onClick={() => setFilter('q', '')}
              aria-label="Quitar filtro de texto"
            >
              ✕
            </button>
          </span>
        )}

        {filters.type !== 'all' && (
          <span className="filter-chip">
            <span>{filters.type === 'orders' ? 'Solo Comandas' : 'Solo Solicitudes'}</span>
            <button
              type="button"
              className="filter-chip-remove"
              onClick={() => setFilter('type', 'all')}
              aria-label="Quitar filtro de tipo"
            >
              ✕
            </button>
          </span>
        )}

        {filters.status !== 'active' && (
          <span className="filter-chip">
            <span>Estado: {STATUS_LABELS[filters.status] || filters.status}</span>
            <button
              type="button"
              className="filter-chip-remove"
              onClick={() => setFilter('status', 'active')}
              aria-label="Restablecer filtro de estado"
            >
              ✕
            </button>
          </span>
        )}

        {filters.table !== 'all' && (
          <span className="filter-chip">
            <span>Mesa: {tables.find((t) => t.id === filters.table)?.label || filters.table}</span>
            <button
              type="button"
              className="filter-chip-remove"
              onClick={() => setFilter('table', 'all')}
              aria-label="Quitar filtro de mesa"
            >
              ✕
            </button>
          </span>
        )}

        {filters.payment !== 'all' && (
          <span className="filter-chip">
            <span>Pago: {PAYMENT_LABELS[filters.payment] || filters.payment}</span>
            <button
              type="button"
              className="filter-chip-remove"
              onClick={() => setFilter('payment', 'all')}
              aria-label="Quitar filtro de método de pago"
            >
              ✕
            </button>
          </span>
        )}

        {hasActiveFilters && (
          <button
            type="button"
            className="btn-clear-filters"
            onClick={resetFilters}
            id="btn-clear-activity-filters"
          >
            Limpiar filtros
          </button>
        )}
      </div>
    </div>
  )
}
