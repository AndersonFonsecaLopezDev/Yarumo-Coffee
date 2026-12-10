import type { Page } from '@playwright/test'

export type StaffMockOptions = {
  role?: 'owner' | 'manager' | 'staff'
  email?: string
  categories?: Record<string, unknown>[]
  menuItems?: Record<string, unknown>[]
  tables?: Record<string, unknown>[]
  orders?: Record<string, unknown>[]
  serviceRequests?: Record<string, unknown>[]
  promotions?: Record<string, unknown>[]
  recommendations?: Record<string, unknown>[]
  siteSettings?: Record<string, unknown>[]
  dailySales?: Record<string, unknown>
}

const DEFAULT_USER_ID = '00000000-0000-0000-0000-000000000001'

export async function mockStaffSession(page: Page, options: StaffMockOptions = {}) {
  const email = options.email || 'barista@yarumocoffee.com'
  const role = options.role || 'manager'

  await page.route(/.*\/auth\/v1\/token.*/, async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        access_token: 'fake-jwt-token',
        token_type: 'bearer',
        expires_in: 3600,
        refresh_token: 'fake-refresh-token',
        user: { id: DEFAULT_USER_ID, email },
      }),
    })
  })

  await page.route(/.*\/auth\/v1\/user.*/, async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ id: DEFAULT_USER_ID, email }),
    })
  })

  // Fallback for any other REST endpoints
  await page.route(/.*\/rest\/v1\/.*/, async (route) => {
    await route.fulfill({ status: 200, contentType: 'application/json', body: '[]' })
  })

  await page.route(/.*\/rest\/v1\/rpc\/get_my_role.*/, async (route) => {
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(role) })
  })

  await page.route(/.*\/rest\/v1\/rpc\/get_daily_sales.*/, async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(
        options.dailySales ?? {
          date: '2026-12-10',
          total_cop: 0,
          orders_count: 0,
          by_method: {
            cash: { total_cop: 0, count: 0 },
            transfer: { total_cop: 0, count: 0 },
            card: { total_cop: 0, count: 0 },
            unset: { total_cop: 0, count: 0 },
          },
        },
      ),
    })
  })

  await page.route(/.*\/rest\/v1\/rpc\/update_order_payment_method.*/, async (route) => {
    await route.fulfill({ status: 200, contentType: 'application/json', body: 'null' })
  })

  await page.route(/.*\/rest\/v1\/site_settings.*/, async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(
        options.siteSettings ?? [
          { key: 'site_name', value: 'Yarumo Coffee' },
          { key: 'site_logo_url', value: '/yarumo-logo.webp' },
          { key: 'site_cover_url', value: '/yarumo-cover-cafe.webp' },
          { key: 'whatsapp_number', value: '573226508378' },
        ],
      ),
    })
  })

  await page.route(/.*\/rest\/v1\/menu_categories.*/, async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(
        options.categories ?? [
          { id: 'cat-1', name: 'Bebidas Calientes', slug: 'bebidas-calientes', icon: '☕', sort_order: 1, active: true },
        ],
      ),
    })
  })

  await page.route(/.*\/rest\/v1\/menu_items.*/, async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(options.menuItems ?? []),
    })
  })

  await page.route(/.*\/rest\/v1\/cafe_tables.*/, async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(
        options.tables ?? [{ id: 'tbl-1', label: '1', public_token: 'tbl-tok-1', active: true }],
      ),
    })
  })

  await page.route(/.*\/rest\/v1\/service_requests.*/, async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(options.serviceRequests ?? []),
    })
  })

  await page.route(/.*\/rest\/v1\/order_requests.*/, async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(options.orders ?? []),
    })
  })

  await page.route(/.*\/rest\/v1\/promotions.*/, async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(options.promotions ?? []),
    })
  })

  await page.route(/.*\/rest\/v1\/recommendations.*/, async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(options.recommendations ?? []),
    })
  })
}

export async function loginStaffIfNeeded(page: Page, email = 'barista@yarumocoffee.com', password = 'password12345') {
  const emailInput = page.locator('#staff-email, input[type="email"]').first()
  if (await emailInput.isVisible({ timeout: 2500 }).catch(() => false)) {
    await emailInput.fill(email)
    await page.locator('#staff-password, input[type="password"]').first().fill(password)
    await page.locator('.login-submit-button, button[type="submit"]').first().click()
    await page.locator('.staff-tabs-container, [role="tablist"]').first().waitFor({ state: 'visible', timeout: 10000 })
  }
}
