import { NextRequest, NextResponse } from 'next/server'
import * as Sentry from '@sentry/nextjs'
import { z } from 'zod'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { SITE_URL } from '@/lib/site-url'

const roles = ['owner', 'manager', 'staff'] as const

const PaginationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  perPage: z.coerce.number().int().min(1).max(100).default(50),
})

const CreateUserSchema = z.object({
  email: z.string().trim().email('Email inválido').max(255),
  password: z.string().min(10, 'La contraseña debe tener al menos 10 caracteres').max(100),
  displayName: z.string().trim().min(2, 'El nombre debe tener al menos 2 caracteres').max(80),
  role: z.enum(roles, { message: 'El rol debe ser owner, manager o staff' }),
})

const UpdateUserSchema = z.object({
  id: z.string().uuid('ID de usuario inválido'),
  displayName: z.string().trim().min(2, 'El nombre debe tener al menos 2 caracteres').max(80),
  role: z.enum(roles, { message: 'El rol debe ser owner, manager o staff' }),
  password: z.string().min(10, 'La contraseña debe tener al menos 10 caracteres').max(100).optional(),
})

const DeleteUserSchema = z.object({
  id: z.string().uuid('ID de usuario inválido'),
})

const NO_STORE_HEADERS = { 'Cache-Control': 'no-store' }

async function authorize() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return { error: 'No autenticado', status: 401 as const }

  const { data: profile, error: profileError } = await supabase
    .from('staff_profiles')
    .select('role')
    .eq('user_id', user.id)
    .maybeSingle()

  if (profileError) {
    return { error: 'No se pudo verificar el perfil de permisos', status: 500 as const }
  }

  const userRole = (profile?.role || '').toLowerCase()
  if (!profile || !['owner', 'manager'].includes(userRole)) {
    return { error: 'No autorizado', status: 403 as const }
  }

  return { user, role: userRole as (typeof roles)[number], supabase, admin: createAdminClient() }
}

function canAssignRole(currentRole: (typeof roles)[number], targetRole: string) {
  return currentRole === 'owner' || targetRole !== 'owner'
}

function sameOrigin(request: NextRequest) {
  const allowedOrigins = new Set<string>([new URL(request.url).origin])
  try {
    allowedOrigins.add(new URL(SITE_URL).origin)
  } catch {}

  const origin = request.headers.get('origin')
  if (origin) {
    return allowedOrigins.has(origin)
  }

  const referer = request.headers.get('referer')
  if (referer) {
    try {
      return allowedOrigins.has(new URL(referer).origin)
    } catch {
      return false
    }
  }

  // En ausencia de Origin/Referer, aceptar solo peticiones same-site verificadas o herramientas no navegador
  const secFetchSite = request.headers.get('sec-fetch-site')
  return !secFetchSite || secFetchSite === 'same-origin' || secFetchSite === 'none'
}

export async function GET(request: NextRequest) {
  try {
    const auth = await authorize()
    if ('error' in auth) {
      return NextResponse.json({ error: auth.error }, { status: auth.status, headers: NO_STORE_HEADERS })
    }

    const url = new URL(request.url)
    const queryParsed = PaginationQuerySchema.safeParse({
      page: url.searchParams.get('page') || undefined,
      perPage: url.searchParams.get('perPage') || undefined,
    })

    if (!queryParsed.success) {
      return NextResponse.json(
        { error: 'Parámetros de paginación inválidos' },
        { status: 400, headers: NO_STORE_HEADERS },
      )
    }

    const { page, perPage } = queryParsed.data
    const { data: authUsers, error: usersError } = await auth.admin.auth.admin.listUsers({ page, perPage })

    if (usersError) {
      Sentry.captureException(usersError)
      return NextResponse.json(
        { error: 'Error al consultar usuarios del sistema' },
        { status: 500, headers: NO_STORE_HEADERS },
      )
    }

    const userIds = (authUsers.users || []).map((u) => u.id)
    let profiles: Array<{ user_id: string; display_name: string; role: string; created_at: string }> = []

    if (userIds.length > 0) {
      const { data: profileRows, error: profilesError } = await auth.admin
        .from('staff_profiles')
        .select('user_id,display_name,role,created_at')
        .in('user_id', userIds)

      if (profilesError) {
        Sentry.captureException(profilesError)
        return NextResponse.json(
          { error: 'Error al consultar perfiles del sistema' },
          { status: 500, headers: NO_STORE_HEADERS },
        )
      }
      profiles = profileRows || []
    }

    const profileMap = new Map(
      profiles.map((profile) => [
        profile.user_id,
        { ...profile, role: (profile.role || '').toLowerCase() },
      ]),
    )

    const users = (authUsers.users || []).map((user) => ({
      id: user.id,
      email: user.email,
      lastSignInAt: user.last_sign_in_at,
      profile: profileMap.get(user.id) || null,
    }))

    return NextResponse.json(users, { headers: NO_STORE_HEADERS })
  } catch (err) {
    Sentry.captureException(err)
    return NextResponse.json({ error: 'Error interno del servidor' }, { status: 500, headers: NO_STORE_HEADERS })
  }
}

