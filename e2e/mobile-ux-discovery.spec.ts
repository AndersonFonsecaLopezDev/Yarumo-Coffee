import { test, expect } from '@playwright/test'

test.describe('Fase 2 - UX/UI Móvil, Descubrimiento Rápido y Placeholders Limpios', () => {
  test('a 360px de ancho no hay scroll horizontal, ni errores de consola, ni texto placeholder repetido', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 360, height: 740 })

    // Sembrar carrito para verificar también el botón flotante de conversión en móvil
    await page.addInitScript(() => {
      localStorage.setItem(
        'yarumo_customer_cart_v2',
        JSON.stringify({
          version: 2,
          savedAt: Date.now(),
          items: [
            {
              id: 'line-mobile-1',
              item: {
                id: 'demo-cappuccino',
                name: 'Cappuccino',
                price_cop: 8000,
                category: 'Bebidas Calientes',
                sort_order: 1,
              },
              quantity: 2,
              notes: '',
              effectivePrice: 8000,
            },
          ],
        }),
      )
    })

    const consoleErrors: string[] = []
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        consoleErrors.push(msg.text())
      }
    })

    await page.goto('/')
    await page.waitForLoadState('domcontentloaded')

    // 1. Sin desbordamiento horizontal en 360px
    const noHorizontalOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth + 1,
    )
    expect(noHorizontalOverflow).toBe(true)

    // 2. El botón flotante del carrito cabe dentro de 360px sin desbordar
    const floatingCart = page.locator('.floating-cart-btn')
    await expect(floatingCart).toBeVisible()
    const cartBox = await floatingCart.boundingBox()
    expect(cartBox).not.toBeNull()
    expect(cartBox!.x).toBeGreaterThanOrEqual(0)
    expect(cartBox!.x + cartBox!.width).toBeLessThanOrEqual(360)

    // 3. Ningún placeholder visual muestra texto repetido ("CAFÉ DE ESPECIALIDAD / YARUMO COFFEE")
    const placeholders = page.locator('.product-brand-placeholder')
    const placeholderCount = await placeholders.count()
    for (let i = 0; i < placeholderCount; i++) {
      const text = ((await placeholders.nth(i).textContent()) || '').trim()
      expect(text).toBe('')
    }

    expect(consoleErrors).toEqual([])
  })

  test('la barra de búsqueda y chips permiten encontrar productos y recuperar búsquedas entre categorías', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/')

    const searchInput = page.locator('.search-input-wrap input[type="search"]')
    await expect(searchInput).toBeVisible()

    // Verificar que el buscador acepta texto y muestra botón de limpiar con área táctil cómoda
    await searchInput.fill('cappuccino')
    const clearBtn = page.locator('.search-clear-btn')
    await expect(clearBtn).toBeVisible()

    const clearBox = await clearBtn.boundingBox()
    expect(clearBox).not.toBeNull()
    expect(clearBox!.width).toBeGreaterThanOrEqual(28)
    expect(clearBox!.height).toBeGreaterThanOrEqual(28)

    await clearBtn.click()
    await expect(searchInput).toHaveValue('')

    // Si hay al menos 2 productos en categorías distintas, probar la recuperación entre categorías
    const categoryTabs = page.locator('.category-tab')
    const tabCount = await categoryTabs.count()
    const cardCount = await page.locator('.item-card').count()
    if (tabCount >= 3 && cardCount >= 2) {
      await expect(page.locator('.catalog-results-bar')).toBeVisible()
      await categoryTabs.nth(1).click()
      await expect(page.locator('.catalog-reset-btn')).toBeVisible()
      await page.locator('.catalog-reset-btn').click()
      await expect(page.locator('#tab-all')).toHaveAttribute('aria-selected', 'true')
    }
  })
})
