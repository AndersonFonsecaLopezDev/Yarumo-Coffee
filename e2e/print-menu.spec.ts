import { test, expect } from '@playwright/test'
import { loginStaffIfNeeded, mockStaffSession } from './helpers/staff-mocks'

const staffEmail = process.env.E2E_STAFF_EMAIL
const staffPassword = process.env.E2E_STAFF_PASSWORD

test.describe('Impresión de Carta de Menú (/staff)', () => {
  test('abre el modal de impresión en #print-root y en media print solo muestra la carta sin controles ni sidebar', async ({ page }) => {
    // Si no hay credenciales reales, interceptamos las llamadas a Supabase para permitir testeo determinista en CI
    if (!staffEmail || !staffPassword) {
      await mockStaffSession(page, {
        categories: [
          { id: 'cat-1', name: 'Bebidas Calientes', slug: 'bebidas-calientes', icon: '☕', sort_order: 1, active: true },
          { id: 'cat-2', name: 'Bebidas Frías', slug: 'bebidas-frias', icon: '🧊', sort_order: 2, active: true },
        ],
        menuItems: [
          {
            id: 'item-1',
            name: 'Espresso Yarumo',
            price_cop: 5500,
            category: 'Bebidas Calientes',
            category_id: 'cat-1',
            description: 'Notas a panela y frutos rojos del Quindío',
            available: true,
            sort_order: 1,
          },
          {
            id: 'item-2',
            name: 'Cold Brew Naranjal',
            price_cop: 8900,
            category: 'Bebidas Frías',
            category_id: 'cat-2',
            description: 'Extracción en frío durante 18 horas',
            available: true,
            sort_order: 2,
          },
        ],
      })
    }

    await page.goto('/staff?tab=menu')
    await loginStaffIfNeeded(page, staffEmail || 'barista@yarumocoffee.com', staffPassword || 'password12345')

    // Ir a pestaña Menú si no está seleccionada
    const menuTabButton = page.locator('button[data-tab="menu"]')
    if (await menuTabButton.isVisible({ timeout: 5000 }).catch(() => false)) {
      await menuTabButton.click()
    }

    // Abrir modal de imprimir
    const printButton = page.locator('#btn-open-print-menu')
    await expect(printButton).toBeVisible()
    await printButton.click()

    // Verificar que el modal se renderizó dentro del portal #print-root
    const printRoot = page.locator('#print-root')
    await expect(printRoot).toBeAttached()

    const printableMenu = printRoot.locator('#printable-menu')
    await expect(printableMenu).toBeVisible()
    await expect(printableMenu).toContainText('YARUMO COFFEE')
    await expect(printableMenu).toContainText('CAFÉ ESPECIAL DE ORIGEN')

    // Verificar controles del modal antes de imprimir
    const triggerPrintBtn = page.locator('#btn-trigger-print')
    await expect(triggerPrintBtn).toBeVisible()
    await expect(page.locator('#btn-download-pdf')).toBeVisible()

    // Emular modo de medios "print" (como hace el navegador al abrir la vista de impresión)
    await page.emulateMedia({ media: 'print' })

    // Verificar que la carta sigue visible dentro de #print-root
    await expect(printableMenu).toBeVisible()

    // Verificar que los elementos reales de la UI del panel están ocultos por CSS en @media print
    await expect(page.locator('.staff-head')).toBeHidden()
    await expect(page.locator('.staff-tabs-container')).toBeHidden()
    await expect(page.locator('.print-modal-toolbar')).toBeHidden()
    await expect(triggerPrintBtn).toBeHidden()

    // Restaurar medio a pantalla
    await page.emulateMedia({ media: 'screen' })

    // Cerrar el modal
    await page.locator('#btn-close-print-modal').click()
    await expect(printableMenu).toBeHidden()
  })
})
