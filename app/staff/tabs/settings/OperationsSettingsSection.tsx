'use client'

import { useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { revalidatePublicContent } from '@/app/actions/revalidate'
import { SITE_CONFIG } from '@/lib/site-config'
import { isValidHexColor } from '@/lib/validation'
import { SettingsCard } from './SettingsCard'

type OperationsSettingsSectionProps = {
  supabase: SupabaseClient
  initialWhatsapp: string
  initialEstimatedWaitTime: string
  initialSettings: Record<string, string>
  onRefresh: () => void
  scheduleReset: (fn: () => void) => void
}

function normalizeSixDigitHex(raw: string): string {
  const trimmed = raw.trim()
  if (/^#[0-9A-Fa-f]{3}$/.test(trimmed)) {
    const [, r, g, b] = trimmed
    return `#${r}${r}${g}${g}${b}${b}`.toLowerCase()
  }
  return trimmed.toLowerCase()
}

export function OperationsSettingsSection({
  supabase,
  initialWhatsapp,
  initialEstimatedWaitTime,
  initialSettings,
  onRefresh,
  scheduleReset,
}: OperationsSettingsSectionProps) {
  // WhatsApp
  const [whatsappDeliveryNumber, setWhatsappDeliveryNumber] = useState(initialWhatsapp)
  const [whatsappInput, setWhatsappInput] = useState(initialWhatsapp.replace(/^57/, ''))
  const [whatsappSaving, setWhatsappSaving] = useState(false)
  const [whatsappSuccess, setWhatsappSuccess] = useState('')
  const [whatsappError, setWhatsappError] = useState('')

  // Tiempo de espera
  const [waitTimeInput, setWaitTimeInput] = useState(initialEstimatedWaitTime)
  const [waitTimeSaving, setWaitTimeSaving] = useState(false)
  const [waitTimeSuccess, setWaitTimeSuccess] = useState('')
  const [waitTimeError, setWaitTimeError] = useState('')

  // Colores de marca
  const [primaryColor, setPrimaryColor] = useState(
    initialSettings['brand_primary_color'] || SITE_CONFIG.colors.primary,
  )
  const [accentColor, setAccentColor] = useState(
    initialSettings['brand_accent_color'] || SITE_CONFIG.colors.accent,
  )
  const [colorsSaving, setColorsSaving] = useState(false)
  const [colorsSuccess, setColorsSuccess] = useState('')
  const [colorsError, setColorsError] = useState('')

  // Sincronización garantizada por key={settingsVersion} en SettingsTab.

  async function saveWhatsappNumber(e: React.FormEvent) {
    e.preventDefault()
    setWhatsappSaving(true)
    setWhatsappError('')
    setWhatsappSuccess('')

    try {
      let clean = whatsappInput.trim().replace(/\D/g, '')
      if (!clean.startsWith('57') && clean.length === 10) {
        clean = '57' + clean
      }
      if (clean.length < 10 || clean.length > 15) {
        setWhatsappError('Introduce un número de WhatsApp válido (entre 10 y 15 dígitos).')
        return
      }

      const { error: upsertErr } = await supabase.from('site_settings').upsert({
        key: 'whatsapp_delivery_number',
        value: clean,
        updated_at: new Date().toISOString(),
      })

      if (upsertErr) {
        setWhatsappError('No se pudo guardar el número de WhatsApp: ' + upsertErr.message)
      } else {
        setWhatsappDeliveryNumber(clean)
        setWhatsappSuccess('¡Número de WhatsApp para domicilios actualizado con éxito!')
        void revalidatePublicContent(['settings'])
        onRefresh()
        scheduleReset(() => setWhatsappSuccess(''))
      }
    } catch {
      setWhatsappError('Error de conexión al guardar el número de WhatsApp.')
    } finally {
      setWhatsappSaving(false)
    }
  }

  async function saveWaitTime(e: React.FormEvent) {
    e.preventDefault()
    setWaitTimeSaving(true)
    setWaitTimeError('')
    setWaitTimeSuccess('')

    try {
      const val = waitTimeInput.trim()
      if (!val || val.length > 40) {
        setWaitTimeError('Ingresa un tiempo estimado válido (entre 1 y 40 caracteres).')
        return
      }

      const { error: upsertErr } = await supabase.from('site_settings').upsert({
        key: 'estimated_wait_time',
        value: val,
        updated_at: new Date().toISOString(),
      })

      if (upsertErr) {
        setWaitTimeError('No se pudo guardar el tiempo de espera: ' + upsertErr.message)
      } else {
        setWaitTimeInput(val)
        setWaitTimeSuccess('¡Tiempo estimado guardado con éxito!')
        void revalidatePublicContent(['settings'])
        onRefresh()
        scheduleReset(() => setWaitTimeSuccess(''))
      }
    } catch {
      setWaitTimeError('Error de conexión al guardar el tiempo de espera.')
    } finally {
      setWaitTimeSaving(false)
    }
  }

  async function saveBrandColors(e: React.FormEvent) {
    e.preventDefault()
    setColorsSaving(true)
    setColorsError('')
    setColorsSuccess('')

    try {
      const normPrimary = normalizeSixDigitHex(primaryColor)
      const normAccent = normalizeSixDigitHex(accentColor)

      if (!isValidHexColor(normPrimary) || !isValidHexColor(normAccent)) {
        setColorsError('Ingresa colores hexadecimales válidos de 6 dígitos (ej. #183028 o #c9643b).')
        return
      }

      const now = new Date().toISOString()
      const { error: upsertErr } = await supabase.from('site_settings').upsert([
        { key: 'brand_primary_color', value: normPrimary, updated_at: now },
        { key: 'brand_accent_color', value: normAccent, updated_at: now },
      ])

      if (upsertErr) {
        setColorsError('No se pudieron guardar los colores de marca: ' + upsertErr.message)
      } else {
        setPrimaryColor(normPrimary)
        setAccentColor(normAccent)
        setColorsSuccess('¡Colores de marca actualizados con éxito!')
        void revalidatePublicContent(['settings'])
        onRefresh()
        scheduleReset(() => setColorsSuccess(''))
      }
    } catch {
      setColorsError('Error de conexión al guardar los colores.')
    } finally {
      setColorsSaving(false)
    }
  }

  async function resetBrandColors() {
    setColorsSaving(true)
    setColorsError('')
    setColorsSuccess('')

    try {
      const defaultPrimary = SITE_CONFIG.colors.primary
      const defaultAccent = SITE_CONFIG.colors.accent
      const now = new Date().toISOString()

      const { error: upsertErr } = await supabase.from('site_settings').upsert([
        { key: 'brand_primary_color', value: defaultPrimary, updated_at: now },
        { key: 'brand_accent_color', value: defaultAccent, updated_at: now },
      ])

      if (upsertErr) {
        setColorsError('No se pudieron restablecer los colores: ' + upsertErr.message)
      } else {
        setPrimaryColor(defaultPrimary)
        setAccentColor(defaultAccent)
        setColorsSuccess('Colores restablecidos a los valores originales.')
        void revalidatePublicContent(['settings'])
        onRefresh()
        scheduleReset(() => setColorsSuccess(''))
      }
    } catch {
      setColorsError('Error de conexión al restablecer los colores.')
    } finally {
      setColorsSaving(false)
    }
  }

  return (
    <>
      <SettingsCard
        title="WhatsApp para Domicilios"
        error={whatsappError}
        success={whatsappSuccess}
        testId="settings-card-whatsapp"
      >
        <form onSubmit={saveWhatsappNumber} className="settings-card-form">
          <div className="settings-card-fields">
            <p className="settings-card-meta">
              Número actual: <strong>+{whatsappDeliveryNumber}</strong>
            </p>
            <div>
              <label htmlFor="settings-whatsapp" className="settings-field-label">
                Número celular (10 dígitos en Colombia)
              </label>
              <input
                id="settings-whatsapp"
                type="text"
                className="input"
                value={whatsappInput}
                onChange={(e) => setWhatsappInput(e.target.value)}
                placeholder="3192208938"
                maxLength={15}
              />
            </div>
          </div>
          <div className="settings-card-actions">
            <button type="submit" className="btn btn-primary" disabled={whatsappSaving}>
              {whatsappSaving ? 'Guardando...' : 'Guardar Número'}
            </button>
          </div>
        </form>
      </SettingsCard>

      <SettingsCard
        title="Tiempo Estimado de Espera"
        description="Visible para los clientes al hacer sus pedidos en mesa o barra."
        error={waitTimeError}
        success={waitTimeSuccess}
        testId="settings-card-wait-time"
      >
        <form onSubmit={saveWaitTime} className="settings-card-form">
          <div className="settings-card-fields">
            <div>
              <label htmlFor="settings-wait-time" className="settings-field-label">
                Tiempo estimado (ej: 15–20 min)
              </label>
              <input
                id="settings-wait-time"
                name="waitTime"
                type="text"
                value={waitTimeInput}
                onChange={(e) => setWaitTimeInput(e.target.value)}
                placeholder="Ej: 15–20 min"
                className="input"
                maxLength={40}
                required
              />
            </div>
          </div>
          <div className="settings-card-actions">
            <button type="submit" className="btn btn-primary" disabled={waitTimeSaving}>
              {waitTimeSaving ? 'Guardando...' : 'Guardar Tiempo'}
            </button>
          </div>
        </form>
      </SettingsCard>

      <SettingsCard
        title="Colores de Marca (Personalización Visual)"
        description="Personaliza los colores corporativos de la carta digital sin tocar código CSS."
        error={colorsError}
        success={colorsSuccess}
        testId="settings-card-brand-colors"
      >
        <form onSubmit={saveBrandColors} className="settings-card-form">
          <div className="settings-card-fields">
            <div>
              <label htmlFor="settings-primary-color" className="settings-field-label">
                Color Primario (Hex)
              </label>
              <div className="settings-color-row">
                <input
                  type="color"
                  value={isValidHexColor(primaryColor) ? primaryColor : '#183028'}
                  onChange={(e) => setPrimaryColor(e.target.value)}
                  className="settings-color-swatch"
                  aria-label="Selector de color primario"
                />
                <input
                  id="settings-primary-color"
                  type="text"
                  className="input"
                  value={primaryColor}
                  onChange={(e) => setPrimaryColor(e.target.value)}
                  placeholder="#183028"
                  maxLength={7}
                />
              </div>
            </div>
            <div>
              <label htmlFor="settings-accent-color" className="settings-field-label">
                Color de Acento (Hex)
              </label>
              <div className="settings-color-row">
                <input
                  type="color"
                  value={isValidHexColor(accentColor) ? accentColor : '#c9643b'}
                  onChange={(e) => setAccentColor(e.target.value)}
                  className="settings-color-swatch"
                  aria-label="Selector de color de acento"
                />
                <input
                  id="settings-accent-color"
                  type="text"
                  className="input"
                  value={accentColor}
                  onChange={(e) => setAccentColor(e.target.value)}
                  placeholder="#c9643b"
                  maxLength={7}
                />
              </div>
            </div>
          </div>
          <div className="settings-card-actions">
            <button type="submit" className="btn btn-primary" disabled={colorsSaving}>
              {colorsSaving ? 'Guardando...' : 'Guardar Colores'}
            </button>
            <button
              type="button"
              className="btn btn-outline"
              disabled={colorsSaving}
              onClick={resetBrandColors}
            >
              Restablecer por defecto
            </button>
          </div>
        </form>
      </SettingsCard>
    </>
  )
}
