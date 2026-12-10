import { type NextRequest, NextResponse } from 'next/server'
import { createServerClient } from '@supabase/ssr'

export async function middleware(request: NextRequest) {
  const { pathname, searchParams } = request.nextUrl

  // Si la petición llega a la raíz con errores de autenticación de Supabase, redirigir al panel de staff
  if (
    pathname === '/' &&
    (searchParams.has('error_code') ||
      (searchParams.has('error') && searchParams.has('error_description')))
  ) {
    const staffUrl = new URL('/staff', request.url)
    staffUrl.search = request.nextUrl.search
    return NextResponse.redirect(staffUrl)
  }

  // Si la petición llega a la raíz con código o token de autenticación por correo (PKCE, enlace mágico o confirmación),
  // redirigir al callback de autenticación (sin interferir con parámetros ?mesa=)
  if (
    pathname === '/' &&
    !searchParams.has('mesa') &&
    (searchParams.has('code') || searchParams.has('token_hash'))
  ) {
    const callbackUrl = new URL('/auth/callback', request.url)
    callbackUrl.search = request.nextUrl.search
    if (!callbackUrl.searchParams.has('next')) {
      callbackUrl.searchParams.set('next', '/staff')
    }
    return NextResponse.redirect(callbackUrl)
  }

  let response = NextResponse.next({ request })

  const needsSessionRefresh =
    pathname.startsWith('/staff') || pathname.startsWith('/api/admin')

  if (
    needsSessionRefresh &&
    process.env.NEXT_PUBLIC_SUPABASE_URL &&
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  ) {
    const supabase = createServerClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
      {
        cookies: {
          getAll: () => request.cookies.getAll(),
          setAll: (cookiesToSet) => {
            cookiesToSet.forEach(({ name, value }) => {
              request.cookies.set(name, value)
            })
            response = NextResponse.next({ request })
            cookiesToSet.forEach(({ name, value, options }) => {
              response.cookies.set(name, value, options)
            })
          },
        },
      },
    )

    try {
      await supabase.auth.getUser()
    } catch {
      // Degradar con gracia si Supabase Auth no responde; la página o el API manejarán el estado sin 500 global
    }
  }

  // The page renders the login form when there is no session. Database RLS remains the authority.
  return response
}

export const config = { matcher: ['/', '/staff/:path*', '/api/admin/:path*'] }
