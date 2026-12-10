'use client'

import { useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { revalidatePublicContent } from '@/app/actions/revalidate'
import { SITE_CONFIG } from '@/lib/site-config'
import { isSafeHttpUrl } from '@/lib/validation'
import { SettingsCard } from './SettingsCard'

type BusinessInfoSettingsSectionProps = {
  supabase: SupabaseClient
  initialSiteName: string
  initialSettings: Record<string, string>
  onRefresh: () => void
  scheduleReset: (fn: () => void) => void
}

export function BusinessInfoSettingsSection({
  supabase,
  initialSiteName,
  initialSettings,
  onRefresh,
  scheduleReset,
}: BusinessInfoSettingsSectionProps) {
  // Identidad y Textos de Portada
  const [sloganEs, setSloganEs] = useState(initialSettings['business_slogan_es'] || SITE_CONFIG.slogan.es)
  const [sloganEn, setSloganEn] = useState(initialSettings['business_slogan_en'] || SITE_CONFIG.slogan.en)
  const [descEs, setDescEs] = useState(initialSettings['business_description_es'] || SITE_CONFIG.description.es)
  const [descEn, setDescEn] = useState(initialSettings['business_description_en'] || SITE_CONFIG.description.en)
  const [cityRegion, setCityRegion] = useState(initialSettings['business_city_region'] || SITE_CONFIG.cityRegion)
  const [identitySaving, setIdentitySaving] = useState(false)
  const [identitySuccess, setIdentitySuccess] = useState('')
  const [identityError, setIdentityError] = useState('')

  // Ubicación y Redes Sociales
  const [addressStreet, setAddressStreet] = useState(initialSettings['business_address_street'] || SITE_CONFIG.address.street)
  const [addressCity, setAddressCity] = useState(initialSettings['business_address_city'] || SITE_CONFIG.address.cityRegionFormatted)
  const [scheduleWeekdays, setScheduleWeekdays] = useState(initialSettings['business_schedule_weekdays'] || SITE_CONFIG.schedule.weekdays.text)
  const [scheduleSunday, setScheduleSunday] = useState(initialSettings['business_schedule_sunday'] || SITE_CONFIG.schedule.sunday.text)
  const [instagramUrl, setInstagramUrl] = useState(initialSettings['instagram_url'] || SITE_CONFIG.social.instagram)
  const [googleMapsUrl, setGoogleMapsUrl] = useState(initialSettings['google_maps_url'] || SITE_CONFIG.social.googleMaps)
  const [googleReviewsUrl, setGoogleReviewsUrl] = useState(initialSettings['google_reviews_url'] || SITE_CONFIG.social.googleReviews)
  const [locationSaving, setLocationSaving] = useState(false)
  const [locationSuccess, setLocationSuccess] = useState('')
  const [locationError, setLocationError] = useState('')

  // Datos Legales
  const [legalCompanyName, setLegalCompanyName] = useState(
    initialSettings['legal_company_name'] || initialSiteName || SITE_CONFIG.legal.companyName,
  )
  const [legalNit, setLegalNit] = useState(initialSettings['legal_nit'] || SITE_CONFIG.legal.nit)
  const [legalContactEmail, setLegalContactEmail] = useState(
    initialSettings['legal_contact_email'] || SITE_CONFIG.legal.contactEmail,
  )
  const [legalSaving, setLegalSaving] = useState(false)
  const [legalSuccess, setLegalSuccess] = useState('')
  const [legalError, setLegalError] = useState('')

  // Sincronización garantizada por key={settingsVersion} en SettingsTab.

  async function saveIdentityTexts(e: React.FormEvent) {
    e.preventDefault()
    setIdentitySaving(true)
    setIdentityError('')
    setIdentitySuccess('')

    try {
      const now = new Date().toISOString()
      const { error: upsertErr } = await supabase.from('site_settings').upsert([
        { key: 'business_slogan_es', value: sloganEs.trim(), updated_at: now },
        { key: 'business_slogan_en', value: sloganEn.trim(), updated_at: now },
        { key: 'business_description_es', value: descEs.trim(), updated_at: now },
        { key: 'business_description_en', value: descEn.trim(), updated_at: now },
        { key: 'business_city_region', value: cityRegion.trim(), updated_at: now },
      ])

      if (upsertErr) {
        setIdentityError('No se pudieron guardar los textos de identidad: ' + upsertErr.message)
      } else {
        setIdentitySuccess('¡Textos de identidad y portada actualizados con éxito!')
        void revalidatePublicContent(['settings'])
        onRefresh()
        scheduleReset(() => setIdentitySuccess(''))
      }
    } catch {
      setIdentityError('Error de conexión al guardar los textos de identidad.')
    } finally {
      setIdentitySaving(false)
    }
  }

  async function saveLocationAndSocial(e: React.FormEvent) {
    e.preventDefault()
    setLocationSaving(true)
    setLocationError('')
    setLocationSuccess('')

    try {
      if (
        !isSafeHttpUrl(instagramUrl) ||
        !isSafeHttpUrl(googleMapsUrl) ||
        !isSafeHttpUrl(googleReviewsUrl)
      ) {
        setLocationError('Las URLs de Instagram, Google Maps y Reseñas deben iniciar con https:// o http://.')
        return
      }

      const now = new Date().toISOString()
      const { error: upsertErr } = await supabase.from('site_settings').upsert([
        { key: 'business_address_street', value: addressStreet.trim(), updated_at: now },
        { key: 'business_address_city', value: addressCity.trim(), updated_at: now },
        { key: 'business_schedule_weekdays', value: scheduleWeekdays.trim(), updated_at: now },
        { key: 'business_schedule_sunday', value: scheduleSunday.trim(), updated_at: now },
        { key: 'instagram_url', value: instagramUrl.trim(), updated_at: now },
        { key: 'google_maps_url', value: googleMapsUrl.trim(), updated_at: now },
        { key: 'google_reviews_url', value: googleReviewsUrl.trim(), updated_at: now },
      ])

      if (upsertErr) {
        setLocationError('No se pudo guardar la ubicación y redes sociales: ' + upsertErr.message)
      } else {
        setLocationSuccess('¡Ubicación, horarios y redes sociales actualizados con éxito!')
        void revalidatePublicContent(['settings'])
        onRefresh()
        scheduleReset(() => setLocationSuccess(''))
      }
    } catch {
      setLocationError('Error de conexión al guardar ubicación y redes sociales.')
    } finally {
      setLocationSaving(false)
    }
  }

  async function saveLegalData(e: React.FormEvent) {
    e.preventDefault()
    setLegalSaving(true)
    setLegalError('')
    setLegalSuccess('')

    try {
      const cleanEmail = legalContactEmail.trim()
      if (cleanEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
        setLegalError('Ingresa un correo electrónico válido para privacidad / Habeas Data.')
        return
      }

      const now = new Date().toISOString()
      const { error: upsertErr } = await supabase.from('site_settings').upsert([
        { key: 'legal_company_name', value: legalCompanyName.trim(), updated_at: now },
        { key: 'legal_nit', value: legalNit.trim(), updated_at: now },
        { key: 'legal_contact_email', value: cleanEmail, updated_at: now },
      ])

      if (upsertErr) {
        setLegalError('No se pudieron guardar los datos legales: ' + upsertErr.message)
      } else {
        setLegalSuccess('¡Datos legales del establecimiento actualizados con éxito!')
        void revalidatePublicContent(['settings'])
        onRefresh()
        scheduleReset(() => setLegalSuccess(''))
      }
    } catch {
      setLegalError('Error de conexión al guardar los datos legales.')
    } finally {
      setLegalSaving(false)
    }
  }

  return (
    <>
      <SettingsCard
        title="Identidad y Textos de Portada"
        description="Personaliza el eslogan bilingüe, la descripción principal del Hero / SEO y la región del establecimiento."
        error={identityError}
        success={identitySuccess}
        testId="settings-card-identity"
      >
        <form onSubmit={saveIdentityTexts} className="settings-card-form">
          <div className="settings-card-fields">
            <div>
              <label htmlFor="settings-city-region" className="settings-field-label">Ciudad / Región (Eyebrow)</label>
              <input
                id="settings-city-region"
                type="text"
                className="input"
                value={cityRegion}
                onChange={(e) => setCityRegion(e.target.value)}
                placeholder="Armenia · Quindío · Colombia"
              />
            </div>
            <div>
              <label htmlFor="settings-slogan-es" className="settings-field-label">Eslogan (Español)</label>
              <input
                id="settings-slogan-es"
                type="text"
                className="input"
                value={sloganEs}
                onChange={(e) => setSloganEs(e.target.value)}
                placeholder="Donde cada taza cuenta una historia."
              />
            </div>
            <div>
              <label htmlFor="settings-slogan-en" className="settings-field-label">Eslogan (Inglés)</label>
              <input
                id="settings-slogan-en"
                type="text"
                className="input"
                value={sloganEn}
                onChange={(e) => setSloganEn(e.target.value)}
                placeholder="Where every cup tells a story."
              />
            </div>
            <div>
              <label htmlFor="settings-desc-es" className="settings-field-label">Descripción corta (Español)</label>
              <textarea
                id="settings-desc-es"
                className="input"
                rows={2}
                value={descEs}
                onChange={(e) => setDescEs(e.target.value)}
                placeholder="Descripción principal en español..."
              />
            </div>
            <div>
              <label htmlFor="settings-desc-en" className="settings-field-label">Descripción corta (Inglés)</label>
              <textarea
                id="settings-desc-en"
                className="input"
                rows={2}
                value={descEn}
                onChange={(e) => setDescEn(e.target.value)}
                placeholder="Main description in English..."
              />
            </div>
          </div>
          <div className="settings-card-actions">
            <button type="submit" className="btn btn-primary" disabled={identitySaving}>
              {identitySaving ? 'Guardando...' : 'Guardar Identidad'}
            </button>
          </div>
        </form>
      </SettingsCard>

      <SettingsCard
        title="Ubicación y Redes Sociales"
        description="Dirección física, horarios de atención y enlaces a redes sociales y reseñas del negocio."
        error={locationError}
        success={locationSuccess}
        testId="settings-card-location"
      >
        <form onSubmit={saveLocationAndSocial} className="settings-card-form">
          <div className="settings-card-fields">
            <div>
              <label htmlFor="settings-address-street" className="settings-field-label">Dirección física</label>
              <input
                id="settings-address-street"
                type="text"
                className="input"
                value={addressStreet}
                onChange={(e) => setAddressStreet(e.target.value)}
                placeholder="Carrera 19 # 21 Norte-01 Local 1"
              />
            </div>
            <div>
              <label htmlFor="settings-address-city" className="settings-field-label">Ciudad y Departamento</label>
              <input
                id="settings-address-city"
                type="text"
                className="input"
                value={addressCity}
                onChange={(e) => setAddressCity(e.target.value)}
                placeholder="Armenia, Quindío"
              />
            </div>
            <div>
              <label htmlFor="settings-schedule-weekdays" className="settings-field-label">Horario entre semana / Sábados</label>
              <input
                id="settings-schedule-weekdays"
                type="text"
                className="input"
                value={scheduleWeekdays}
                onChange={(e) => setScheduleWeekdays(e.target.value)}
                placeholder="Lunes a Sábado · 8:00 a.m. – 8:00 p.m."
              />
            </div>
            <div>
              <label htmlFor="settings-schedule-sunday" className="settings-field-label">Horario Domingos y Festivos</label>
              <input
                id="settings-schedule-sunday"
                type="text"
                className="input"
                value={scheduleSunday}
                onChange={(e) => setScheduleSunday(e.target.value)}
                placeholder="Domingos y Festivos · 9:00 a.m. – 7:00 p.m."
              />
            </div>
            <div>
              <label htmlFor="settings-instagram" className="settings-field-label">URL de Instagram</label>
              <input
                id="settings-instagram"
                type="url"
                className="input"
                value={instagramUrl}
                onChange={(e) => setInstagramUrl(e.target.value)}
                placeholder="https://www.instagram.com/..."
              />
            </div>
            <div>
              <label htmlFor="settings-maps" className="settings-field-label">URL de Google Maps</label>
              <input
                id="settings-maps"
                type="url"
                className="input"
                value={googleMapsUrl}
                onChange={(e) => setGoogleMapsUrl(e.target.value)}
                placeholder="https://maps.app.goo.gl/..."
              />
            </div>
            <div>
              <label htmlFor="settings-reviews" className="settings-field-label">URL de Reseñas en Google</label>
              <input
                id="settings-reviews"
                type="url"
                className="input"
                value={googleReviewsUrl}
                onChange={(e) => setGoogleReviewsUrl(e.target.value)}
                placeholder="https://www.google.com/search?q=..."
              />
            </div>
          </div>
          <div className="settings-card-actions">
            <button type="submit" className="btn btn-primary" disabled={locationSaving}>
              {locationSaving ? 'Guardando...' : 'Guardar Ubicación y Redes'}
            </button>
          </div>
        </form>
      </SettingsCard>

      <SettingsCard
        title="Datos Legales del Establecimiento"
        description="Información del Responsable del Tratamiento de Datos (Ley 1581 de 2012) visible en Privacidad y Términos de Uso."
        error={legalError}
        success={legalSuccess}
        testId="settings-card-legal"
      >
        <form onSubmit={saveLegalData} className="settings-card-form">
          <div className="settings-card-fields">
            <div>
              <label htmlFor="settings-legal-company" className="settings-field-label">Razón Social / Nombre Legal</label>
              <input
                id="settings-legal-company"
                type="text"
                className="input"
                value={legalCompanyName}
                onChange={(e) => setLegalCompanyName(e.target.value)}
                placeholder="Ej. Inversiones Gastronómicas S.A.S."
              />
            </div>
            <div>
              <label htmlFor="settings-legal-nit" className="settings-field-label">NIT / Identificación Tributaria</label>
              <input
                id="settings-legal-nit"
                type="text"
                className="input"
                value={legalNit}
                onChange={(e) => setLegalNit(e.target.value)}
                placeholder="Ej. 901.234.567-8"
              />
            </div>
            <div>
              <label htmlFor="settings-legal-email" className="settings-field-label">
                Correo de contacto para Habeas Data / Privacidad
              </label>
              <input
                id="settings-legal-email"
                type="email"
                className="input"
                value={legalContactEmail}
                onChange={(e) => setLegalContactEmail(e.target.value)}
                placeholder="privacidad@establecimiento.com"
              />
            </div>
          </div>
          <div className="settings-card-actions">
            <button type="submit" className="btn btn-primary" disabled={legalSaving}>
              {legalSaving ? 'Guardando...' : 'Guardar Datos Legales'}
            </button>
          </div>
        </form>
      </SettingsCard>
    </>
  )
}
