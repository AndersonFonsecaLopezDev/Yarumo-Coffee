import { createClient as createSupabaseClient, type SupabaseClient } from '@supabase/supabase-js'

let cachedPublicClient: SupabaseClient | null = null
let cachedSignature = ''

/**
 * Cliente anónimo estático sin acceso a cookies.
 * Permite que las consultas de lectura pública (menú, categorías, promociones, ajustes)
 * se ejecuten en Server Components sin forzar render dinámico, habilitando ISR estático.
 */
export function createPublicClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY

  const isBuildPhase = process.env.NEXT_PHASE === 'phase-production-build'
  if ((!url || !anonKey) && process.env.NODE_ENV === 'production' && !isBuildPhase) {
    throw new Error('Supabase public environment variables are not configured')
  }

  const resolvedUrl = url || 'https://placeholder.supabase.co'
  const resolvedKey = anonKey || 'placeholder-anon-key'
  const signature = `${resolvedUrl}|${resolvedKey}`

  if (!cachedPublicClient || cachedSignature !== signature) {
    cachedPublicClient = createSupabaseClient(resolvedUrl, resolvedKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
    })
    cachedSignature = signature
  }

  return cachedPublicClient
}
