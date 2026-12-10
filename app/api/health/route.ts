import { NextResponse } from 'next/server'
import { createPublicClient } from '@/lib/supabase/public'

export async function GET() {
  const timestamp = new Date().toISOString()

  try {
    const supabase = createPublicClient()
    const { error } = await supabase.from('menu_items').select('id').limit(1)

    if (error) {
      console.error('Healthcheck database error:', error.message)
      // No exponemos el mensaje crudo de Postgres/Supabase: solo una etiqueta genérica.
      return NextResponse.json(
        { ok: false, service: 'yarumo-coffee', timestamp, error: 'database_unavailable' },
        { status: 503, headers: { 'Cache-Control': 'no-store' } },
      )
    }

    return NextResponse.json(
      { ok: true, service: 'yarumo-coffee', timestamp },
      { headers: { 'Cache-Control': 'no-store' } },
    )
  } catch (err) {
    console.error('Healthcheck unexpected error:', err)
    return NextResponse.json(
      { ok: false, service: 'yarumo-coffee', timestamp, error: 'database_unavailable' },
      { status: 503, headers: { 'Cache-Control': 'no-store' } },
    )
  }
}
