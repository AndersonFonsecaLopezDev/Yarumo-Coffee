import { isIP } from 'node:net'
import { createAdminClient } from '@/lib/supabase/admin'

const DEFAULT_WINDOW_SECONDS = 60
const DEFAULT_MAX_REQUESTS = 2
const MAX_MEMORY_ENTRIES = 1000

// Memoria volátil de respaldo por proceso serverless (acotada)
type MemoryEntry = { count: number; resetAt: number }
const inMemoryCache = new Map<string, MemoryEntry>()

function pruneInMemoryCache(now: number) {
  for (const [k, entry] of inMemoryCache) {
    if (entry.resetAt <= now) {
      inMemoryCache.delete(k)
    }
  }
  while (inMemoryCache.size >= MAX_MEMORY_ENTRIES) {
    const oldestKey = inMemoryCache.keys().next().value
    if (!oldestKey) break
    inMemoryCache.delete(oldestKey)
  }
}

function parseValidIp(raw: string | null): string | null {
  if (!raw) return null
  const candidate = raw.split(',')[0]?.trim()
  if (!candidate || candidate.length > 45) return null
  return isIP(candidate) !== 0 ? candidate : null
}

/**
 * Extrae la dirección IP del cliente validando sintaxis IPv4/IPv6:
 * 1. Prioriza 'x-real-ip' o 'x-vercel-forwarded-for' fijados por proxies confiables.
 * 2. Si solo existe 'x-forwarded-for', valida el primer salto como IP válida.
 */
export function extractClientIp(headers: Headers): string {
  const realIp = parseValidIp(headers.get('x-real-ip'))
  if (realIp) return realIp

  const vercelIp = parseValidIp(headers.get('x-vercel-forwarded-for'))
  if (vercelIp) return vercelIp

  const forwardedIp = parseValidIp(headers.get('x-forwarded-for'))
  if (forwardedIp) return forwardedIp

  return '127.0.0.1'
}

type RateLimitOptions = {
  policy?: 'fail-open' | 'fail-closed'
  windowSeconds?: number
  maxRequests?: number
  prefix?: string
}

/**
 * Validador persistente de tasa de solicitudes (Rate Limiter).
 * 1. Upstash Redis REST vía /pipeline atómico (INCR + EXPIRE NX + TTL) con timeout.
 * 2. Fallback persistente en Supabase con createAdminClient() (evita ceguera de RLS sobre filas pending).
 * 3. Fallback acotado en memoria volátil como salvaguarda ante ráfagas en la misma instancia.
 */
export async function checkPersistentRateLimit(
  identifier: string,
  tableNumber?: string | null,
  options: RateLimitOptions = { policy: 'fail-open' },
): Promise<{ allowed: boolean; retryAfter?: number }> {
  const windowSeconds = options.windowSeconds ?? DEFAULT_WINDOW_SECONDS
  const maxRequests = options.maxRequests ?? DEFAULT_MAX_REQUESTS
  const prefix = options.prefix ?? 'rate_limit:rec'
  const upstashUrl = process.env.UPSTASH_REDIS_REST_URL?.trim().replace(/\/+$/, '')
  const upstashToken = process.env.UPSTASH_REDIS_REST_TOKEN

  // 1. Upstash Redis REST (/pipeline atómico)
  if (upstashUrl && upstashToken) {
    try {
      const key = `${prefix}:${identifier}`
      const pipeRes = await fetch(`${upstashUrl}/pipeline`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${upstashToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify([
          ['INCR', key],
          ['EXPIRE', key, windowSeconds, 'NX'],
          ['TTL', key],
        ]),
        cache: 'no-store',
        signal: AbortSignal.timeout(3000),
      })

      if (pipeRes.ok) {
        const results = (await pipeRes.json()) as Array<{ result?: number }>
        const count = Number(results[0]?.result ?? 0)
        const ttlRaw = Number(results[2]?.result ?? windowSeconds)
        const retryAfter = ttlRaw > 0 ? ttlRaw : windowSeconds
        if (count > maxRequests) {
          return { allowed: false, retryAfter }
        }
        return { allowed: true }
      }
    } catch {
      // Continuar al fallback de base de datos / memoria
    }
  }

  // 2. Fallback persistente en Supabase (solo si hay mesa asociada y clave de servicio)
  try {
    if (tableNumber && process.env.SUPABASE_SERVICE_ROLE_KEY) {
      const admin = createAdminClient()
      const windowStart = new Date(Date.now() - windowSeconds * 1000).toISOString()
      const cleanTable = String(tableNumber).trim()

      const { data: tableRecs, error } = await admin
        .from('recommendations')
        .select('id')
        .eq('table_number', cleanTable)
        .gte('created_at', windowStart)
        .limit(maxRequests + 1)

      if (error) {
        throw error
      }

      if (tableRecs && tableRecs.length >= maxRequests) {
        return { allowed: false, retryAfter: windowSeconds }
      }
    }

    // 3. Fallback en memoria volátil acotada por IP/identificador
    const now = Date.now()
    const existing = inMemoryCache.get(identifier)

    if (existing && existing.resetAt > now) {
      if (existing.count >= maxRequests) {
        return {
          allowed: false,
          retryAfter: Math.max(1, Math.ceil((existing.resetAt - now) / 1000)),
        }
      }
      existing.count += 1
    } else {
      pruneInMemoryCache(now)
      inMemoryCache.set(identifier, {
        count: 1,
        resetAt: now + windowSeconds * 1000,
      })
    }

    return { allowed: true }
  } catch {
    if (options.policy === 'fail-closed') {
      return { allowed: false, retryAfter: windowSeconds }
    }
    return { allowed: true }
  }
}
