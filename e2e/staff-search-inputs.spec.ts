import { test, expect } from '@playwright/test'
import { loginStaffIfNeeded, mockStaffSession } from './helpers/staff-mocks'

const viewports = [
  { name: 'mobile', width: 360, height: 740 },
  { name: 'tablet', width: 768, height: 1024 },
  { name: 'desktop', width: 1280, height: 800 },
]

test.describe('Bloque 2 - Lupa y padding en buscadores de staff', () => {
  test.beforeEach(async ({ page }) => {
    await mockStaffSession(page, {
      menuItems: [
        {
          id: 'item-1',
          category_id: 'cat-1',
          category: 'Bebidas Calientes',
          name: 'Cappuccino Yarumo',
          description: 'Café con leche',
          price_cop: 7500,
          available: true,
          image_url: null,
          sort_order: 1,
        },
      ],
    })
  })

  for (const vp of viewports) {
    for (const theme of ['light', 'dark'] as const) {
      test(`verifica padding-left >= 36px y que el icono no tape el texto en ${vp.name} (${theme})`, async ({ page }) => {
        await page.setViewportSize({ width: vp.width, height: vp.height })

        // Configurar tema real usando la clave usada por ThemeToggle
        await page.addInitScript((th) => {
          localStorage.setItem('yarumo-theme', th)
          document.documentElement.setAttribute('data-theme', th)
        }, theme)

        await page.goto('/staff?tab=activity')
        await loginStaffIfNeeded(page)

        // 1. Validar #activity-search-input
        const activityInput = page.locator('#activity-search-input')
        await expect(activityInput).toBeVisible()
        const actPadLeft = await activityInput.evaluate((el) => parseFloat(window.getComputedStyle(el).paddingLeft))
        expect(actPadLeft).toBeGreaterThanOrEqual(36)

        const actIcon = page.locator('.filter-search-icon').first()
        const actIconBox = await actIcon.boundingBox()
        const actInputBox = await activityInput.boundingBox()
        expect(actIconBox).not.toBeNull()
        expect(actInputBox).not.toBeNull()
        if (actIconBox && actInputBox) {
          // El borde derecho del icono debe ser menor o igual al inicio del contenido del input (inputBox.x + paddingLeft)
          expect(actIconBox.x + actIconBox.width).toBeLessThanOrEqual(actInputBox.x + actPadLeft)
        }

        // 2. Abrir comanda manual para validar .manual-search-input
        const manualOrderBtn = page.locator('.btn-manual-order-primary')
        if (await manualOrderBtn.isVisible()) {
          await manualOrderBtn.click()
          const manualInput = page.locator('.manual-search-input')
          await expect(manualInput).toBeVisible()
          const manualPadLeft = await manualInput.evaluate((el) => parseFloat(window.getComputedStyle(el).paddingLeft))
          expect(manualPadLeft).toBeGreaterThanOrEqual(36)

          const manualIcon = page.locator('.manual-search-icon')
          const manualIconBox = await manualIcon.boundingBox()
          const manualInputBox = await manualInput.boundingBox()
          expect(manualIconBox).not.toBeNull()
          expect(manualInputBox).not.toBeNull()
          if (manualIconBox && manualInputBox) {
            expect(manualIconBox.x + manualIconBox.width).toBeLessThanOrEqual(manualInputBox.x + manualPadLeft)
          }

          // Cerrar modal de comanda manual
          await page.locator('.cart-modal-close').click()
        }

        // 3. Validar #menu-search-input en la pestaña de menú
        await page.locator('button[data-tab="menu"]').click()
        const menuInput = page.locator('#menu-search-input')
        await expect(menuInput).toBeVisible()
        const menuPadLeft = await menuInput.evaluate((el) => parseFloat(window.getComputedStyle(el).paddingLeft))
        expect(menuPadLeft).toBeGreaterThanOrEqual(36)

        const menuIcon = page.locator('.filter-search-icon').first()
        const menuIconBox = await menuIcon.boundingBox()
        const menuInputBox = await menuInput.boundingBox()
        expect(menuIconBox).not.toBeNull()
        expect(menuInputBox).not.toBeNull()
        if (menuIconBox && menuInputBox) {
          expect(menuIconBox.x + menuIconBox.width).toBeLessThanOrEqual(menuInputBox.x + menuPadLeft)
        }
      })
    }
  }
})
