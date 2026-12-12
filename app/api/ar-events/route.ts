import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { checkPersistentRateLimit, extractClientIp } from '@/lib/rate-limit'

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

const ArEventSchema = z.object({
  menu_item_id: z.string().regex(UUID_RE, 'ID de producto inválido.'),
  event_type: z.enum(['ar_open', 'ar_launch']),
  device_type: z.enum(['ios', 'android', 'desktop', 'mobile', 'unknown']).optional().default('unknown'),
  ar_mode: z.string().trim().max(40).optional().nullable(),
})

export async function POST(request: NextRequest) {
  try {
    let rawBody: unknown
    try {
      rawBody = await request.json()
    } catch {
      return NextResponse.json({ error: 'Cuerpo JSON inválido.' }, { status: 400 })
    }

    const parsed = ArEventSchema.safeParse(rawBody)
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Evento AR inválido.' },
        { status: 400 },
      )
    }

    const ip = extractClientIp(request.headers)
    const { allowed, retryAfter } = await checkPersistentRateLimit(`ar:${ip}`, null, {
      prefix: 'rate_limit:ar',
      windowSeconds: 60,
      maxRequests: 40,
      policy: 'fail-open',
    })

    if (!allowed) {
      return NextResponse.json(
        { error: 'Demasiados eventos registrados. Intenta nuevamente en unos segundos.' },
        { status: 429, headers: { 'Retry-After': String(retryAfter || 60) } },
      )
    }

    const isPlaceholder =
      !process.env.NEXT_PUBLIC_SUPABASE_URL ||
      process.env.NEXT_PUBLIC_SUPABASE_URL.includes('placeholder')

    if (isPlaceholder) {
      return NextResponse.json({ success: true, skipped: true }, { status: 202 })
    }

    const { menu_item_id, event_type, device_type, ar_mode } = parsed.data

    if (process.env.SUPABASE_SERVICE_ROLE_KEY) {
      try {
        const admin = createAdminClient()
        const { error } = await admin.from('ar_analytics_events').insert({
          menu_item_id,
          event_type,
          device_type,
          ar_mode: ar_mode || null,
        })
        if (!error) {
          return NextResponse.json({ success: true }, { status: 201 })
        }
      } catch {
        // Degradar a RPC pública validada
      }
    }

    const supabase = await createClient()
    const { error } = await supabase.rpc('log_ar_event', {
      p_menu_item_id: menu_item_id,
      p_event_type: event_type,
      p_device_type: device_type,
      p_ar_mode: ar_mode || null,
    })

    if (error) {
      return NextResponse.json({ success: false }, { status: 202 })
    }

    return NextResponse.json({ success: true }, { status: 201 })
  } catch {
    return NextResponse.json({ error: 'Error al registrar evento AR.' }, { status: 500 })
  }
}