export async function POST(request: NextRequest) {
  if (!sameOrigin(request)) {
    return NextResponse.json({ error: 'Origen no permitido' }, { status: 403, headers: NO_STORE_HEADERS })
  }

  try {
    const auth = await authorize()
    if ('error' in auth) {
      return NextResponse.json({ error: auth.error }, { status: auth.status, headers: NO_STORE_HEADERS })
    }

    let rawBody: unknown
    try {
      rawBody = await request.json()
    } catch {
      return NextResponse.json({ error: 'Cuerpo JSON inválido' }, { status: 400, headers: NO_STORE_HEADERS })
    }

    const parsed = CreateUserSchema.safeParse(rawBody)
    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0]?.message || 'Datos de usuario inválidos'
      return NextResponse.json({ error: firstIssue }, { status: 400, headers: NO_STORE_HEADERS })
    }

    const { email, password, displayName, role } = parsed.data

    if (!canAssignRole(auth.role, role)) {
      return NextResponse.json(
        { error: 'Solo un owner puede asignar el rol owner' },
        { status: 403, headers: NO_STORE_HEADERS },
      )
    }

    const created = await auth.admin.auth.admin.createUser({
      email: email.toLowerCase(),
      password,
      email_confirm: true,
      user_metadata: { display_name: displayName },
    })

    if (created.error || !created.data.user) {
      const alreadyExists = /already been registered|already exists/i.test(created.error?.message || '')
      return NextResponse.json(
        { error: alreadyExists ? 'Ya existe un usuario con ese correo electrónico' : 'No se pudo crear el usuario' },
        { status: 400, headers: NO_STORE_HEADERS },
      )
    }

    const { error: profileError } = await auth.admin.from('staff_profiles').insert({
      user_id: created.data.user.id,
      display_name: displayName,
      role,
    })

    if (profileError) {
      await auth.admin.auth.admin.deleteUser(created.data.user.id)
      return NextResponse.json(
        { error: 'No se pudo configurar el perfil del usuario' },
        { status: 400, headers: NO_STORE_HEADERS },
      )
    }

    return NextResponse.json({ id: created.data.user.id }, { status: 201, headers: NO_STORE_HEADERS })
  } catch (err) {
    Sentry.captureException(err)
    return NextResponse.json({ error: 'Error interno del servidor' }, { status: 500, headers: NO_STORE_HEADERS })
  }
}

