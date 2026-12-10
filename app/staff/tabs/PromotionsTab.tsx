'use client'

import { useMemo, useState } from 'react'
import Image from 'next/image'
import type { Promotion, MenuItem, PromotionForm } from '../types'
import { createClient } from '@/lib/supabase/client'
import { revalidatePublicContent } from '@/app/actions/revalidate'
import { normalizeText } from '@/lib/filters'
import { formatCop } from '@/lib/format'
import { isSafeNextImageUrl, validateImageUploadFile } from '@/lib/validation'
import { useConfirm } from '@/components/ConfirmModal'

type PromotionsTabProps = {
  promotions: Promotion[]
  items: MenuItem[]
  onRefresh: () => void
}

function toLocalDatetimeInput(isoString?: string | null) {
  if (!isoString) return ''
  const date = new Date(isoString)
  if (Number.isNaN(date.getTime())) return ''
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

const blankPromotionForm: PromotionForm = {
  title: '',
  title_en: '',
  description: '',
  description_en: '',
  badge_text: '',
  image_url: '',
  linked_menu_item_id: '',
  starts_at: '',
  ends_at: '',
  active: true,
  sort_order: 0,
}

export default function PromotionsTab({
  promotions,
  items,
  onRefresh,
}: PromotionsTabProps) {
  const [supabase] = useState(() => createClient())
  const { confirm, ConfirmDialog } = useConfirm()
  const [editingPromotion, setEditingPromotion] = useState<Promotion | null>(null)
  const [form, setForm] = useState<PromotionForm>(() => ({
    ...blankPromotionForm,
    starts_at: toLocalDatetimeInput(new Date().toISOString()),
  }))
  const [imageFile, setImageFile] = useState<File | null>(null)
  const [fileInputKey, setFileInputKey] = useState(0)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [searchQuery, setSearchQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all')

  const filteredPromotions = useMemo(() => {
    const q = normalizeText(searchQuery)
    return promotions.filter((p) => {
      if (statusFilter === 'active' && !p.active) return false
      if (statusFilter === 'inactive' && p.active) return false
      if (q) {
        const titleNorm = normalizeText(p.title)
        const descNorm = normalizeText(p.description)
        const badgeNorm = normalizeText(p.badge_text)
        if (!titleNorm.includes(q) && !descNorm.includes(q) && !badgeNorm.includes(q)) {
          return false
        }
      }
      return true
    })
  }, [promotions, searchQuery, statusFilter])

  function editPromo(promo: Promotion) {
    setEditingPromotion(promo)
    setImageFile(null)
    setFileInputKey((k) => k + 1)
    setForm({
      title: promo.title,
      title_en: promo.title_en || '',
      description: promo.description || '',
      description_en: promo.description_en || '',
      badge_text: promo.badge_text || '',
      image_url: promo.image_url || '',
      linked_menu_item_id: promo.linked_menu_item_id || '',
      starts_at: toLocalDatetimeInput(promo.starts_at),
      ends_at: toLocalDatetimeInput(promo.ends_at),
      active: promo.active,
      sort_order: promo.sort_order,
    })
  }

  function newPromo() {
    setEditingPromotion(null)
    setImageFile(null)
    setFileInputKey((k) => k + 1)
    setForm({
      ...blankPromotionForm,
      starts_at: toLocalDatetimeInput(new Date().toISOString()),
    })
  }

  async function savePromotion(e: React.FormEvent) {
    e.preventDefault()
    if (!form.title.trim()) {
      setError('El título de la promoción es obligatorio.')
      return
    }

    const startDate = form.starts_at ? new Date(form.starts_at) : new Date()
    if (Number.isNaN(startDate.getTime())) {
      setError('La fecha de inicio no es válida.')
      return
    }
    const endDate = form.ends_at ? new Date(form.ends_at) : null
    if (endDate && Number.isNaN(endDate.getTime())) {
      setError('La fecha de fin no es válida.')
      return
    }
    if (endDate && endDate.getTime() <= startDate.getTime()) {
      setError('La fecha de fin debe ser posterior a la fecha de inicio.')
      return
    }

    const rawImageUrl = form.image_url.trim()
    if (!imageFile && rawImageUrl && !isSafeNextImageUrl(rawImageUrl)) {
      setError('La URL de la imagen debe ser una ruta local (/) o una URL HTTPS/HTTP válida.')
      return
    }

    setError('')
    setSaving(true)

    try {
      let imageUrl = rawImageUrl || null

      if (imageFile) {
        const validation = validateImageUploadFile(imageFile)
        if (!validation.ok) {
          setError(validation.error)
          return
        }
        const path = `promo-${crypto.randomUUID()}.${validation.ext}`
        const upload = await supabase.storage
          .from('menu-images')
          .upload(path, imageFile, { cacheControl: '31536000', contentType: imageFile.type, upsert: false })
        if (upload.error) {
          setError('No se pudo cargar la imagen de la promoción: ' + upload.error.message)
          return
        }
        imageUrl = supabase.storage.from('menu-images').getPublicUrl(path).data.publicUrl
      }

      const payload = {
        title: form.title.trim(),
        title_en: form.title_en?.trim() || null,
        description: form.description.trim(),
        description_en: form.description_en?.trim() || null,
        badge_text: form.badge_text.trim() || null,
        image_url: imageUrl,
        linked_menu_item_id: form.linked_menu_item_id || null,
        starts_at: startDate.toISOString(),
        ends_at: endDate ? endDate.toISOString() : null,
        active: form.active,
        sort_order: Number(form.sort_order) || 0,
      }

      const res = editingPromotion
        ? await supabase.from('promotions').update(payload).eq('id', editingPromotion.id)
        : await supabase.from('promotions').insert(payload)

      if (res.error) {
        setError('No se pudo guardar la promoción: ' + res.error.message)
        return
      }
      newPromo()
      void revalidatePublicContent(['promotions'])
      onRefresh()
    } catch {
      setError('Error de conexión al guardar la promoción.')
    } finally {
      setSaving(false)
    }
  }

  async function removePromotion(promo: Promotion) {
    const ok = await confirm({
      title: '¿Eliminar promoción?',
      message: `¿Estás seguro de que deseas eliminar la promoción "${promo.title}"?`,
      confirmText: 'Eliminar',
      danger: true,
    })
    if (!ok) return
    setError('')
    try {
      const { error: delErr } = await supabase.from('promotions').delete().eq('id', promo.id)
      if (delErr) {
        setError('No se pudo eliminar la promoción: ' + delErr.message)
        return
      }
      if (editingPromotion?.id === promo.id) {
        newPromo()
      }
      void revalidatePublicContent(['promotions'])
      onRefresh()
    } catch {
      setError('Error de conexión al eliminar la promoción.')
    }
  }

  return (
    <div className="tab-pane">
      <div className="section-header">
        <div>
          <h2>Promociones y Destacados</h2>
          <p>Configura ofertas vigentes que se muestran en el carrusel de la carta.</p>
        </div>
      </div>

      {error && <div className="alert alert-error" role="alert">{error}</div>}

      <div className="staff-two-column-layout">
        {/* Formulario */}
        <form onSubmit={savePromotion} className="card menu-form-sticky promo-form" style={{ padding: 22, background: 'var(--surface-card)', borderRadius: 16, border: '1px solid var(--border)', display: 'flex', flexDirection: 'column', gap: 12, alignSelf: 'start' }}>
          <h3>{editingPromotion ? 'Editar Promoción' : 'Nueva Promoción'}</h3>

          <div>
            <label style={{ display: 'block', fontSize: '0.85rem', marginBottom: 4 }}>Título *</label>
            <input
              type="text"
              required
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              className="input"
              placeholder="Ej: 2x1 en Cappuccino"
            />
          </div>

          <div>
            <label style={{ display: 'block', fontSize: '0.85rem', marginBottom: 4 }}>Título en inglés (opcional)</label>
            <input
              type="text"
              value={form.title_en || ''}
              onChange={(e) => setForm({ ...form, title_en: e.target.value })}
              className="input"
              placeholder="Ej: 2x1 Cappuccino Promo"
            />
          </div>

          <div>
            <label style={{ display: 'block', fontSize: '0.85rem', marginBottom: 4 }}>Texto del Badge</label>
            <input
              type="text"
              value={form.badge_text}
              onChange={(e) => setForm({ ...form, badge_text: e.target.value })}
              className="input"
              placeholder="Ej: PROMO DE LA TARDE"
            />
          </div>

          <div>
            <label style={{ display: 'block', fontSize: '0.85rem', marginBottom: 4 }}>Descripción</label>
            <textarea
              rows={2}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              className="input"
              placeholder="Válido de 3pm a 6pm"
            />
          </div>

          <div>
            <label style={{ display: 'block', fontSize: '0.85rem', marginBottom: 4 }}>Descripción en inglés (opcional)</label>
            <textarea
              rows={2}
              value={form.description_en || ''}
              onChange={(e) => setForm({ ...form, description_en: e.target.value })}
              className="input"
              placeholder="Valid from 3pm to 6pm"
            />
          </div>

          <div className="promo-dates-stack">
            <div className="promo-date-field">
              <label style={{ display: 'block', fontSize: '0.85rem', marginBottom: 4 }}>Fecha de Inicio</label>
              <input
                type="datetime-local"
                value={form.starts_at}
                onChange={(e) => setForm({ ...form, starts_at: e.target.value })}
                className="input promo-date-input"
              />
            </div>
            <div className="promo-date-field">
              <label style={{ display: 'block', fontSize: '0.85rem', marginBottom: 4 }}>Fecha de Fin (Opcional)</label>
              <input
                type="datetime-local"
                value={form.ends_at}
                onChange={(e) => setForm({ ...form, ends_at: e.target.value })}
                className="input promo-date-input"
              />
            </div>
          </div>

          <div className="promo-linked-row">
            <div>
              <label style={{ display: 'block', fontSize: '0.85rem', marginBottom: 4 }}>Producto Vinculado</label>
              <select
                value={form.linked_menu_item_id}
                onChange={(e) => {
                  const linkedId = e.target.value
                  const linkedItem = items.find((it) => it.id === linkedId)
                  setForm({
                    ...form,
                    linked_menu_item_id: linkedId,
                    // Si no tiene imagen propia y el producto tiene imagen, sugerirla
                    image_url: form.image_url || linkedItem?.image_url || '',
                  })
                }}
                className="input"
              >
                <option value="">-- Ninguno (solo informativo) --</option>
                {items.map((it) => (
                  <option key={it.id} value={it.id}>
                    {it.name} ({formatCop(it.price_cop)})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '0.85rem', marginBottom: 4 }}>Orden en Carrusel</label>
              <input
                type="number"
                value={form.sort_order}
                onChange={(e) => setForm({ ...form, sort_order: Number(e.target.value) })}
                className="input"
                placeholder="0"
              />
            </div>
          </div>

          <div>
            <label style={{ display: 'block', fontSize: '0.85rem', marginBottom: 4 }}>Imagen de la Promoción (Archivo o URL)</label>
            <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
              <input
                key={fileInputKey}
                type="file"
                accept="image/jpeg,image/png,image/webp,image/avif"
                className="promo-file-input"
                onChange={(e) => setImageFile(e.target.files?.[0] || null)}
              />
              {form.linked_menu_item_id && (() => {
                const linked = items.find((it) => it.id === form.linked_menu_item_id)
                if (linked?.image_url && linked.image_url !== form.image_url) {
                  return (
                    <button
                      type="button"
                      className="btn btn-sm btn-outline"
                      onClick={() => setForm({ ...form, image_url: linked.image_url || '' })}
                    >
                      Usar foto de {linked.name}
                    </button>
                  )
                }
                return null
              })()}
              {form.image_url && (
                <button
                  type="button"
                  className="btn btn-sm btn-danger"
                  onClick={() => {
                    setForm({ ...form, image_url: '' })
                    setImageFile(null)
                  }}
                >
                  Quitar foto
                </button>
              )}
            </div>
            {form.image_url && !imageFile && (
              <div style={{ position: 'relative', width: 72, height: 72, borderRadius: 10, overflow: 'hidden', marginTop: 8 }}>
                <Image
                  src={form.image_url}
                  alt={form.title || 'Foto de promoción'}
                  fill
                  sizes="72px"
                  style={{ objectFit: 'cover' }}
                />
              </div>
            )}
          </div>

          <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.85rem' }}>
            <input
              type="checkbox"
              checked={form.active}
              onChange={(e) => setForm({ ...form, active: e.target.checked })}
            />
            Promoción activa y visible en la carta
          </label>

          <div style={{ display: 'flex', gap: 10, marginTop: 6 }}>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? 'Guardando...' : editingPromotion ? 'Actualizar' : 'Crear Promoción'}
            </button>
            {editingPromotion && (
              <button type="button" className="btn btn-outline" onClick={newPromo}>
                Cancelar
              </button>
            )}
          </div>
        </form>

        {/* Lista con Filtros */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
            <input
              type="search"
              placeholder="Buscar promoción..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="input"
              style={{ flex: 1, minWidth: 200 }}
            />
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'all' | 'active' | 'inactive')}
              className="input"
              style={{ minWidth: 140 }}
            >
              <option value="all">Todos los estados</option>
              <option value="active">Activas</option>
              <option value="inactive">Pausadas</option>
            </select>
            <span style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>
              Mostrando {filteredPromotions.length} de {promotions.length}
            </span>
          </div>

          {filteredPromotions.length === 0 ? (
            <p style={{ color: 'var(--text-muted)', padding: 12 }}>No se encontraron promociones coincidentes.</p>
          ) : (
            filteredPromotions.map((promo) => (
              <div
                key={promo.id}
                className="card"
                style={{ padding: 18, background: 'var(--surface-card)', borderRadius: 14, border: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}
              >
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <strong>{promo.title}</strong>
                    {promo.badge_text && <span className="badge">{promo.badge_text}</span>}
                    <span className={`status-pill ${promo.active ? 'status-delivered' : 'status-cancelled'}`}>
                      {promo.active ? 'Activa' : 'Pausada'}
                    </span>
                  </div>
                  {promo.description && <p style={{ margin: '6px 0 0', fontSize: '0.85rem', color: 'var(--text-muted)' }}>{promo.description}</p>}
                </div>
                <div style={{ display: 'flex', gap: 6 }}>
                  <button type="button" className="btn btn-sm btn-outline" onClick={() => editPromo(promo)}>
                    Editar
                  </button>
                  <button type="button" className="btn btn-sm btn-danger" onClick={() => removePromotion(promo)}>
                    Eliminar
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
      <ConfirmDialog />
    </div>
  )
}
