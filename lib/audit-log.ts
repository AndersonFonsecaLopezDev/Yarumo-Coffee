import * as Sentry from '@sentry/nextjs'
import { createAdminClient } from '@/lib/supabase/admin'

export type AuditStatus = 'success' | 'denied' | 'error' | 'rate_limited'

export type AuditLogInput = {
  actorId?: string | null
  actorEmail?: string | null
  actorRole?: string | null
  action: string
  resourceType: string
  resourceId?: string | null
  status?: AuditStatus
  ipAddress?: string | null
  metadata?: Record<string, unknown>
}

/**
 * Registra eventos de auditoría y seguridad en:
 * 1. Log estructurado JSON en stdout/stderr (capturado por Vercel / log drains).
 * 2. Tabla inmutable `public.audit_logs` en Supabase vía `service_role`.
 *
 * Nunca lanza excepciones para no interrumpir el flujo principal.
 */
export async function recordAuditLog(entry: AuditLogInput): Promise<void> {
  const status: AuditStatus = entry.status ?? 'success'
  const payload = {
    actor_id: entry.actorId ?? null,
    actor_email: entry.actorEmail ? entry.actorEmail.slice(0, 255) : null,
    actor_role: entry.actorRole ? entry.actorRole.slice(0, 30) : null,
    action: entry.action.slice(0, 80),
    resource_type: entry.resourceType.slice(0, 60),
    resource_id: entry.resourceId ? entry.resourceId.slice(0, 120) : null,
    status,
    ip_address: entry.ipAddress ? entry.ipAddress.slice(0, 64) : null,
    metadata: entry.metadata ?? {},
  }

  const structuredLog = JSON.stringify({
    event: 'audit_log',
    timestamp: new Date().toISOString(),
    ...payload,
  })

  if (status === 'denied' || status === 'rate_limited' || status === 'error') {
    console.warn(structuredLog)
  } else {
    console.info(structuredLog)
  }

  const isPlaceholder =
    !process.env.NEXT_PUBLIC_SUPABASE_URL ||
    process.env.NEXT_PUBLIC_SUPABASE_URL.includes('placeholder')

  if (isPlaceholder || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return
  }

  try {
    const admin = createAdminClient()
    const { error } = await admin.from('audit_logs').insert(payload)
    if (error) {
      console.error('Error al persistir audit_log en Supabase:', error.message)
      Sentry.captureException(error)
    }
  } catch (err) {
    console.error('Excepción al persistir audit_log:', err)
    Sentry.captureException(err)
  }
}
