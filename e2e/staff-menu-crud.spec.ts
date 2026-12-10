import { test, expect } from '@playwright/test'

// Requiere un usuario de prueba con rol `owner` o `manager` en staff_profiles.
// Define sus credenciales en E2E_STAFF_EMAIL / E2E_STAFF_PASSWORD antes de
// correr `npm run test:e2e` (ver README, sección "Pruebas end-to-end").
const email = process.env.E2E_STAFF_EMAIL
const password = process.env.E2E_STAFF_PASSWORD

test.describe('Staff: login y creación de producto', () => {
  test.skip(!email || !password, 'Define E2E_STAFF_EMAIL y E2E_STAFF_PASSWORD (rol owner/manager) para correr este flujo.')

  test('un owner/manager inicia sesión, navega por las pestañas y crea un producto de menú', async ({ page }) => {
    await page.goto('/staff')

    await page.locator('#staff-email').fill(email!)
    await page.locator('#staff-password').fill(password!)
    await page.locator('.login-submit-button').click()

    await expect(page.getByRole('tab', { name: /Actividad/i })).toBeVisible({ timeout: 10000 })
    await expect(page.getByRole('tab', { name: /Categorías/i })).toBeVisible()

    await page.getByRole('tab', { name: /Menú/i }).click()

    const productName = `Producto E2E ${Date.now()}`
    try {
      await page.locator('#menu-name').fill(productName)
      await page.locator('#menu-price').fill('9000')
      await page.getByRole('button', { name: /Crear Producto|Guardar cambios/i }).click()

      await expect(page.getByText(productName)).toBeVisible({ timeout: 10000 })
    } finally {
      // Limpieza del producto creado en la prueba
      const card = page.locator('.card', { hasText: productName }).first()
      if (await card.isVisible({ timeout: 3000 }).catch(() => false)) {
        await card.getByRole('button', { name: 'Eliminar' }).click()
        const confirmBtn = page.locator('.confirm-btn-danger, .confirm-modal-actions .btn-danger')
        if (await confirmBtn.isVisible({ timeout: 3000 }).catch(() => false)) {
          await confirmBtn.click()
        }
      }
    }
  })
})
