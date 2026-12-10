import { test, expect } from '@playwright/test'
import { createClient } from '@supabase/supabase-js'

const hasLiveSupabase = Boolean(
  process.env.NEXT_PUBLIC_SUPABASE_URL &&
    !process.env.NEXT_PUBLIC_SUPABASE_URL.includes('placeholder') &&
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
)

test.describe('Bloque 7 - Seguridad, endurecimiento de RLS y API admin', () => {
  test('un INSERT directo con anon en recommendations es rechazado por RLS', async () => {
    test.skip(!hasLiveSupabase, 'Requiere una instancia de Supabase alcanzable en NEXT_PUBLIC_SUPABASE_URL.')

    const anonClient = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    )
    const { error } = await anonClient.from('recommendations').insert({
      name: 'Attacker Test',
      rating: 5,
      comment: 'Intento de publicar reseña sin moderación',
      status: 'published',
    })

    // Debe fallar con error de RLS (código 42501 o violación de política)
    expect(error).not.toBeNull()
    expect(error?.message).toMatch(/violates row-level security|permission denied|policy/i)
  })

  test('/api/recommendations valida entradas, responde correctamente y la página /recomendaciones carga', async ({
    page,
    request,
  }) => {
    // Validación estricta de entrada: datos incompletos deben responder 400 sin consultar DB
    const invalidRes = await request.post('/api/recommendations', {
      data: {
        name: '',
        rating: 5,
        comment: 'Opinión de prueba',
      },
    })
    expect(invalidRes.status()).toBe(400)

    // Si hay Supabase real, verificar persistencia 201 (o 429 por rate limit) — nunca aceptar 500 como válido
    if (hasLiveSupabase) {
      const res = await request.post('/api/recommendations', {
        data: {
          name: 'Cliente E2E Test',
          rating: 5,
          comment: 'Excelente experiencia de café y atención',
          tableNumber: '99',
        },
      })
      expect([201, 429]).toContain(res.status())
    }

    // Visitar la página pública de recomendaciones
    await page.goto('/recomendaciones')
    await expect(page.locator('h1')).toBeVisible()

    // El formulario de recomendación debe estar visible y listo
    const commentInput = page.locator('textarea')
    await expect(commentInput).toBeVisible()
  })

  test('intento de inyección mediante honeypot en /api/recommendations se descarta silenciosamente', async ({
    request,
  }) => {
    const res = await request.post('/api/recommendations', {
      data: {
        name: 'Bot Spam',
        rating: 5,
        comment: 'Compre productos milagrosos aqui',
        website: 'http://spam-link.com',
      },
    })

    // El honeypot responde 200 silencioso sin procesar
    expect(res.status()).toBe(200)
    const json = await res.json()
    expect(json.success).toBe(true)
  })
})
