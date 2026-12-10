import { test, expect } from '@playwright/test'

const managerEmail = process.env.E2E_MANAGER_EMAIL
const managerPassword = process.env.E2E_MANAGER_PASSWORD
const ownerTargetId = process.env.E2E_OWNER_USER_ID || '00000000-0000-0000-0000-000000000001'

test.describe('Admin Users: validación de permisos y autenticación en /api/admin/users', () => {
  test('rechaza con 401 una petición PATCH no autenticada', async ({ request, baseURL }) => {
    const response = await request.patch('/api/admin/users', {
      headers: {
        Origin: baseURL || 'http://localhost:3000',
        'Content-Type': 'application/json',
      },
      data: {
        id: ownerTargetId,
        displayName: 'Intento sin sesión',
        role: 'staff',
      },
    })

    expect(response.status()).toBe(401)
  })

  test('no permite a un manager autenticado modificar el perfil o rol de un owner (403)', async ({
    page,
    baseURL,
  }) => {
    test.skip(
      !managerEmail || !managerPassword || !process.env.E2E_OWNER_USER_ID,
      'Define E2E_MANAGER_EMAIL, E2E_MANAGER_PASSWORD y E2E_OWNER_USER_ID para verificar escalamiento de privilegios.',
    )

    await page.goto('/staff')
    await page.locator('#staff-email').fill(managerEmail!)
    await page.locator('#staff-password').fill(managerPassword!)
    await page.locator('.login-submit-button').click()
    await expect(page.locator('[role="tablist"]')).toBeVisible({ timeout: 10000 })

    // Usar el contexto de cookies autenticado del navegador
    const response = await page.request.patch('/api/admin/users', {
      headers: {
        Origin: baseURL || 'http://localhost:3000',
        'Content-Type': 'application/json',
      },
      data: {
        id: ownerTargetId,
        displayName: 'Intento de Hijacking',
        role: 'staff',
      },
    })

    expect(response.status()).toBe(403)
  })
})
