import { createClient, type SupabaseClient } from '@supabase/supabase-js'

let cachedAdminClient: SupabaseClient | null = null
let cachedKeySignature = ''

export function createAdminClient() {
  if (typeof window !== 'undefined') {
    throw new Error('createAdminClient solo puede ejecutarse en el servidor')
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY

  if (!url) throw new Error('NEXT_PUBLIC_SUPABASE_URL is not configured')
  if (!key) throw new Error('SUPABASE_SERVICE_ROLE_KEY is not configured')

  const signature = `${url}|${key}`
  if (!cachedAdminClient || cachedKeySignature !== signature) {
    cachedAdminClient = createClient(url, key, {
      auth: { autoRefreshToken: false, persistSession: false },
    })
    cachedKeySignature = signature
  }

  return cachedAdminClient
}
