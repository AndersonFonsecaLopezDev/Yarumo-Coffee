import { test, expect } from '@playwright/test'

test.describe('Bloque 3 Parte A - Hotfix sin heurísticas ni opciones inventadas', () => {
  test('muestra solo nota al barista y no inventa selectores de leche o tamaño si el producto no tiene grupos', async ({ page }) => {
    await page.goto('/')

    const firstMedia = page.locator('.item-media').first()
    const hasCards = await firstMedia.isVisible({ timeout: 3000 }).catch(() => false)
    test.skip(!hasCards, 'Requiere al menos un producto visible en la carta para inspeccionar el modal.')

    await firstMedia.click()

    const modalDialog = page.locator('.gallery-modal-card')
    await expect(modalDialog).toBeVisible({ timeout: 5000 })

    // 1. Debe estar presente el campo de nota para el barista
    await expect(page.locator('#gallery-barista-notes')).toBeVisible()

    // 2. Si el ítem no define option_groups en BD, no debe inventar chips heurísticos
    const hasDefinedGroups = (await page.locator('.gallery-option-group').count()) > 0
    if (!hasDefinedGroups) {
      await expect(modalDialog.locator('text=Tipo de leche')).not.toBeVisible()
      await expect(modalDialog.locator('text=Temperatura')).not.toBeVisible()
      await expect(modalDialog.locator('text=Tamaño')).not.toBeVisible()
      await expect(modalDialog.locator('text=Bebida de avena')).not.toBeVisible()
    }
  })
})
