import { NextRequest, NextResponse } from 'next/server'
import * as Sentry from '@sentry/nextjs'
import { z } from 'zod'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { SITE_URL } from '@/lib/site-url'
import { checkPersistentRateLimit, extractClientIp } from '@/lib/rate-limit'
import { recordAuditLog } from '@/lib/audit-log'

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
const ADMIN_READ_LIMIT = { windowSeconds: 60, maxRequests: 40, prefix: 'rate_limit:admin_users_read' } as const
const ADMIN_WRITE_LIMIT = { windowSeconds: 60, maxRequests: 20, prefix: 'rate_limit:admin_users_write' } as const

async function enforceAdminRateLimit(
  request: NextRequest,
  scope: 'read' | 'write',
): Promise<{ ip: string; response?: NextResponse }> {
  const ip = extractClientIp(request.headers)
  const cfg = scope === 'read' ? ADMIN_READ_LIMIT : ADMIN_WRITE_LIMIT
  const { allowed, retryAfter } = await checkPersistentRateLimit(`admin_users_${scope}:${ip}`, null, {
    ...cfg,
    policy: 'fail-open',
  })

  if (!allowed) {
    const waitSeconds = retryAfter || cfg.windowSeconds
    await recordAuditLog({
      action: `admin_users.${request.method.toLowerCase()}.rate_limited`,
      resourceType: 'admin_users',
      status: 'rate_limited',
      ipAddress: ip,
      metadata: { method: request.method, scope, retryAfter: waitSeconds },
    })
    return {
      ip,
      response: NextResponse.json(
        { error: `Demasiadas solicitudes. Espera ${waitSeconds} segundos antes de reintentar.` },
        { status: 429, headers: { ...NO_STORE_HEADERS, 'Retry-After': String(waitSeconds) } },
      ),
    }
  }

  return { ip }
}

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

  const { data: aalData, error: aalError } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel()
  if (aalError) {
    return { error: 'No se pudo verificar el nivel de autenticación MFA', status: 500 as const }
  }

  if (aalData?.nextLevel === 'aal2' && aalData.currentLevel !== 'aal2') {
    return { error: 'Se requiere verificación MFA (AAL2) para realizar esta acción', status: 403 as const }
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
  const rateCheck = await enforceAdminRateLimit(request, 'read')
  if (rateCheck.response) return rateCheck.response
  const ip = rateCheck.ip

  try {
    const auth = await authorize()
    if ('error' in auth) {
      await recordAuditLog({
        action: 'admin_users.list.denied',
        resourceType: 'admin_users',
        status: 'denied',
        ipAddress: ip,
        metadata: { statusCode: auth.status, reason: auth.error },
      })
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
  const rateCheck = await enforceAdminRateLimit(request, 'write')
  if (rateCheck.response) return rateCheck.response
  const ip = rateCheck.ip

  if (!sameOrigin(request)) {
    await recordAuditLog({
      action: 'admin_users.create.origin_denied',
      resourceType: 'admin_users',
      status: 'denied',
      ipAddress: ip,
      metadata: { origin: request.headers.get('origin') },
    })
    return NextResponse.json({ error: 'Origen no permitido' }, { status: 403, headers: NO_STORE_HEADERS })
  }

  try {
    const auth = await authorize()
    if ('error' in auth) {
      await recordAuditLog({
        action: 'admin_users.create.denied',
        resourceType: 'admin_users',
        status: 'denied',
        ipAddress: ip,
        metadata: { statusCode: auth.status, reason: auth.error },
      })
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
      await recordAuditLog({
        actorId: auth.user.id,
        actorEmail: auth.user.email,
        actorRole: auth.role,
        action: 'admin_users.create.privilege_escalation_denied',
        resourceType: 'admin_users',
        status: 'denied',
        ipAddress: ip,
        metadata: { attemptedRole: role, targetEmail: email.toLowerCase() },
      })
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

    await recordAuditLog({
      actorId: auth.user.id,
      actorEmail: auth.user.email,
      actorRole: auth.role,
      action: 'admin_users.created',
      resourceType: 'admin_users',
      resourceId: created.data.user.id,
      status: 'success',
      ipAddress: ip,
      metadata: { targetEmail: email.toLowerCase(), role, displayName },
    })

    return NextResponse.json({ id: created.data.user.id }, { status: 201, headers: NO_STORE_HEADERS })
  } catch (err) {
    Sentry.captureException(err)
    return NextResponse.json({ error: 'Error interno del servidor' }, { status: 500, headers: NO_STORE_HEADERS })
  }
}

export async function PATCH(request: NextRequest) {
  const rateCheck = await enforceAdminRateLimit(request, 'write')
  if (rateCheck.response) return rateCheck.response
  const ip = rateCheck.ip

  if (!sameOrigin(request)) {
    await recordAuditLog({
      action: 'admin_users.update.origin_denied',
      resourceType: 'admin_users',
      status: 'denied',
      ipAddress: ip,
      metadata: { origin: request.headers.get('origin') },
    })
    return NextResponse.json({ error: 'Origen no permitido' }, { status: 403, headers: NO_STORE_HEADERS })
  }

  try {
    const auth = await authorize()
    if ('error' in auth) {
      await recordAuditLog({
        action: 'admin_users.update.denied',
        resourceType: 'admin_users',
        status: 'denied',
        ipAddress: ip,
        metadata: { statusCode: auth.status, reason: auth.error },
      })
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
      await recordAuditLog({
        actorId: auth.user.id,
        actorEmail: auth.user.email,
        actorRole: auth.role,
        action: 'admin_users.update.privilege_escalation_denied',
        resourceType: 'admin_users',
        resourceId: id,
        status: 'denied',
        ipAddress: ip,
        metadata: { attemptedRole: role },
      })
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
        await recordAuditLog({
          actorId: auth.user.id,
          actorEmail: auth.user.email,
          actorRole: auth.role,
          action: 'admin_users.update.owner_protection_denied',
          resourceType: 'admin_users',
          resourceId: id,
          status: 'denied',
          ipAddress: ip,
          metadata: { targetRole },
        })
        return NextResponse.json(
          { error: 'Solo un owner puede modificar otro owner' },
          { status: 403, headers: NO_STORE_HEADERS },
        )
      }
      if (auth.role === 'manager' && targetRole === 'manager' && id !== auth.user.id) {
        await recordAuditLog({
          actorId: auth.user.id,
          actorEmail: auth.user.email,
          actorRole: auth.role,
          action: 'admin_users.update.peer_manager_denied',
          resourceType: 'admin_users',
          resourceId: id,
          status: 'denied',
          ipAddress: ip,
          metadata: { targetRole },
        })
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

    await recordAuditLog({
      actorId: auth.user.id,
      actorEmail: auth.user.email,
      actorRole: auth.role,
      action: 'admin_users.updated',
      resourceType: 'admin_users',
      resourceId: id,
      status: 'success',
      ipAddress: ip,
      metadata: { role, displayName, passwordChanged: Boolean(password) },
    })

    return NextResponse.json({ ok: true }, { headers: NO_STORE_HEADERS })
  } catch (err) {
    Sentry.captureException(err)
    return NextResponse.json({ error: 'Error interno del servidor' }, { status: 500, headers: NO_STORE_HEADERS })
  }
}

export async function DELETE(request: NextRequest) {
  const rateCheck = await enforceAdminRateLimit(request, 'write')
  if (rateCheck.response) return rateCheck.response
  const ip = rateCheck.ip

  if (!sameOrigin(request)) {
    await recordAuditLog({
      action: 'admin_users.delete.origin_denied',
      resourceType: 'admin_users',
      status: 'denied',
      ipAddress: ip,
      metadata: { origin: request.headers.get('origin') },
    })
    return NextResponse.json({ error: 'Origen no permitido' }, { status: 403, headers: NO_STORE_HEADERS })
  }

  try {
    const auth = await authorize()
    if ('error' in auth) {
      await recordAuditLog({
        action: 'admin_users.delete.denied',
        resourceType: 'admin_users',
        status: 'denied',
        ipAddress: ip,
        metadata: { statusCode: auth.status, reason: auth.error },
      })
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
        await recordAuditLog({
          actorId: auth.user.id,
          actorEmail: auth.user.email,
          actorRole: auth.role,
          action: 'admin_users.delete.owner_protection_denied',
          resourceType: 'admin_users',
          resourceId: id,
          status: 'denied',
          ipAddress: ip,
          metadata: { targetRole },
        })
        return NextResponse.json(
          { error: 'Solo un owner puede eliminar otro owner' },
          { status: 403, headers: NO_STORE_HEADERS },
        )
      }
      if (auth.role === 'manager' && targetRole === 'manager') {
        await recordAuditLog({
          actorId: auth.user.id,
          actorEmail: auth.user.email,
          actorRole: auth.role,
          action: 'admin_users.delete.peer_manager_denied',
          resourceType: 'admin_users',
          resourceId: id,
          status: 'denied',
          ipAddress: ip,
          metadata: { targetRole },
        })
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

    await recordAuditLog({
      actorId: auth.user.id,
      actorEmail: auth.user.email,
      actorRole: auth.role,
      action: 'admin_users.deleted',
      resourceType: 'admin_users',
      resourceId: id,
      status: 'success',
      ipAddress: ip,
    })

    return NextResponse.json({ ok: true }, { headers: NO_STORE_HEADERS })
  } catch (err) {
    Sentry.captureException(err)
    return NextResponse.json({ error: 'Error interno del servidor' }, { status: 500, headers: NO_STORE_HEADERS })
  }
}
