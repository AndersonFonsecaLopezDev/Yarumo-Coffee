'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { BrandingSettingsSection } from './settings/BrandingSettingsSection'
import { OperationsSettingsSection } from './settings/OperationsSettingsSection'
import { BusinessInfoSettingsSection } from './settings/BusinessInfoSettingsSection'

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
      <h2>Ajustes y Personalización del Sitio</h2>

      <div className="settings-grid">
        <BrandingSettingsSection
          supabase={supabase}
          initialHero={initialHero}
          initialSiteName={initialSiteName}
          initialSiteIcon={initialSiteIcon}
          onRefresh={onRefresh}
          scheduleReset={scheduleReset}
        />

        <OperationsSettingsSection
          supabase={supabase}
          initialWhatsapp={initialWhatsapp}
          initialEstimatedWaitTime={initialEstimatedWaitTime}
          initialSettings={initialSettings}
          onRefresh={onRefresh}
          scheduleReset={scheduleReset}
        />

        <BusinessInfoSettingsSection
          supabase={supabase}
          initialSiteName={initialSiteName}
          initialSettings={initialSettings}
          onRefresh={onRefresh}
          scheduleReset={scheduleReset}
        />
      </div>
    </div>
  )
}