export async function PATCH(request: NextRequest) {
  if (!sameOrigin(request)) {
    return NextResponse.json({ error: 'Origen no permitido' }, { status: 403, headers: NO_STORE_HEADERS })
  }

  try {
    const auth = await authorize()
    if ('error' in auth) {
      return NextResponse.json({ error: auth.error }, { status: auth.status, headers: NO_STORE_HEADERS })
    }

    let rawBody: unknown
    try {
      rawBody = await request.json()
    } catch {
      return NextResponse.json({ error: 'Cuerpo JSON inválido' }, { status: 400, headers: NO_STORE_HEADERS })
    }

    const parsed = UpdateUserSchema.safeParse(rawBody)
    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0]?.message || 'Datos de usuario inválidos'
      return NextResponse.json({ error: firstIssue }, { status: 400, headers: NO_STORE_HEADERS })
    }

    const { id, displayName, role, password } = parsed.data

    if (!canAssignRole(auth.role, role)) {
      return NextResponse.json(
        { error: 'Solo un owner puede asignar el rol owner' },
        { status: 403, headers: NO_STORE_HEADERS },
      )
    }

    if (id === auth.user.id && auth.role === 'owner' && role !== 'owner') {
      return NextResponse.json(
        { error: 'No puedes quitarte tu propio rol de owner' },
        { status: 400, headers: NO_STORE_HEADERS },
      )
    }

    if (auth.role !== 'owner') {
      const { data: target, error: targetError } = await auth.admin
        .from('staff_profiles')
        .select('role')
        .eq('user_id', id)
        .maybeSingle()

      if (targetError) {
        Sentry.captureException(targetError)
        return NextResponse.json(
          { error: 'No se pudo verificar el usuario objetivo' },
          { status: 500, headers: NO_STORE_HEADERS },
        )
      }

      const targetRole = (target?.role || '').toLowerCase()
      if (targetRole === 'owner') {
        return NextResponse.json(
          { error: 'Solo un owner puede modificar otro owner' },
          { status: 403, headers: NO_STORE_HEADERS },
        )
      }
      if (auth.role === 'manager' && targetRole === 'manager' && id !== auth.user.id) {
        return NextResponse.json(
          { error: 'Un manager no puede modificar a otro manager' },
          { status: 403, headers: NO_STORE_HEADERS },
        )
      }
    }

    const update: { user_metadata: { display_name: string }; password?: string } = {
      user_metadata: { display_name: displayName },
    }

    if (password) {
      update.password = password
    }

    const changed = await auth.admin.auth.admin.updateUserById(id, update)
    if (changed.error) {
      return NextResponse.json({ error: 'No se pudo actualizar la cuenta de autenticación' }, { status: 400, headers: NO_STORE_HEADERS })
    }

    const { error: profileUpdateError } = await auth.admin
      .from('staff_profiles')
      .upsert(
        { user_id: id, display_name: displayName, role },
        { onConflict: 'user_id' },
      )

    if (profileUpdateError) {
      return NextResponse.json({ error: 'No se pudo actualizar el perfil' }, { status: 400, headers: NO_STORE_HEADERS })
    }

    return NextResponse.json({ ok: true }, { headers: NO_STORE_HEADERS })
  } catch (err) {
    Sentry.captureException(err)
    return NextResponse.json({ error: 'Error interno del servidor' }, { status: 500, headers: NO_STORE_HEADERS })
  }
}

export async function DELETE(request: NextRequest) {
  if (!sameOrigin(request)) {
    return NextResponse.json({ error: 'Origen no permitido' }, { status: 403, headers: NO_STORE_HEADERS })
  }

  try {
    const auth = await authorize()
    if ('error' in auth) {
      return NextResponse.json({ error: auth.error }, { status: auth.status, headers: NO_STORE_HEADERS })
    }

    const rawId = new URL(request.url).searchParams.get('id')
    const parsed = DeleteUserSchema.safeParse({ id: rawId })

    if (!parsed.success) {
      return NextResponse.json({ error: 'ID de usuario inválido' }, { status: 400, headers: NO_STORE_HEADERS })
    }

    const { id } = parsed.data

    if (id === auth.user.id) {
      return NextResponse.json({ error: 'No puedes eliminar tu propia cuenta' }, { status: 400, headers: NO_STORE_HEADERS })
    }

    if (auth.role !== 'owner') {
      const { data: target, error: targetError } = await auth.admin
        .from('staff_profiles')
        .select('role')
        .eq('user_id', id)
        .maybeSingle()

      if (targetError) {
        Sentry.captureException(targetError)
        return NextResponse.json(
          { error: 'No se pudo verificar el usuario objetivo' },
          { status: 500, headers: NO_STORE_HEADERS },
        )
      }

      const targetRole = (target?.role || '').toLowerCase()
      if (targetRole === 'owner') {
        return NextResponse.json(
          { error: 'Solo un owner puede eliminar otro owner' },
          { status: 403, headers: NO_STORE_HEADERS },
        )
      }
      if (auth.role === 'manager' && targetRole === 'manager') {
        return NextResponse.json(
          { error: 'Un manager no puede eliminar a otro manager' },
          { status: 403, headers: NO_STORE_HEADERS },
        )
      }
    }

    // Eliminar primero en Supabase Auth (ON DELETE CASCADE borra staff_profiles de forma atómica)
    const deleted = await auth.admin.auth.admin.deleteUser(id)
    if (deleted.error) {
      Sentry.captureException(deleted.error)
      return NextResponse.json({ error: 'No se pudo eliminar el usuario' }, { status: 400, headers: NO_STORE_HEADERS })
    }

    return NextResponse.json({ ok: true }, { headers: NO_STORE_HEADERS })
  } catch (err) {
    Sentry.captureException(err)
    return NextResponse.json({ error: 'Error interno del servidor' }, { status: 500, headers: NO_STORE_HEADERS })
  }
}
