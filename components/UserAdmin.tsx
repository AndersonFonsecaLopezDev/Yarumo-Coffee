'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { normalizeText } from '@/lib/filters'
import { useConfirm } from '@/components/ConfirmModal'

type User = { id: string; email?: string; lastSignInAt?: string | null; profile: { display_name: string; role: string } | null }
const empty = { email: '', password: '', displayName: '', role: 'staff' }

export default function UserAdmin() {
  const { confirm, ConfirmDialog } = useConfirm()
  const [users, setUsers] = useState<User[]>([])
  const [form, setForm] = useState(empty)
  const [editing, setEditing] = useState<User | null>(null)
  const [message, setMessage] = useState('')
  const [saving, setSaving] = useState(false)
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [searchQuery, setSearchQuery] = useState('')
  const [roleFilter, setRoleFilter] = useState<'all' | 'owner' | 'manager' | 'staff'>('all')

  const load = useCallback(async (isActive?: () => boolean) => {
    try {
      const response = await fetch('/api/admin/users', { cache: 'no-store' })
      const data = await response.json().catch(() => ({}))
      if (isActive && !isActive()) return
      if (!response.ok) {
        setMessage((data as { error?: string }).error || 'No se pudieron cargar los usuarios')
        return
      }
      setUsers(Array.isArray(data) ? data : [])
    } catch {
      if (!isActive || isActive()) {
        setMessage('Error de conexión al cargar usuarios')
      }
    }
  }, [])

  useEffect(() => {
    let mounted = true
    void Promise.resolve().then(() => {
      if (mounted) void load(() => mounted)
    })
    return () => {
      mounted = false
    }
  }, [load])

  function startEdit(user: User) {
    setEditing(user)
    setMessage('')
    setForm({
      email: user.email || '',
      password: '',
      displayName: user.profile?.display_name || '',
      role: (user.profile?.role || 'staff').toLowerCase(),
    })
  }

  function reset() {
    setEditing(null)
    setForm(empty)
  }

  async function save(event: React.FormEvent) {
    event.preventDefault()
    if (editing && form.password && form.password.length < 10) {
      setMessage('La nueva contraseña debe tener al menos 10 caracteres.')
      return
    }
    setSaving(true)
    setMessage('')
    try {
      const response = await fetch('/api/admin/users', {
        method: editing ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(
          editing
            ? {
                id: editing.id,
                displayName: form.displayName.trim(),
                role: form.role,
                password: form.password || undefined,
              }
            : {
                email: form.email.trim(),
                password: form.password,
                displayName: form.displayName.trim(),
                role: form.role,
              },
        ),
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) {
        setMessage((data as { error?: string }).error || 'No se pudo guardar')
        return
      }
      reset()
      await load()
    } catch {
      setMessage('Error de conexión al guardar el usuario')
    } finally {
      setSaving(false)
    }
  }

  async function remove(user: User) {
    if (deletingId) return
    const ok = await confirm({
      title: '¿Eliminar usuario?',
      message: `¿Estás seguro de que deseas eliminar permanentemente la cuenta de ${user.email || 'este usuario'}?`,
      confirmText: 'Eliminar usuario',
      danger: true,
    })
    if (!ok) return
    setDeletingId(user.id)
    setMessage('')
    try {
      const response = await fetch(`/api/admin/users?id=${encodeURIComponent(user.id)}`, { method: 'DELETE' })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) {
        setMessage((data as { error?: string }).error || 'No se pudo eliminar')
      } else {
        if (editing?.id === user.id) reset()
        await load()
      }
    } catch {
      setMessage('Error de conexión al eliminar el usuario')
    } finally {
      setDeletingId(null)
    }
  }

  const filteredUsers = useMemo(() => {
    const q = normalizeText(searchQuery)
    return users.filter((u) => {
      if (roleFilter !== 'all' && (u.profile?.role || '').toLowerCase() !== roleFilter) return false
      if (q) {
        const name = normalizeText(u.profile?.display_name)
        const email = normalizeText(u.email)
        if (!name.includes(q) && !email.includes(q)) return false
      }
      return true
    })
  }, [users, searchQuery, roleFilter])

  return (
    <section className="user-admin">
      <div className="menu-admin-head">
        <div>
          <span className="eyebrow">Accesos</span>
          <h2>Usuarios del equipo.</h2>
        </div>
        <button type="button" className="button" onClick={reset}>
          + Nuevo usuario
        </button>
      </div>

      {/* Barra de Filtros de Usuarios */}
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center', marginBottom: 14 }}>
        <input
          type="search"
          enterKeyHint="search"
          aria-label="Buscar usuario por nombre o correo"
          placeholder="Buscar por nombre o correo..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          className="input"
          style={{ flex: 1, minWidth: 200 }}
        />
        <select
          aria-label="Filtrar usuarios por rol"
          value={roleFilter}
          onChange={(e) => setRoleFilter(e.target.value as 'all' | 'owner' | 'manager' | 'staff')}
          className="input"
          style={{ minWidth: 140 }}
        >
          <option value="all">Todos los roles</option>
          <option value="owner">Owner</option>
          <option value="manager">Manager</option>
          <option value="staff">Staff</option>
        </select>
        <span style={{ fontSize: '0.85rem', color: 'var(--text-muted)', fontVariantNumeric: 'tabular-nums' }}>
          Mostrando {filteredUsers.length} de {users.length} {users.length === 1 ? 'usuario' : 'usuarios'}
        </span>
      </div>

      {message && <p className="admin-error" role="alert">{message}</p>}
      <div className="user-grid">
        <div className="admin-list">
          {filteredUsers.length === 0 ? (
            <p style={{ color: 'var(--text-muted)', padding: 12 }}>No se encontraron usuarios coincidentes.</p>
          ) : (
            filteredUsers.map((user) => (
              <article className="admin-item" key={user.id}>
                <div>
                  <strong>{user.profile?.display_name || user.email}</strong>
                  <small>
                    {user.email} · {user.profile?.role || 'sin perfil'}
                  </small>
                </div>
                <div>
                  <button type="button" onClick={() => startEdit(user)} disabled={deletingId === user.id}>
                    Editar
                  </button>
                  <button
                    type="button"
                    onClick={() => remove(user)}
                    disabled={deletingId === user.id}
                  >
                    {deletingId === user.id ? 'Eliminando…' : 'Eliminar'}
                  </button>
                </div>
              </article>
            ))
          )}
        </div>
        <form className="menu-form" onSubmit={save}>
          <h3>{editing ? 'Editar usuario' : 'Nuevo usuario'}</h3>
          {!editing && (
            <input
              type="email"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              placeholder="Correo"
              maxLength={120}
              required
            />
          )}
          {editing && <input value={form.email} readOnly aria-label="Correo del usuario" />}
          <input
            value={form.displayName}
            onChange={(e) => setForm({ ...form, displayName: e.target.value })}
            placeholder="Nombre"
            maxLength={80}
            required
          />
          <input
            type="password"
            value={form.password}
            onChange={(e) => setForm({ ...form, password: e.target.value })}
            placeholder={editing ? 'Nueva contraseña (opcional, mín. 10)' : 'Contraseña, mínimo 10 caracteres'}
            minLength={10}
            maxLength={128}
            required={!editing}
          />
          <select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}>
            <option value="staff">Staff</option>
            <option value="manager">Manager</option>
            <option value="owner">Owner</option>
          </select>
          <div style={{ display: 'flex', gap: 10, marginTop: 8 }}>
            <button className="btn btn-primary" type="submit" disabled={saving}>
              {saving ? 'Guardando…' : 'Guardar usuario'}
            </button>
            {editing && (
              <button type="button" className="btn btn-secondary" onClick={reset}>
                Cancelar
              </button>
            )}
          </div>
        </form>
      </div>
      <ConfirmDialog />
    </section>
  )
}
