import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'

export async function createClient() {
  const cookieStore = await cookies()
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY

  const isBuildPhase = process.env.NEXT_PHASE === 'phase-production-build'
  if ((!url || !anonKey) && process.env.NODE_ENV === 'production' && !isBuildPhase) {
    throw new Error('Supabase server environment variables are not configured')
  }

  return createServerClient(
    url || 'https://placeholder.supabase.co',
    anonKey || 'placeholder-anon-key',
    {
      cookies: {
        getAll() {
          return cookieStore.getAll()
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options))
          } catch {
            // En Server Components las cookies son de solo lectura; el refresco de sesión ocurre en middleware.ts
          }
        },
      },
    },
  )
}
