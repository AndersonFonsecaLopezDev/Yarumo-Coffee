'use client'

import { memo } from 'react'
import { CategoryIcon } from '@/components/icons/CategoryIcons'
import { normalizeText } from '@/lib/filters'

type PlaceholderTheme = 'espresso' | 'cold' | 'bakery' | 'pastry' | 'savory' | 'refresh'

function resolvePlaceholderTheme(category?: string): PlaceholderTheme {
  const norm = normalizeText(category)
  if (!norm) return 'espresso'
  if (norm.includes('fria') || norm.includes('frapp') || norm.includes('graniz') || norm.includes('limonad')) {
    return 'cold'
  }
  if (norm.includes('panad') || norm.includes('croissant') || norm.includes('hojaldr')) {
    return 'bakery'
  }
  if (norm.includes('torta') || norm.includes('brownie') || norm.includes('postre') || norm.includes('dulce')) {
    return 'pastry'
  }
  if (norm.includes('pizza') || norm.includes('pizzeta') || norm.includes('sandwich')) {
    return 'savory'
  }
  if (norm.includes('gaseosa') || norm.includes('cerveza')) {
    return 'refresh'
  }
  return 'espresso'
}

export const ProductPlaceholder = memo(function ProductPlaceholder({
  category,
}: {
  category?: string
}) {
  const theme = resolvePlaceholderTheme(category)

  return (
    <div
      className={`product-brand-placeholder placeholder-theme-${theme}`}
      aria-hidden="true"
      data-placeholder-theme={theme}
    >
      <div className="placeholder-pattern-bg">
        <svg
          viewBox="0 0 240 160"
          className="placeholder-rings"
          xmlns="http://www.w3.org/2000/svg"
        >
          <circle
            cx="120"
            cy="80"
            r="68"
            fill="none"
            stroke="rgba(217, 232, 106, 0.1)"
            strokeWidth="1.2"
            strokeDasharray="4 6"
          />
          <circle
            cx="120"
            cy="80"
            r="48"
            fill="none"
            stroke="rgba(217, 232, 106, 0.16)"
            strokeWidth="1.5"
          />
          <circle cx="52" cy="40" r="2.2" fill="#d9e86a" opacity="0.38" />
          <circle cx="188" cy="118" r="2" fill="#ef805b" opacity="0.45" />
          <circle cx="192" cy="44" r="2.5" fill="#d9e86a" opacity="0.28" />
        </svg>

        <div className="placeholder-emblem">
          <CategoryIcon category={category || 'Café'} size={40} className="placeholder-illustration" />
        </div>
      </div>
    </div>
  )
})
