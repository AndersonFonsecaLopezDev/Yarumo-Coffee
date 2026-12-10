import { test, expect } from '@playwright/test'
import { loginStaffIfNeeded, mockStaffSession } from './helpers/staff-mocks'

const VIEWPORTS = [
  { name: 'mobile-360', width: 360, height: 800 },
  { name: 'tablet-768', width: 768, height: 1024 },
  { name: 'desktop-1280', width: 1280, height: 900 },
]

test.describe('Ajustes y Personalización: alineación de tarjetas, botones al pie e input de archivo', () => {
  test.beforeEach(async ({ page }) => {
    await mockStaffSession(page, { role: 'owner' })
  })

  for (const vp of VIEWPORTS) {
    test(`valida altura homogénea, alineación de acciones y texto completo de archivo en ${vp.name}`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: vp.width, height: vp.height })
      await page.goto('/staff?tab=settings')
      await loginStaffIfNeeded(page)

      const settingsTab = page.locator('button[data-tab="settings"]')
      if (await settingsTab.isVisible()) {
        await settingsTab.click()
      }

      const cards = page.locator('.settings-card')
      await expect(cards.first()).toBeVisible({ timeout: 10000 })
      const cardCount = await cards.count()
      expect(cardCount).toBeGreaterThanOrEqual(3)

      // 1. En cada fila del grid, las tarjetas que comparten Y superior deben tener la misma altura
      const cardBoxes = await cards.evaluateAll((els) =>
        els.map((el) => {
          const r = el.getBoundingClientRect()
          return { top: Math.round(r.top), height: Math.round(r.height) }
        }),
      )
      const rows = new Map<number, number[]>()
      for (const box of cardBoxes) {
        const key = Array.from(rows.keys()).find((k) => Math.abs(k - box.top) <= 4) ?? box.top
        rows.set(key, [...(rows.get(key) || []), box.height])
      }
      for (const heights of rows.values()) {
        if (heights.length > 1) {
          const maxH = Math.max(...heights)
          const minH = Math.min(...heights)
          expect(maxH - minH).toBeLessThanOrEqual(2)
        }
      }

      // 2. Botones primarios y secundarios alineados en el pie de cada tarjeta
      const actionGroups = page.locator('.settings-card-actions')
      const groupCount = await actionGroups.count()
      expect(groupCount).toBeGreaterThanOrEqual(3)

      for (let i = 0; i < groupCount; i++) {
        const buttons = actionGroups.nth(i).locator('button')
        const btnCount = await buttons.count()
        if (btnCount >= 2) {
          const b0 = await buttons.nth(0).boundingBox()
          const b1 = await buttons.nth(1).boundingBox()
          expect(b0).not.toBeNull()
          expect(b1).not.toBeNull()
          if (b0 && b1) {
            if (vp.width <= 480) {
              // En móvil: apilados al 100% de ancho
              expect(b1.y).toBeGreaterThan(b0.y)
              expect(Math.abs(b0.width - b1.width)).toBeLessThanOrEqual(4)
            } else {
              // En tablet/escritorio: lado a lado en la misma línea horizontal
              expect(Math.abs(b0.y - b1.y)).toBeLessThanOrEqual(3)
              expect(Math.abs(b0.height - b1.height)).toBeLessThanOrEqual(3)
            }
          }
        }
      }

      // 3. Texto "Ningún archivo seleccionado" completo, sin truncamiento con puntos suspensivos
      const fileNames = page.locator('.settings-file-name')
      const fileCount = await fileNames.count()
      expect(fileCount).toBeGreaterThanOrEqual(1)
      for (let i = 0; i < fileCount; i++) {
        const el = fileNames.nth(i)
        await expect(el).toContainText('Ningún archivo seleccionado')
        const metrics = await el.evaluate((node) => {
          const style = window.getComputedStyle(node)
          return {
            textOverflow: style.textOverflow,
            overflowX: style.overflowX,
            scrollWidth: node.scrollWidth,
            clientWidth: node.clientWidth,
          }
        })
        expect(metrics.textOverflow).not.toBe('ellipsis')
        expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.clientWidth + 2)
      }
    })
  }
})
