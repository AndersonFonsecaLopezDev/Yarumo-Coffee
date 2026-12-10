/**
 * Utilidad unificada de formateo de moneda en Pesos Colombianos (COP).
 */
const copFormatter = new Intl.NumberFormat('es-CO', {
  style: 'currency',
  currency: 'COP',
  maximumFractionDigits: 0,
})

export function formatCop(value?: number | null): string {
  const safe = typeof value === 'number' && Number.isFinite(value) ? value : 0
  return copFormatter.format(safe)
}
