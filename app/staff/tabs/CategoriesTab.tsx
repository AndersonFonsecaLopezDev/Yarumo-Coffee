'use client'

import { useState } from 'react'
import type { MenuCategory, CategoryForm } from '../types'
import { createClient } from '@/lib/supabase/client'
import { revalidatePublicContent } from '@/app/actions/revalidate'
import { useConfirm } from '@/components/ConfirmModal'

type CategoriesTabProps = {
  categories: MenuCategory[]
  onRefresh: () => void
}

const blankCategoryForm: CategoryForm = {
  name: '',
  name_en: '',
  slug: '',
  icon: '☕',
  sort_order: 0,
  active: true,
}

export default function CategoriesTab({ categories, onRefresh }: CategoriesTabProps) {
  const [supabase] = useState(() => createClient())
  const [editingCategory, setEditingCategory] = useState<MenuCategory | null>(null)
  const [form, setForm] = useState<CategoryForm>(blankCategoryForm)
  const [saving, setSaving] = useState(false)
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [error, setError] = useState('')
  const { confirm, ConfirmDialog } = useConfirm()

  function editCategory(cat: MenuCategory) {
    setError('')
    setEditingCategory(cat)
    setForm({
      name: cat.name,
      name_en: cat.name_en || '',
      slug: cat.slug || '',
      icon: cat.icon || '☕',
      sort_order: cat.sort_order || 0,
      active: cat.active,
    })
  }

  function newCat() {
    setEditingCategory(null)
    setForm(blankCategoryForm)
  }

  async function saveCategory(e: React.FormEvent) {
    e.preventDefault()
    if (!form.name.trim()) {
      setError('El nombre de la categoría es obligatorio.')
      return
    }
    setError('')
    setSaving(true)

    try {
      const rawSlug = form.slug.trim() || form.name.trim()
      const generatedSlug = rawSlug
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/(^-|-$)/g, '')

      const slug = generatedSlug || `cat-${crypto.randomUUID().slice(0, 8)}`

      const payload = {
        name: form.name.trim(),
        name_en: form.name_en?.trim() || null,
        slug,
        icon: form.icon.trim() || '☕',
        sort_order: Number(form.sort_order) || 0,
        active: form.active,
      }

      const res = editingCategory
        ? await supabase.from('menu_categories').update(payload).eq('id', editingCategory.id)
        : await supabase.from('menu_categories').insert(payload)

      if (res.error) {
        setError('No se pudo guardar la categoría: ' + res.error.message)
        return
      }
      newCat()
      void revalidatePublicContent(['categories'])
      onRefresh()
    } catch {
      setError('Error de conexión al guardar la categoría.')
    } finally {
      setSaving(false)
    }
  }

  async function removeCategory(cat: MenuCategory) {
    const ok = await confirm({
      title: '¿Eliminar categoría?',
      message: `¿Estás seguro de que deseas eliminar la categoría "${cat.name}"?`,
      confirmText: 'Eliminar',
      danger: true,
    })
    if (!ok) return

    setError('')
    setDeletingId(cat.id)
    try {
      const { error: delErr } = await supabase.from('menu_categories').delete().eq('id', cat.id)
      if (delErr) {
        setError(
          delErr.code === '23503'
            ? `No se puede eliminar "${cat.name}" porque tiene productos asociados. Reasígnalos primero.`
            : 'No se pudo eliminar la categoría: ' + delErr.message,
        )
        return
      }
      if (editingCategory?.id === cat.id) {
        newCat()
      }
      void revalidatePublicContent(['categories'])
      onRefresh()
    } catch {
      setError('Error de conexión al eliminar la categoría.')
    } finally {
      setDeletingId(null)
    }
  }

  return (
    <div className="tab-pane">
      <div className="section-header">
        <div>
          <h2>Categorías del Menú</h2>
          <p>Organiza las secciones de la carta digital.</p>
        </div>
      </div>

      {error && (
        <div className="alert alert-error" role="alert">
          {error}
        </div>
      )}

      <div className="staff-two-column-layout">
        <form
          onSubmit={saveCategory}
          className="card menu-form-sticky"
          style={{
            padding: 22,
            background: 'var(--surface-card)',
            borderRadius: 16,
            border: '1px solid var(--border)',
            display: 'flex',
            flexDirection: 'column',
            gap: 12,
            alignSelf: 'start',
          }}
        >
          <h3>{editingCategory ? 'Editar Categoría' : 'Nueva Categoría'}</h3>

          <div>
            <label htmlFor="cat-name" style={{ display: 'block', fontSize: '0.85rem', marginBottom: 4 }}>
              Nombre *
            </label>
            <input
              id="cat-name"
              type="text"
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="input"
              placeholder="Ej: Cafés Filtrados"
            />
          </div>

          <div>
            <label htmlFor="cat-name-en" style={{ display: 'block', fontSize: '0.85rem', marginBottom: 4 }}>
              Nombre en inglés (opcional)
            </label>
            <input
              id="cat-name-en"
              type="text"
              value={form.name_en || ''}
              onChange={(e) => setForm({ ...form, name_en: e.target.value })}
              className="input"
              placeholder="Ej: Filtered Coffees"
            />
          </div>

          <div>
            <label htmlFor="cat-icon" style={{ display: 'block', fontSize: '0.85rem', marginBottom: 4 }}>
              Ícono (Emoji)
            </label>
            <input
              id="cat-icon"
              type="text"
              value={form.icon}
              onChange={(e) => setForm({ ...form, icon: e.target.value })}
              className="input"
              placeholder="☕"
            />
          </div>

          <div>
            <label htmlFor="cat-slug" style={{ display: 'block', fontSize: '0.85rem', marginBottom: 4 }}>
              Slug (Identificador URL)
            </label>
            <input
              id="cat-slug"
              type="text"
              value={form.slug}
              onChange={(e) => setForm({ ...form, slug: e.target.value })}
              className="input"
              placeholder="cafes-filtrados"
            />
          </div>

          <div>
            <label htmlFor="cat-sort" style={{ display: 'block', fontSize: '0.85rem', marginBottom: 4 }}>
              Orden
            </label>
            <input
              id="cat-sort"
              type="number"
              value={form.sort_order}
              onChange={(e) => setForm({ ...form, sort_order: Number(e.target.value) })}
              className="input"
            />
          </div>

          <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.85rem' }}>
            <input
              type="checkbox"
              checked={form.active}
              onChange={(e) => setForm({ ...form, active: e.target.checked })}
            />
            Categoría activa
          </label>

          <div style={{ display: 'flex', gap: 10, marginTop: 6 }}>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? 'Guardando...' : editingCategory ? 'Actualizar' : 'Crear'}
            </button>
            {editingCategory && (
              <button type="button" className="btn btn-outline" onClick={newCat}>
                Cancelar
              </button>
            )}
          </div>
        </form>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {categories.map((cat) => (
            <div
              key={cat.id}
              className="card"
              style={{
                padding: 16,
                background: 'var(--surface-card)',
                borderRadius: 14,
                border: '1px solid var(--border)',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <span style={{ fontSize: '1.4rem' }}>{cat.icon}</span>
                <div>
                  <strong>{cat.name}</strong>
                  <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                    Orden: {cat.sort_order} · {cat.active ? 'Activa' : 'Inactiva'}
                  </div>
                </div>
              </div>
              <div style={{ display: 'flex', gap: 6 }}>
                <button type="button" className="btn btn-sm btn-outline" onClick={() => editCategory(cat)}>
                  Editar
                </button>
                <button
                  type="button"
                  className="btn btn-sm btn-danger"
                  disabled={deletingId === cat.id}
                  onClick={() => void removeCategory(cat)}
                >
                  {deletingId === cat.id ? 'Eliminando...' : 'Eliminar'}
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
      <ConfirmDialog />
    </div>
  )
}
