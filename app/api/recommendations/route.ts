import { NextRequest, NextResponse } from 'next/server'
import * as Sentry from '@sentry/nextjs'
import { z } from 'zod'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { checkPersistentRateLimit, extractClientIp } from '@/lib/rate-limit'

const RecommendationSchema = z.object({
  name: z
    .string({ message: 'Ingresa tu nombre (mínimo 2 caracteres).' })
    .trim()
    .min(2, 'Ingresa tu nombre (mínimo 2 caracteres).')
    .max(80, 'El nombre no puede superar 80 caracteres.'),
  rating: z
    .union([z.number(), z.string()])
    .transform((v) => Number(v))
    .refine((n) => Number.isInteger(n) && n >= 1 && n <= 5, {
      message: 'Selecciona una calificación entera entre 1 y 5 estrellas.',
    }),
  comment: z
    .string({ message: 'Ingresa tu recomendación o comentario (mínimo 5 caracteres).' })
    .trim()
    .min(5, 'Ingresa tu recomendación o comentario (mínimo 5 caracteres).')
    .max(1000, 'El comentario no puede superar 1000 caracteres.'),
  tableNumber: z
    .union([z.string(), z.number()])
    .optional()
    .nullable()
    .transform((v) => {
      if (v === undefined || v === null) return null
      const clean = String(v).trim()
      return clean ? clean.slice(0, 20) : null
    }),
  website: z.string().optional(),
  honeypot: z.string().optional(),
})

export async function GET() {
  try {
    const supabase = await createClient()
    const { data, error } = await supabase
      .from('recommendations')
      .select('id, name, rating, comment, table_number, created_at')
      .eq('status', 'published')
      .order('created_at', { ascending: false })
      .limit(50)

    if (error) {
      console.error('Error al consultar recomendaciones:', error)
      Sentry.captureException(error)
      return NextResponse.json(
        { error: 'No se pudieron obtener las recomendaciones en este momento.' },
        { status: 500 },
      )
    }

    return NextResponse.json(data || [])
  } catch (error) {
    console.error('Excepción no controlada en GET /api/recommendations:', error)
    Sentry.captureException(error)
    return NextResponse.json(
      { error: 'Error interno del servidor al procesar las recomendaciones.' },
      { status: 500 },
    )
  }
}

export async function POST(request: NextRequest) {
  try {
    let rawBody: unknown
    try {
      rawBody = await request.json()
    } catch {
      return NextResponse.json({ error: 'Cuerpo JSON inválido.' }, { status: 400 })
    }

    if (!rawBody || typeof rawBody !== 'object' || Array.isArray(rawBody)) {
      return NextResponse.json({ error: 'Formato de solicitud inválido.' }, { status: 400 })
    }

    const rawRecord = rawBody as Record<string, unknown>

    // Protección antispam: si un bot llena el campo trampa oculto, descartar silenciosamente
    if (rawRecord.website || rawRecord.honeypot) {
      return NextResponse.json({ success: true, message: 'Recomendación recibida.' }, { status: 200 })
    }

    // Validar entrada antes de consumir cupo del rate limiter
    const parsed = RecommendationSchema.safeParse(rawBody)
    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0]?.message || 'Datos de recomendación inválidos.'
      return NextResponse.json({ error: firstIssue }, { status: 400 })
    }

    const { name, rating, comment, tableNumber } = parsed.data
    const ip = extractClientIp(request.headers)

    // Clave principal por IP únicamente (no manipulable mediante rotación de tableNumber)
    const { allowed, retryAfter } = await checkPersistentRateLimit(ip, tableNumber)
    if (!allowed) {
      const waitSeconds = retryAfter || 60
      return NextResponse.json(
        { error: `Has enviado varias opiniones recientemente. Por favor espera ${waitSeconds} segundos antes de enviar otra.` },
        { status: 429, headers: { 'Retry-After': String(waitSeconds) } },
      )
    }

    const supabase = await createClient()

    // Preferir cliente con permisos de administración en servidor si la clave de servicio está presente
    let dbClient = supabase
    if (process.env.SUPABASE_SERVICE_ROLE_KEY) {
      try {
        dbClient = createAdminClient() as unknown as typeof supabase
      } catch {
        dbClient = supabase
      }
    }

    if (tableNumber) {
      const { data: recentTableRec } = await dbClient
        .from('recommendations')
        .select('id')
        .eq('table_number', tableNumber)
        .gte('created_at', new Date(Date.now() - 45 * 1000).toISOString())
        .limit(1)

      if (recentTableRec && recentTableRec.length > 0) {
        return NextResponse.json(
          { error: 'Ya se registró una opinión reciente para esta mesa. Por favor espera unos segundos.' },
          { status: 429, headers: { 'Retry-After': '45' } },
        )
      }
    }

    // Insertar sin .select().single() para evitar evaluación RLS sobre filas recién creadas en estado 'pending'
    const { error } = await dbClient
      .from('recommendations')
      .insert({
        name,
        rating,
        comment,
        table_number: tableNumber,
        status: 'pending',
      })

    if (error) {
      console.error('Error al insertar recomendación:', error)
      Sentry.captureException(error)
      return NextResponse.json(
        { error: 'No se pudo registrar tu recomendación en este momento. Por favor intenta de nuevo.' },
        { status: 500 },
      )
    }

    return NextResponse.json({ success: true }, { status: 201 })
  } catch (error) {
    console.error('Excepción en POST /api/recommendations:', error)
    Sentry.captureException(error)
    return NextResponse.json(
      { error: 'Error interno del servidor al procesar la recomendación.' },
      { status: 500 },
    )
  }
}
