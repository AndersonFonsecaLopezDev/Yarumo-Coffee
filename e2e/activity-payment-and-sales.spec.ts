import { test, expect } from '@playwright/test'
import { loginStaffIfNeeded, mockStaffSession } from './helpers/staff-mocks'

const TODAY_ISO = new Date().toISOString()

const SAMPLE_ORDERS = [
  {
    id: 'ord-delivered-cash',
    order_code: 'YAR-101',
    table_id: 'tbl-1',
    table_label: '1',
    status: 'delivered',
    payment_method: 'cash',
    paid_at: TODAY_ISO,
    notes: 'Sin servilletas',
    created_at: TODAY_ISO,
    items: [
      {
        id: 'oi-1',
        menu_item_id: 'item-1',
        item_name_snapshot: 'Cappuccino Yarumo',
        price_cop_snapshot: 9000,
        quantity: 2,
        item_notes: 'Leche de avena',
      },
    ],
  },
  {
    id: 'ord-ready-pending-pay',
    order_code: 'YAR-102',
    table_id: 'tbl-2',
    table_label: '2',
    status: 'ready',
    payment_method: null,
    paid_at: null,
    notes: '',
    created_at: TODAY_ISO,
    items: [
      {
        id: 'oi-2',
        menu_item_id: 'item-2',
        item_name_snapshot: 'Cold Brew Naranjal',
        price_cop_snapshot: 12000,
        quantity: 1,
        item_notes: 'Poco hielo',
      },
    ],
  },
]

const SAMPLE_DAILY_SALES = {
  date: TODAY_ISO.slice(0, 10),
  total_cop: 18000,
  orders_count: 1,
  by_method: {
    cash: { total_cop: 18000, count: 1 },
    transfer: { total_cop: 0, count: 0 },
    card: { total_cop: 0, count: 0 },
    unset: { total_cop: 0, count: 0 },
  },
}

test.describe('Actividad: Métodos de pago por comanda y Resumen de Ventas Diarias', () => {
  test('muestra KPIs de ventas diarias, bloquea fechas futuras, permite filtrar por método y abrir vista de impresión', async ({
    page,
  }) => {
    await mockStaffSession(page, {
      orders: SAMPLE_ORDERS,
      dailySales: SAMPLE_DAILY_SALES,
    })

    await page.goto('/staff?tab=activity')
    await loginStaffIfNeeded(page)

    // 1. Verificar tarjetas KPI del resumen de ventas diarias
    await expect(page.getByTestId('kpi-total-sales')).toContainText('18.000')
    await expect(page.getByTestId('kpi-cash-sales')).toContainText('18.000')
    await expect(page.getByTestId('kpi-transfer-sales')).toContainText('$0')

    // 2. El selector de fecha debe tener atributo max (no permite futuras)
    const dateInput = page.locator('#daily-sales-date')
    await expect(dateInput).toBeVisible()
    const maxDate = await dateInput.getAttribute('max')
    expect(maxDate).toMatch(/^\d{4}-\d{2}-\d{2}$/)

    // 3. Notas por producto visibles en la comanda (A-22)
    await expect(page.getByText('Leche de avena')).toBeVisible()

    // 4. Filtro por método de pago
    const paymentSelect = page.locator('select[aria-label="Filtrar por método de pago"]')
    await expect(paymentSelect).toBeVisible()
    await paymentSelect.selectOption('cash')
    await expect(page.getByText('YAR-101')).toBeVisible()
    await expect(page.getByText('YAR-102')).toHaveCount(0)

    await paymentSelect.selectOption('all')
    await expect(page.getByText('YAR-102')).toBeVisible()

    // 5. Vista de impresión en #print-root y exportación CSV visible
    await expect(page.locator('#btn-export-daily-sales-csv')).toBeVisible()
    await page.locator('#btn-print-daily-sales').click()
    const printRoot = page.locator('#print-root')
    await expect(printRoot).toBeAttached()
    await expect(printRoot).toContainText('Reporte de Ventas Diarias')
    await page.keyboard.press('Escape')
  })

  test('permite registrar método de pago al marcar como entregada y editarlo inline con rollback si falla', async ({
    page,
  }) => {
    let failPaymentUpdate = false
    const paymentPayloads: Array<Record<string, unknown>> = []

    await mockStaffSession(page, {
      orders: SAMPLE_ORDERS,
      dailySales: SAMPLE_DAILY_SALES,
    })

    await page.route(/.*\/rest\/v1\/rpc\/update_order_payment_method.*/, async (route) => {
      const json = route.request().postDataJSON()
      if (json && typeof json === 'object') {
        paymentPayloads.push(json as Record<string, unknown>)
      }
      if (failPaymentUpdate) {
        await route.fulfill({
          status: 500,
          contentType: 'application/json',
          body: JSON.stringify({ message: 'Simulated payment error' }),
        })
        return
      }
      await route.fulfill({ status: 200, contentType: 'application/json', body: 'null' })
    })

    await page.goto('/staff?tab=activity')
    await loginStaffIfNeeded(page)

    // 1. Cambiar método de pago inline de Efectivo a Tarjeta en YAR-101
    const orderCard = page.locator('.activity-card', { hasText: 'YAR-101' }).first()
    await expect(orderCard).toBeVisible()
    await orderCard.getByRole('button', { name: /Tarjeta/i }).click()
    await expect(orderCard.getByTestId('payment-method-badge')).toHaveText('Tarjeta')
    expect(paymentPayloads.at(-1)?.p_payment_method).toBe('card')

    // 2. Simular fallo de red/servidor -> rollback al valor previo + mensaje de error
    failPaymentUpdate = true
    await orderCard.getByRole('button', { name: /Transferencia/i }).click()
    await expect(page.locator('[role="alert"]')).toBeVisible()
    await expect(orderCard.getByTestId('payment-method-badge')).toHaveText('Tarjeta')

    // 3. Al marcar comanda lista como entregada, abre modal de selección de método de pago
    failPaymentUpdate = false
    const readyCard = page.locator('.activity-card', { hasText: 'YAR-102' }).first()
    await readyCard.getByRole('button', { name: /Entregado|Marcar entregada/i }).click()
    const deliveryModal = page.locator('.payment-delivery-modal')
    await expect(deliveryModal).toBeVisible()
    await deliveryModal.getByRole('button', { name: /Transferencia/i }).click()
    await expect(deliveryModal).not.toBeVisible()
  })
})
