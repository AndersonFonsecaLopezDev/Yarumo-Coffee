import { test, expect } from '@playwright/test'
import { mockStaffSession } from './helpers/staff-mocks'

test.describe('Fase 1 - Realidad Aumentada ("Ver en tu mesa")', () => {
  test('/api/ar-events valida entradas y responde sin errores 500', async ({ request }) => {
    const invalidRes = await request.post('/api/ar-events', {
      data: {
        menu_item_id: 'not-a-uuid',
        event_type: 'ar_open',
      },
    })
    expect(invalidRes.status()).toBe(400)

    const invalidTypeRes = await request.post('/api/ar-events', {
      data: {
        menu_item_id: '00000000-0000-0000-0000-000000000001',
        event_type: 'invalid_event',
      },
    })
    expect(invalidTypeRes.status()).toBe(400)

    const validRes = await request.post('/api/ar-events', {
      data: {
        menu_item_id: '00000000-0000-0000-0000-000000000001',
        event_type: 'ar_open',
        device_type: 'desktop',
      },
    })
    expect([201, 202, 429]).toContain(validRes.status())
  })

  test('el modelo de prueba /models/cappuccino-demo.glb pesa menos de 3 MB y sirve caché', async ({
    request,
  }) => {
    const res = await request.get('/models/cappuccino-demo.glb')
    expect(res.status()).toBe(200)
    const body = await res.body()
    expect(body.byteLength).toBeGreaterThan(10_000)
    expect(body.byteLength).toBeLessThan(3 * 1024 * 1024)
    expect(res.headers()['cache-control'] || '').toContain('max-age=31536000')
  })

  test('las cabeceras de seguridad habilitan WebXR/cámara propia y workers blob para model-viewer', async ({
    request,
  }) => {
    const res = await request.get('/')
    expect(res.status()).toBe(200)
    const headers = res.headers()
    expect(headers['permissions-policy'] || '').toContain('camera=(self)')
    expect(headers['permissions-policy'] || '').toContain('xr-spatial-tracking=(self)')
    expect(headers['content-security-policy'] || '').toContain("worker-src 'self' blob:")
  })

  test('abre el visor 3D sin desbordar en 360px y muestra fallback amable en escritorio', async ({
    page,
    browserName,
  }, testInfo) => {
    await page.setViewportSize({ width: 360, height: 740 })
    const consoleErrors: string[] = []
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        consoleErrors.push(msg.text())
      }
    })

    await page.goto('/')

    const noHorizontalOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth + 1,
    )
    expect(noHorizontalOverflow).toBe(true)

    const arBtn = page.locator('.item-ar-btn').first()
    const hasArProduct = await arBtn.isVisible({ timeout: 3000 }).catch(() => false)
    test.skip(!hasArProduct, 'Requiere al menos un producto con model_glb_url en el catálogo activo.')

    await arBtn.click()

    const arModal = page.locator('[data-ar-modal="true"]')
    await expect(arModal).toBeVisible({ timeout: 5000 })

    // Verificar tutorial de 1 línea
    await expect(arModal).toContainText('Apunta a tu mesa y mueve el celular para detectar la superficie')

    // Verificar atributos obligatorios en <model-viewer>
    const viewer = arModal.locator('model-viewer')
    await expect(viewer).toBeVisible({ timeout: 8000 })
    await expect(viewer).toHaveAttribute('ar-modes', 'webxr scene-viewer quick-look')
    await expect(viewer).toHaveAttribute('ar-scale', 'fixed')
    await expect(viewer).toHaveAttribute('environment-image', 'neutral')
    await expect(viewer).toHaveAttribute('loading', 'lazy')

    // En escritorio (proyecto chromium), nunca mostrar un botón AR roto; mostrar mensaje amable
    if (testInfo.project.name === 'chromium' && browserName === 'chromium') {
      await expect(arModal.getByTestId('ar-desktop-fallback')).toContainText(
        'Abre esta página desde tu celular para verlo en tu mesa',
      )
      await expect(arModal.locator('#btn-ar-launch-camera')).toHaveCount(0)
    }

    // Cerrar con Escape
    await page.keyboard.press('Escape')
    await expect(arModal).toHaveCount(0)
    expect(consoleErrors).toEqual([])
  })

  test('el panel /staff permite configurar los campos de modelo 3D en un producto', async ({ page }) => {
    await mockStaffSession(page, { role: 'owner' })
    await page.goto('/staff?tab=menu')

    await page.getByLabel(/Correo/i).fill('owner@yarumocoffee.com')
    await page.getByLabel(/Contraseña/i).fill('test-password')
    await page.getByRole('button', { name: /Ingresar/i }).click()

    const arDetails = page.locator('summary', { hasText: /Realidad Aumentada 3D/i })
    await expect(arDetails).toBeVisible({ timeout: 8000 })
    await arDetails.click()

    await expect(page.locator('#menu-model-glb')).toBeVisible()
    await expect(page.locator('#menu-model-usdz')).toBeVisible()
    await expect(page.locator('#menu-model-poster')).toBeVisible()
  })
})
