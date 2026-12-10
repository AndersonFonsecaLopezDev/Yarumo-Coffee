'use client'

import { useMemo, useState } from 'react'
import type { RecommendationItem } from '../types'
import { createClient } from '@/lib/supabase/client'
import { revalidatePublicContent } from '@/app/actions/revalidate'
import { normalizeText } from '@/lib/filters'
import { useConfirm } from '@/components/ConfirmModal'

type RecommendationsTabProps = {
  recommendations: RecommendationItem[]
  onRefresh: () => void
}

function getRecommendationStatusBadge(status: RecommendationItem['status']) {
  switch (status) {
    case 'published':
      return { label: 'Visible', className: 'status-delivered' }
    case 'pending':
      return { label: 'Pendiente', className: 'status-pending' }
    case 'hidden':
    default:
      return { label: 'Oculto', className: 'status-cancelled' }
  }
}

export default function RecommendationsTab({
  recommendations,
  onRefresh,
}: RecommendationsTabProps) {
  const [supabase] = useState(() => createClient())
  const [loadingId, setLoadingId] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [searchQuery, setSearchQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState<'all' | 'published' | 'pending' | 'hidden'>('all')
  const [ratingFilter, setRatingFilter] = useState<string>('all')
  const { confirm, ConfirmDialog } = useConfirm()

  const filteredRecommendations = useMemo(() => {
    const q = normalizeText(searchQuery)
    return recommendations.filter((r) => {
      if (statusFilter !== 'all' && r.status !== statusFilter) return false
      if (ratingFilter !== 'all' && String(r.rating) !== ratingFilter) return false
      if (q) {
        const nameNorm = normalizeText(r.name)
        const commentNorm = normalizeText(r.comment)
        const tableNorm = normalizeText(r.table_number ? `mesa ${r.table_number}` : '')
        if (!nameNorm.includes(q) && !commentNorm.includes(q) && !tableNorm.includes(q)) {
          return false
        }
      }
      return true
    })
  }, [recommendations, searchQuery, statusFilter, ratingFilter])

  async function updateStatus(id: string, status: 'published' | 'hidden') {
    setLoadingId(id)
    setError('')
    try {
      const { error: updErr } = await supabase
        .from('recommendations')
        .update({ status })
        .eq('id', id)

      if (updErr) {
        setError('No se pudo actualizar la opinión: ' + updErr.message)
        return
      }
      void revalidatePublicContent(['recommendations'])
      onRefresh()
    } catch {
      setError('Error de conexión al actualizar la opinión.')
    } finally {
      setLoadingId(null)
    }
  }

  async function removeRecommendation(id: string) {
    const ok = await confirm({
      title: '¿Eliminar opinión?',
      message: '¿Estás seguro de que deseas eliminar permanentemente esta opinión de cliente?',
      confirmText: 'Eliminar',
      danger: true,
    })
    if (!ok) return

    setLoadingId(id)
    setError('')
    try {
      const { error: delErr } = await supabase.from('recommendations').delete().eq('id', id)
      if (delErr) {
        setError('No se pudo eliminar la opinión: ' + delErr.message)
        return
      }
      void revalidatePublicContent(['recommendations'])
      onRefresh()
    } catch {
      setError('Error de conexión al eliminar la opinión.')
    } finally {
      setLoadingId(null)
    }
  }

  return (
    <div className="tab-pane">
      <div className="section-header">
        <div>
          <h2>Moderación de Opiniones</h2>
          <p>Gestiona las recomendaciones recibidas de los clientes.</p>
        </div>
      </div>

      {error && (
        <div className="alert alert-error" role="alert" style={{ marginTop: 12 }}>
          {error}
        </div>
      )}

      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center', marginTop: 18, marginBottom: 14 }}>
        <input
          type="search"
          placeholder="Buscar por cliente, comentario o mesa..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          className="input"
          style={{ flex: 1, minWidth: 220 }}
          aria-label="Buscar opiniones"
        />
        <select
          value={statusFilter}
          onChange={(e) =>
            setStatusFilter(e.target.value as 'all' | 'published' | 'pending' | 'hidden')
          }
          className="input"
          style={{ minWidth: 150 }}
          aria-label="Filtrar por estado de opinión"
        >
          <option value="all">Todos los estados</option>
          <option value="pending">Pendientes</option>
          <option value="published">Publicadas</option>
          <option value="hidden">Ocultas</option>
        </select>
        <select
          value={ratingFilter}
          onChange={(e) => setRatingFilter(e.target.value)}
          className="input"
          style={{ minWidth: 130 }}
          aria-label="Filtrar por calificación"
        >
          <option value="all">Todas las estrellas</option>
          <option value="5">⭐⭐⭐⭐⭐ (5)</option>
          <option value="4">⭐⭐⭐⭐ (4)</option>
          <option value="3">⭐⭐⭐ (3)</option>
          <option value="2">⭐⭐ (2)</option>
          <option value="1">⭐ (1)</option>
        </select>
        <span style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>
          Mostrando {filteredRecommendations.length} de {recommendations.length}
        </span>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        {filteredRecommendations.length === 0 ? (
          <p style={{ color: 'var(--text-muted)' }}>No se encontraron opiniones coincidentes.</p>
        ) : (
          filteredRecommendations.map((rec) => {
            const safeRating = Math.max(0, Math.min(5, Math.round(Number(rec.rating) || 0)))
            const badge = getRecommendationStatusBadge(rec.status)
            return (
              <div
                key={rec.id}
                className="card"
                style={{
                  padding: 18,
                  background: 'var(--surface-card)',
                  borderRadius: 14,
                  border: '1px solid var(--border)',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: 16,
                }}
              >
                <div style={{ flex: 1, minWidth: 240 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                    <strong>{rec.name}</strong>
                    {rec.table_number && <span className="badge">Mesa {rec.table_number}</span>}
                    <span style={{ color: 'var(--orange)' }} aria-label={`${safeRating} de 5 estrellas`}>
                      {'★'.repeat(safeRating)}
                    </span>
                    <span className={`status-pill ${badge.className}`}>{badge.label}</span>
                  </div>
                  <p style={{ margin: '8px 0 0', fontSize: '0.9rem', color: 'var(--text-muted)' }}>
                    {rec.comment}
                  </p>
                </div>

                <div style={{ display: 'flex', gap: 8 }}>
                  {rec.status === 'published' ? (
                    <button
                      type="button"
                      className="btn btn-sm btn-outline"
                      disabled={loadingId === rec.id}
                      onClick={() => void updateStatus(rec.id, 'hidden')}
                    >
                      Ocultar
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="btn btn-sm btn-primary"
                      disabled={loadingId === rec.id}
                      onClick={() => void updateStatus(rec.id, 'published')}
                    >
                      Publicar
                    </button>
                  )}
                  <button
                    type="button"
                    className="btn btn-sm btn-danger"
                    disabled={loadingId === rec.id}
                    onClick={() => void removeRecommendation(rec.id)}
                  >
                    Eliminar
                  </button>
                </div>
              </div>
            )
          })
        )}
      </div>
      <ConfirmDialog />
    </div>
  )
}
