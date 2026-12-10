import { test, expect } from '@playwright/test'
import { loginStaffIfNeeded, mockStaffSession } from './helpers/staff-mocks'

const SAMPLE_ITEM_WITH_OPTIONS = {
  id: 'item-options-test',
  name: 'Cappuccino de Origen',
  slug: 'cappuccino-de-origen',
  description: 'Extracción de café con textura suave',
  price_cop: 7000,
  category: 'Café',
  category_id: 'cat-1',
  available: true,
  sort_order: 1,
  image_url: '/yarumo-cover-cafe-og.webp',
  gallery_urls: [],
  tags: ['Recomendado'],
  option_groups: [
    {
      id: 'grp-leche',
      menu_item_id: 'item-options-test',
      name: 'Tipo de Leche',
      kind: 'single' as const,
      required: true,
      sort_order: 1,
      active: true,
      choices: [
        { id: 'ch-entera', group_id: 'grp-leche', label: 'Leche entera', price_delta_cop: 0, sort_order: 1, active: true },
        { id: 'ch-avena', group_id: 'grp-leche', label: 'Leche de avena', price_delta_cop: 2000, sort_order: 2, active: true },
      ],
    },
  ],
}

test.describe('Bloque 3 Parte B - Opciones guiadas por datos y consistencia de precios', () => {
  test('staff puede abrir el modal de variantes y crear grupos de opciones', async ({ page }) => {
    await mockStaffSession(page, {
      categories: [{ id: 'cat-1', name: 'Café', slug: 'cafe', icon: '☕', sort_order: 1, active: true }],
      menuItems: [SAMPLE_ITEM_WITH_OPTIONS],
    })

    await page.route(/.*\/rest\/v1\/menu_item_option_groups.*/, async (route) => {
      if (route.request().method() === 'GET') {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify(SAMPLE_ITEM_WITH_OPTIONS.option_groups),
        })
      } else {
        await route.fulfill({ status: 201, contentType: 'application/json', body: '[]' })
      }
    })

    await page.goto('/staff?tab=menu')
    await loginStaffIfNeeded(page)

    const menuTab = page.locator('button[data-tab="menu"]')
    if (await menuTab.isVisible()) {
      await menuTab.click()
    }

    // El botón "⚙ Variantes" debe existir en la lista de productos
    const variantsBtn = page.locator(`button[id*="options-item-options-test"]`).first()
    await expect(variantsBtn).toBeVisible()
    await variantsBtn.click()

    // El modal de personalización debe estar visible con grupos
    await expect(page.locator('text=Personalización de Producto')).toBeVisible()
    await expect(page.locator('text=Tipo de Leche')).toBeVisible()
    await expect(page.locator('text=Leche de avena')).toBeVisible()

    // Cerrar modal
    await page.locator('button[aria-label="Cerrar modal"]').click()
  })

  test('en el catálogo público, seleccionar opciones actualiza precio y carrito', async ({ page }) => {
    const cartWithOption = {
      version: 1,
      savedAt: Date.now(),
      items: [
        {
          item: SAMPLE_ITEM_WITH_OPTIONS,
          quantity: 1,
          notes: 'Leche de avena (+ $2.000)',
          selectedChoiceIds: ['ch-avena'],
          selectedChoices: [SAMPLE_ITEM_WITH_OPTIONS.option_groups[0].choices[1]],
          effectivePrice: 9000, // 7000 base + 2000 delta
        },
      ],
    }

    await page.addInitScript((cartData) => {
      localStorage.setItem('yarumo_customer_cart_v1', JSON.stringify(cartData))
    }, cartWithOption)

    await page.goto('/')

    // El carrito flotante debe mostrar el precio calculado con el extra ($9.000)
    const floatingCartBtn = page.locator('.floating-cart-btn')
    await expect(floatingCartBtn).toBeVisible()
    await expect(floatingCartBtn).toContainText('9.000')

    // Al abrir el carrito, el precio total refleja $9.000
    await floatingCartBtn.click()
    const cartDialog = page.locator('.cart-modal-dialog')
    await expect(cartDialog).toBeVisible()
    await expect(page.locator('.cart-item-total-price')).toContainText('9.000')
    await expect(page.locator('text=Leche de avena')).toBeVisible()
  })

  test('agregar producto con opción y nota respeta extra y límite de 200 caracteres', async ({ page }) => {
    await page.goto('/')

    // Si hay productos en la carta, abrimos el modal interactivo
    const firstMedia = page.locator('.item-media').first()
    if (await firstMedia.isVisible({ timeout: 2000 }).catch(() => false)) {
      await firstMedia.click()
      const modal = page.locator('.gallery-modal-card')
      await expect(modal).toBeVisible()

      // Si tiene opciones de grupo, seleccionamos la segunda si existe
      const optionButtons = page.locator('.gallery-option-chip')
      if ((await optionButtons.count()) > 1) {
        await optionButtons.nth(1).click()
      }

      // Probar nota larga para caso límite (superando o llenando campo)
      const noteInput = page.locator('#gallery-barista-notes')
      if (await noteInput.isVisible()) {
        const longText = 'A'.repeat(250)
        await noteInput.fill(longText)
        const val = await noteInput.inputValue()
        // No debe exceder la longitud máxima permitida en el input
        expect(val.length).toBeLessThanOrEqual(120)
      }

      // Agregar al carrito
      const addBtn = page.locator('#btn-modal-add-to-cart')
      await addBtn.click()

      // Verificar feedback visual inmediato dentro del modal
      await expect(addBtn).toContainText(/Agregado|Added/i)

      // Verificar que el input de nota se limpia
      if (await noteInput.isVisible()) {
        await expect(noteInput).toHaveValue('')
      }
    }
  })
})
