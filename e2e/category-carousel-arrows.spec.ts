import { test, expect } from '@playwright/test'

test.describe('Carrusel de categorías en Nuestra Carta: centrado de flechas < y >', () => {
  test('las flechas quedan centradas vertical y horizontalmente y no tapan la primera ni última píldora', async ({
    page,
  }) => {
    // Viewport estrecho/intermedio para garantizar overflow horizontal en las píldoras de categorías
    await page.setViewportSize({ width: 420, height: 840 })
    await page.goto('/')

    const container = page.locator('.category-scroll-container')
    await expect(container).toBeVisible()

    // Comprobar si hay suficientes categorías para activar el carrusel con overflow
    const rightBtn = page.locator('.category-scroll-right')
    const hasOverflow = await rightBtn.isVisible({ timeout: 2500 }).catch(() => false)
    test.skip(!hasOverflow, 'La carta actual no desborda horizontalmente las categorías en 420px.')

    const containerBox = await container.boundingBox()
    const rightBox = await rightBtn.boundingBox()
    expect(containerBox).not.toBeNull()
    expect(rightBox).not.toBeNull()

    if (containerBox && rightBox) {
      // 1. Centrado vertical del botón respecto al contenedor del carrusel
      const containerCenterY = containerBox.y + containerBox.height / 2
      const btnCenterY = rightBox.y + rightBox.height / 2
      expect(Math.abs(btnCenterY - containerCenterY)).toBeLessThanOrEqual(4)

      // 2. Centrado del icono SVG dentro del botón circular
      const svgBox = await rightBtn.locator('svg').boundingBox()
      expect(svgBox).not.toBeNull()
      if (svgBox) {
        const svgCenterX = svgBox.x + svgBox.width / 2
        const svgCenterY = svgBox.y + svgBox.height / 2
        const btnCenterX = rightBox.x + rightBox.width / 2
        expect(Math.abs(svgCenterX - btnCenterX)).toBeLessThanOrEqual(2)
        expect(Math.abs(svgCenterY - btnCenterY)).toBeLessThanOrEqual(2)
      }
    }

    // 3. La primera píldora no queda cubierta cuando estamos al inicio
    const firstPill = page.locator('.category-tab').first()
    const firstPillBox = await firstPill.boundingBox()
    expect(firstPillBox).not.toBeNull()
    if (firstPillBox && containerBox) {
      expect(firstPillBox.x).toBeGreaterThanOrEqual(containerBox.x - 1)
    }

    // 4. Desplazar hacia la derecha -> aparece botón izquierdo centrado verticalmente
    await rightBtn.click()
    const leftBtn = page.locator('.category-scroll-left')
    await expect(leftBtn).toBeVisible()

    const leftBox = await leftBtn.boundingBox()
    expect(leftBox).not.toBeNull()
    if (containerBox && leftBox) {
      const containerCenterY = containerBox.y + containerBox.height / 2
      const leftCenterY = leftBox.y + leftBox.height / 2
      expect(Math.abs(leftCenterY - containerCenterY)).toBeLessThanOrEqual(4)
    }
  })
})
