import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { SITE_URL } from '@/lib/site-url'

type OtpType = Parameters<Awaited<ReturnType<typeof createClient>>['auth']['verifyOtp']>[0]['type']
const ALLOWED_OTP_TYPES = new Set<string>(['signup', 'invite', 'magiclink', 'recovery', 'email_change', 'email'])

function isEmailAuthorizedForStaff(email?: string | null): boolean {
  if (!email) return false
  const allowed = [
    process.env.STAFF_ALLOWED_EMAIL_DOMAIN,
    process.env.STAFF_ALLOWED_EMAILS,
  ]
    .filter(Boolean)
    .join(',')

  const rules = allowed
    .split(',')
    .map((r) => r.trim().toLowerCase())
    .filter(Boolean)

  if (!rules.length) {
    return false
  }

  const cleanEmail = email.trim().toLowerCase()
  return rules.some((rule) => {
    if (rule.startsWith('@')) {
      return cleanEmail.endsWith(rule)
    }
    if (rule.includes('@')) {
      return cleanEmail === rule
    }
    return cleanEmail.endsWith(`@${rule}`)
  })
}

function resolveSafeOrigin(requestUrl: URL): string {
  if (process.env.NODE_ENV !== 'production' || requestUrl.hostname.endsWith('.vercel.app')) {
    return requestUrl.origin
  }
  return SITE_URL
}

function resolveSafeNext(requestedNext: string | null, origin: string): string {
  const candidate = (requestedNext || '/staff').trim()
  if (!candidate.startsWith('/') || candidate.startsWith('//') || candidate.includes('\\')) {
    return '/staff'
  }
  try {
    const allowedOrigin = new URL(origin).origin
    const resolved = new URL(candidate, allowedOrigin)
    if (resolved.origin !== allowedOrigin) {
      return '/staff'
    }
    return `${resolved.pathname}${resolved.search}${resolved.hash}`
  } catch {
    return '/staff'
  }
}

export async function GET(request: Request) {
  const requestUrl = new URL(request.url)
  const origin = resolveSafeOrigin(requestUrl)
  const code = requestUrl.searchParams.get('code')
  const tokenHash = requestUrl.searchParams.get('token_hash')
  const rawType = requestUrl.searchParams.get('type') || 'email'
  const type = (ALLOWED_OTP_TYPES.has(rawType) ? rawType : 'email') as OtpType
  const next = resolveSafeNext(requestUrl.searchParams.get('next'), origin)

  if (code || tokenHash) {
    const supabase = await createClient()
    let authError = null

    if (code) {
      const { error } = await supabase.auth.exchangeCodeForSession(code)
      authError = error
    } else if (tokenHash && type) {
      const { error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type })
      authError = error
    }

    if (!authError) {
      const {
        data: { user },
      } = await supabase.auth.getUser()

      if (!user) {
        return NextResponse.redirect(new URL('/staff?error=oauth_error', origin))
      }

      const { data: profile, error: profileReadError } = await supabase
        .from('staff_profiles')
        .select('role')
        .eq('user_id', user.id)
        .maybeSingle()

      if (profileReadError) {
        await supabase.auth.signOut()
        return NextResponse.redirect(new URL('/staff?error=oauth_error', origin))
      }

      if (!profile) {
        if (!isEmailAuthorizedForStaff(user.email)) {
          await supabase.auth.signOut()
          return NextResponse.redirect(new URL('/staff?error=not_authorized', origin))
        }

        const displayName =
          user.user_metadata?.full_name ||
          user.user_metadata?.name ||
          user.email?.split('@')[0] ||
          'Usuario Staff'

        try {
          const admin = createAdminClient()
          const { error: insertError } = await admin.from('staff_profiles').insert({
            user_id: user.id,
            display_name: displayName,
            role: 'staff',
          })

          if (insertError) {
            await supabase.auth.signOut()
            return NextResponse.redirect(new URL('/staff?error=oauth_error', origin))
          }
        } catch {
          await supabase.auth.signOut()
          return NextResponse.redirect(new URL('/staff?error=oauth_error', origin))
        }
      }

      return NextResponse.redirect(new URL(next, origin))
    }
  }

  return NextResponse.redirect(new URL('/staff?error=oauth_error', origin))
}
