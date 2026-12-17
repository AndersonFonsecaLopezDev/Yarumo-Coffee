'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { BrandingSettingsSection } from './settings/BrandingSettingsSection'
import { OperationsSettingsSection } from './settings/OperationsSettingsSection'
import { BusinessInfoSettingsSection } from './settings/BusinessInfoSettingsSection'

type SettingsCategoryId = 'branding' | 'operations' | 'business'

type SettingsCategory = {
  id: SettingsCategoryId
  label: string
  description: string
}

const SETTINGS_CATEGORIES: SettingsCategory[] = [
  {
    id: 'branding',
    label: 'Identidad y Marca',
    description: 'Nombre, ícono y portada',
  },
  {
    id: 'operations',
    label: 'Operación y Colores',
    description: 'WhatsApp, espera y paleta',
  },
  {
    id: 'business',
    label: 'Negocio y Legal',
    description: 'Textos, ubicación y NIT',
  },
]

function CategoryIcon({ id }: { id: SettingsCategoryId }) {
  if (id === 'branding') {
    return (
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <rect x="3" y="3" width="18" height="18" rx="3" />
        <circle cx="8.5" cy="8.5" r="1.5" />
        <polyline points="21 15 16 10 5 21" />
      </svg>
    )
  }
  if (id === 'operations') {
    return (
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <line x1="4" y1="21" x2="4" y2="14" />
        <line x1="4" y1="10" x2="4" y2="3" />
        <line x1="12" y1="21" x2="12" y2="12" />
        <line x1="12" y1="8" x2="12" y2="3" />
        <line x1="20" y1="21" x2="20" y2="16" />
        <line x1="20" y1="12" x2="20" y2="3" />
        <line x1="1" y1="14" x2="7" y2="14" />
        <line x1="9" y1="8" x2="15" y2="8" />
        <line x1="17" y1="16" x2="23" y2="16" />
      </svg>
    )
  }
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
      <polyline points="9 22 9 12 15 12 15 22" />
    </svg>
  )
}

type SettingsTabProps = {
  heroImageUrl: string
  whatsappDeliveryNumber: string
  initialSiteName?: string
  initialSiteIcon?: string
  initialEstimatedWaitTime?: string
  initialSettings?: Record<string, string>
  onRefresh: () => void
}

export default function SettingsTab({
  heroImageUrl: initialHero,
  whatsappDeliveryNumber: initialWhatsapp,
  initialSiteName = 'Yarumo Coffee',
  initialSiteIcon,
  initialEstimatedWaitTime = '15–20 min',
  initialSettings = {},
  onRefresh,
}: SettingsTabProps) {
  const [supabase] = useState(() => createClient())
  const [activeCategory, setActiveCategory] = useState<SettingsCategoryId>('branding')
  const timersRef = useRef<ReturnType<typeof setTimeout>[]>([])

  const scheduleReset = useCallback((fn: () => void) => {
    const timer = setTimeout(() => {
      fn()
      timersRef.current = timersRef.current.filter((t) => t !== timer)
    }, 4000)
    timersRef.current.push(timer)
  }, [])

  useEffect(() => {
    return () => {
      timersRef.current.forEach(clearTimeout)
      timersRef.current = []
    }
  }, [])

  return (
    <div className="tab-pane settings-tab-pane">
      <div className="section-header settings-page-header">
        <div>
          <h2>Ajustes y Personalización del Sitio</h2>
          <p>Administra la identidad visual, operación diaria e información pública de tu cafetería.</p>
        </div>
      </div>

      <div className="settings-shell">
        <aside className="settings-sidebar" aria-label="Categorías de ajustes">
          <nav className="settings-nav" role="tablist" aria-orientation="vertical">
            {SETTINGS_CATEGORIES.map((cat) => {
              const isActive = activeCategory === cat.id
              return (
                <button
                  key={cat.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  data-settings-category={cat.id}
                  className={`settings-nav-item${isActive ? ' is-active' : ''}`}
                  onClick={() => setActiveCategory(cat.id)}
                >
                  <span className="settings-nav-icon">
                    <CategoryIcon id={cat.id} />
                  </span>
                  <span className="settings-nav-text">
                    <span className="settings-nav-title">{cat.label}</span>
                    <span className="settings-nav-sub">{cat.description}</span>
                  </span>
                </button>
              )
            })}
          </nav>
        </aside>

        <div className="settings-content-panel" role="tabpanel">
          <div className="settings-rows">
            {activeCategory === 'branding' && (
              <BrandingSettingsSection
                supabase={supabase}
                initialHero={initialHero}
                initialSiteName={initialSiteName}
                initialSiteIcon={initialSiteIcon}
                onRefresh={onRefresh}
                scheduleReset={scheduleReset}
              />
            )}

            {activeCategory === 'operations' && (
              <OperationsSettingsSection
                supabase={supabase}
                initialWhatsapp={initialWhatsapp}
                initialEstimatedWaitTime={initialEstimatedWaitTime}
                initialSettings={initialSettings}
                onRefresh={onRefresh}
                scheduleReset={scheduleReset}
              />
            )}

            {activeCategory === 'business' && (
              <BusinessInfoSettingsSection
                supabase={supabase}
                initialSiteName={initialSiteName}
                initialSettings={initialSettings}
                onRefresh={onRefresh}
                scheduleReset={scheduleReset}
              />
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
