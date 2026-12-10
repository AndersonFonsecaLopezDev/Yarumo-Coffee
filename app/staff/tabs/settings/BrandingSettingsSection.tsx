'use client'

import { useState } from 'react'
import Image from 'next/image'
import type { SupabaseClient } from '@supabase/supabase-js'
import { revalidatePublicContent } from '@/app/actions/revalidate'
import { isSafeNextImageUrl, validateImageUploadFile } from '@/lib/validation'
import { SettingsCard } from './SettingsCard'
import { FileUploadField } from './FileUploadField'

export type ParsedIcons = {
  '512': string
  '192': string
  '180': string
  '32': string
}

export const DEFAULT_ICONS: ParsedIcons = {
  '512': '/icon-512.png',
  '192': '/icon-192.png',
  '180': '/apple-touch-icon.png',
  '32': '/icon-32.png',
}

export function parseIcons(raw?: string): ParsedIcons {
  if (!raw) return DEFAULT_ICONS
  try {
    const parsed = JSON.parse(raw)
    if (parsed && typeof parsed === 'object') {
      return {
        '512': parsed['512'] || DEFAULT_ICONS['512'],
        '192': parsed['192'] || DEFAULT_ICONS['192'],
        '180': parsed['180'] || DEFAULT_ICONS['180'],
        '32': parsed['32'] || DEFAULT_ICONS['32'],
      }
    }
  } catch {}
  return DEFAULT_ICONS
}

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result || ''))
    reader.onerror = () => reject(new Error('No se pudo leer el archivo seleccionado.'))
    reader.readAsDataURL(file)
  })
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new window.Image()
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('No se pudo cargar la imagen seleccionada.'))
    img.src = src
  })
}

function resizeImageToBlob(img: HTMLImageElement, size: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const canvas = document.createElement('canvas')
    canvas.width = size
    canvas.height = size
    const ctx = canvas.getContext('2d')
    if (!ctx) {
      reject(new Error('No se pudo inicializar canvas para redimensionar'))
      return
    }
    ctx.imageSmoothingEnabled = true
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(img, 0, 0, size, size)
    canvas.toBlob((blob) => {
      if (blob) resolve(blob)
      else reject(new Error('Fallo al exportar imagen redimensionada'))
    }, 'image/png')
  })
}

type BrandingSettingsSectionProps = {
  supabase: SupabaseClient
  initialHero: string
  initialSiteName: string
  initialSiteIcon?: string
  onRefresh: () => void
  scheduleReset: (fn: () => void) => void
}

export function BrandingSettingsSection({
  supabase,
  initialHero,
  initialSiteName,
  initialSiteIcon,
  onRefresh,
  scheduleReset,
}: BrandingSettingsSectionProps) {
  // Nombre del sitio
  const [siteName, setSiteName] = useState(initialSiteName)
  const [siteNameInput, setSiteNameInput] = useState(initialSiteName)
  const [siteNameSaving, setSiteNameSaving] = useState(false)
  const [siteNameSuccess, setSiteNameSuccess] = useState('')
  const [siteNameError, setSiteNameError] = useState('')

  // Ícono del sitio
  const [siteIcons, setSiteIcons] = useState<ParsedIcons>(() => parseIcons(initialSiteIcon))
  const [iconFile, setIconFile] = useState<File | null>(null)
  const [iconPreviewUrl, setIconPreviewUrl] = useState<string>('')
  const [iconSaving, setIconSaving] = useState(false)
  const [iconSuccess, setIconSuccess] = useState('')
  const [iconError, setIconError] = useState('')

  // Portada (Hero)
  const [heroImageUrl, setHeroImageUrl] = useState(initialHero)
  const [heroImageInput, setHeroImageInput] = useState(initialHero)
  const [heroImageFile, setHeroImageFile] = useState<File | null>(null)
  const [heroSaving, setHeroSaving] = useState(false)
  const [heroSuccess, setHeroSuccess] = useState('')
  const [heroError, setHeroError] = useState('')

  // Nota: SettingsTab se monta con key={settingsVersion} tras cargar site_settings, por lo que no se requiere setState en useEffect.

  async function saveSiteName(e: React.FormEvent) {
    e.preventDefault()
    setSiteNameSaving(true)
    setSiteNameError('')
    setSiteNameSuccess('')

    try {
      const trimmed = siteNameInput.trim()
      if (!trimmed || trimmed.length > 60) {
        setSiteNameError('El nombre del sitio debe tener entre 1 y 60 caracteres.')
        return
      }

      const { error: upsertErr } = await supabase.from('site_settings').upsert({
        key: 'site_name',
        value: trimmed,
        updated_at: new Date().toISOString(),
      })

      if (upsertErr) {
        setSiteNameError('No se pudo guardar el nombre del sitio: ' + upsertErr.message)
      } else {
        setSiteName(trimmed)
        setSiteNameSuccess('¡Nombre del sitio actualizado con éxito!')
        void revalidatePublicContent(['settings'])
        onRefresh()
        scheduleReset(() => setSiteNameSuccess(''))
      }
    } catch {
      setSiteNameError('Error de conexión al guardar el nombre del sitio.')
    } finally {
      setSiteNameSaving(false)
    }
  }

  async function resetSiteName() {
    setSiteNameSaving(true)
    setSiteNameError('')
    setSiteNameSuccess('')

    try {
      const fallback = 'Yarumo Coffee'
      const { error: upsertErr } = await supabase.from('site_settings').upsert({
        key: 'site_name',
        value: fallback,
        updated_at: new Date().toISOString(),
      })

      if (upsertErr) {
        setSiteNameError('No se pudo restablecer el nombre del sitio: ' + upsertErr.message)
      } else {
        setSiteName(fallback)
        setSiteNameInput(fallback)
        setSiteNameSuccess('Nombre restablecido a "Yarumo Coffee".')
        void revalidatePublicContent(['settings'])
        onRefresh()
        scheduleReset(() => setSiteNameSuccess(''))
      }
    } catch {
      setSiteNameError('Error de conexión al restablecer el nombre del sitio.')
    } finally {
      setSiteNameSaving(false)
    }
  }

  async function handleIconFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0] || null
    setIconError('')
    setIconSuccess('')

    if (!file) {
      setIconFile(null)
      setIconPreviewUrl('')
      return
    }

    const validation = validateImageUploadFile(file)
    if (!validation.ok) {
      setIconError(validation.error)
      setIconFile(null)
      setIconPreviewUrl('')
      e.target.value = ''
      return
    }

    try {
      const dataUrl = await fileToDataUrl(file)
      const img = await loadImageElement(dataUrl)

      if (img.naturalWidth < 512 || img.naturalHeight < 512) {
        setIconError(
          `La imagen debe tener al menos 512x512 px (dimensiones actuales: ${img.naturalWidth}x${img.naturalHeight} px).`,
        )
        setIconFile(null)
        setIconPreviewUrl('')
        e.target.value = ''
        return
      }
      if (Math.abs(img.naturalWidth - img.naturalHeight) > 2) {
        setIconError(
          `La imagen debe ser cuadrada (dimensiones actuales: ${img.naturalWidth}x${img.naturalHeight} px).`,
        )
        setIconFile(null)
        setIconPreviewUrl('')
        e.target.value = ''
        return
      }

      setIconFile(file)
      setIconPreviewUrl(dataUrl)
    } catch (err) {
      setIconError(err instanceof Error ? err.message : 'No se pudo procesar la imagen seleccionada.')
      setIconFile(null)
      setIconPreviewUrl('')
      e.target.value = ''
    }
  }

  async function saveSiteIcon(e: React.FormEvent) {
    e.preventDefault()
    if (!iconFile || !iconPreviewUrl) {
      setIconError('Por favor selecciona una imagen cuadrada de al menos 512x512 píxeles.')
      return
    }

    setIconSaving(true)
    setIconError('')
    setIconSuccess('')

    const uploadedPaths: string[] = []
    try {
      const img = await loadImageElement(iconPreviewUrl)
      const uid = crypto.randomUUID()
      const sizes = [512, 192, 180, 32] as const

      const blobs = await Promise.all(sizes.map((size) => resizeImageToBlob(img, size)))
      const uploads = await Promise.all(
        sizes.map(async (size, idx) => {
          const path = `site-icon-${size}-${uid}.png`
          const upload = await supabase.storage.from('menu-images').upload(path, blobs[idx], {
            cacheControl: '31536000',
            contentType: 'image/png',
            upsert: false,
          })
          if (upload.error) {
            throw new Error(`Fallo al subir ícono de ${size}px: ${upload.error.message}`)
          }
          uploadedPaths.push(path)
          const publicUrl = supabase.storage.from('menu-images').getPublicUrl(path).data.publicUrl
          return [String(size), publicUrl] as const
        }),
      )

      const generatedUrls = Object.fromEntries(uploads) as ParsedIcons
      const { error: upsertErr } = await supabase.from('site_settings').upsert({
        key: 'site_icon',
        value: JSON.stringify(generatedUrls),
        updated_at: new Date().toISOString(),
      })

      if (upsertErr) {
        throw new Error('Error al guardar configuración en BD: ' + upsertErr.message)
      }

      setSiteIcons(generatedUrls)
      setIconFile(null)
      setIconPreviewUrl('')
      setIconSuccess('¡Ícono del sitio generado y actualizado con éxito!')
      void revalidatePublicContent(['settings'])
      onRefresh()
      scheduleReset(() => setIconSuccess(''))
    } catch (err) {
      if (uploadedPaths.length > 0) {
        await supabase.storage.from('menu-images').remove(uploadedPaths).catch(() => {})
      }
      setIconError(err instanceof Error ? err.message : 'Error inesperado al procesar el ícono.')
    } finally {
      setIconSaving(false)
    }
  }

  async function resetSiteIcon() {
    setIconSaving(true)
    setIconError('')
    setIconSuccess('')

    try {
      const { error: upsertErr } = await supabase.from('site_settings').upsert({
        key: 'site_icon',
        value: JSON.stringify(DEFAULT_ICONS),
        updated_at: new Date().toISOString(),
      })

      if (upsertErr) {
        setIconError('No se pudo restablecer el ícono por defecto: ' + upsertErr.message)
      } else {
        setSiteIcons(DEFAULT_ICONS)
        setIconFile(null)
        setIconPreviewUrl('')
        setIconSuccess('Íconos restablecidos a los valores por defecto del sistema.')
        void revalidatePublicContent(['settings'])
        onRefresh()
        scheduleReset(() => setIconSuccess(''))
      }
    } catch {
      setIconError('Error de conexión al restablecer el ícono.')
    } finally {
      setIconSaving(false)
    }
  }

  async function saveHeroImage(e: React.FormEvent) {
    e.preventDefault()
    setHeroSaving(true)
    setHeroError('')
    setHeroSuccess('')

    try {
      let finalUrl = heroImageInput.trim()

      if (heroImageFile) {
        const validation = validateImageUploadFile(heroImageFile)
        if (!validation.ok) {
          setHeroError(validation.error)
          return
        }
        const path = `homepage-hero-${crypto.randomUUID()}.${validation.ext}`
        const upload = await supabase.storage
          .from('menu-images')
          .upload(path, heroImageFile, {
            cacheControl: '31536000',
            contentType: heroImageFile.type,
            upsert: false,
          })

        if (upload.error) {
          setHeroError('No se pudo subir la foto de portada: ' + upload.error.message)
          return
        }
        finalUrl = supabase.storage.from('menu-images').getPublicUrl(path).data.publicUrl
      }

      if (!finalUrl) {
        setHeroError('Ingresa una URL de imagen o sube un archivo.')
        return
      }

      if (!isSafeNextImageUrl(finalUrl)) {
        setHeroError('La URL debe ser una ruta interna (/) o una imagen alojada en Supabase Storage (https://*.supabase.co).')
        return
      }

      const { error: upsertErr } = await supabase
        .from('site_settings')
        .upsert({ key: 'hero_image_url', value: finalUrl, updated_at: new Date().toISOString() })

      if (upsertErr) {
        setHeroError('No se pudo guardar la foto de portada: ' + upsertErr.message)
      } else {
        setHeroImageUrl(finalUrl)
        setHeroImageInput(finalUrl)
        setHeroImageFile(null)
        setHeroSuccess('¡Foto de portada actualizada con éxito!')
        void revalidatePublicContent(['settings'])
        onRefresh()
        scheduleReset(() => setHeroSuccess(''))
      }
    } catch {
      setHeroError('Error de conexión al guardar la foto de portada.')
    } finally {
      setHeroSaving(false)
    }
  }

  async function resetHeroImage() {
    setHeroSaving(true)
    setHeroError('')
    setHeroSuccess('')

    try {
      const fallback = '/yarumo-cover-cafe.webp'
      const { error: upsertErr } = await supabase
        .from('site_settings')
        .upsert({ key: 'hero_image_url', value: fallback, updated_at: new Date().toISOString() })

      if (upsertErr) {
        setHeroError('No se pudo restablecer la portada: ' + upsertErr.message)
      } else {
        setHeroImageUrl(fallback)
        setHeroImageInput(fallback)
        setHeroImageFile(null)
        setHeroSuccess('Portada restablecida a la imagen por defecto.')
        void revalidatePublicContent(['settings'])
        onRefresh()
        scheduleReset(() => setHeroSuccess(''))
      }
    } catch {
      setHeroError('Error de conexión al restablecer la portada.')
    } finally {
      setHeroSaving(false)
    }
  }

  return (
    <>
      <SettingsCard
        title="Nombre del Sitio"
        description="Nombre visible en la pestaña del navegador, el encabezado público y los reportes de impresión (1 a 60 caracteres)."
        error={siteNameError}
        success={siteNameSuccess}
        testId="settings-card-site-name"
      >
        <form onSubmit={saveSiteName} className="settings-card-form">
          <div className="settings-card-fields">
            <p className="settings-card-meta">
              Nombre actual: <strong>{siteName}</strong>
            </p>
            <div>
              <label htmlFor="settings-site-name" className="settings-field-label">
                Nombre comercial
              </label>
              <input
                id="settings-site-name"
                type="text"
                className="input"
                maxLength={60}
                value={siteNameInput}
                onChange={(e) => setSiteNameInput(e.target.value)}
                placeholder="Yarumo Coffee"
                required
              />
            </div>
          </div>
          <div className="settings-card-actions">
            <button type="submit" className="btn btn-primary" disabled={siteNameSaving}>
              {siteNameSaving ? 'Guardando...' : 'Guardar Nombre'}
            </button>
            <button
              type="button"
              className="btn btn-outline"
              disabled={siteNameSaving}
              onClick={resetSiteName}
              title="Restablecer a 'Yarumo Coffee'"
            >
              Restablecer por defecto
            </button>
          </div>
        </form>
      </SettingsCard>

      <SettingsCard
        title="Ícono del Sitio (Favicon y PWA)"
        description="Imagen cuadrada de al menos 512x512 px (PNG, JPG, WebP, máx 5 MB). Se redimensionará automáticamente a 512, 192, 180 y 32 px."
        error={iconError}
        success={iconSuccess}
        testId="settings-card-site-icon"
      >
        <form onSubmit={saveSiteIcon} className="settings-card-form">
          <div className="settings-card-fields">
            <div className="settings-icon-preview-row">
              <div className="settings-icon-preview-box">
                <Image
                  src={iconPreviewUrl || siteIcons['192'] || siteIcons['512']}
                  alt="Vista previa de ícono"
                  fill
                  sizes="64px"
                  unoptimized={Boolean(iconPreviewUrl)}
                  style={{ objectFit: 'contain' }}
                />
              </div>
              <div className="settings-icon-preview-meta">
                <div>{iconPreviewUrl ? '⭐ Vista previa lista para guardar' : 'Ícono actual en producción'}</div>
                <small>Utilizado para favicon, app móvil instalable y encabezados.</small>
              </div>
            </div>

            <FileUploadField
              id="settings-icon-file"
              label="Subir imagen cuadrada"
              fileName={iconFile?.name || null}
              disabled={iconSaving}
              onChange={handleIconFileChange}
            />
          </div>
          <div className="settings-card-actions">
            <button type="submit" className="btn btn-primary" disabled={iconSaving || !iconFile}>
              {iconSaving ? 'Procesando y Subiendo...' : 'Guardar Ícono'}
            </button>
            <button
              type="button"
              className="btn btn-outline"
              disabled={iconSaving}
              onClick={resetSiteIcon}
              title="Restablecer íconos originales del sitio"
            >
              Restablecer por defecto
            </button>
          </div>
        </form>
      </SettingsCard>

      <SettingsCard
        title="Foto de Portada del Menú (Hero)"
        error={heroError}
        success={heroSuccess}
        testId="settings-card-hero"
      >
        <form onSubmit={saveHeroImage} className="settings-card-form">
          <div className="settings-card-fields">
            {heroImageUrl && isSafeNextImageUrl(heroImageUrl) && (
              <div className="settings-hero-preview">
                <Image
                  src={heroImageUrl}
                  alt="Vista previa de portada"
                  fill
                  sizes="(max-width: 768px) 100vw, 400px"
                  style={{ objectFit: 'cover' }}
                />
              </div>
            )}

            <FileUploadField
              id="settings-hero-file"
              label="Subir archivo"
              fileName={heroImageFile?.name || null}
              disabled={heroSaving}
              onChange={(e) => {
                setHeroError('')
                const file = e.target.files?.[0] || null
                if (file) {
                  const validation = validateImageUploadFile(file)
                  if (!validation.ok) {
                    setHeroError(validation.error)
                    setHeroImageFile(null)
                    e.target.value = ''
                    return
                  }
                }
                setHeroImageFile(file)
              }}
            />

            <div>
              <label htmlFor="settings-hero-url" className="settings-field-label">
                O URL directa
              </label>
              <input
                id="settings-hero-url"
                type="text"
                className="input"
                value={heroImageInput}
                onChange={(e) => setHeroImageInput(e.target.value)}
                placeholder="/yarumo-cover-cafe.webp o https://*.supabase.co/..."
              />
            </div>
          </div>
          <div className="settings-card-actions">
            <button type="submit" className="btn btn-primary" disabled={heroSaving}>
              {heroSaving ? 'Guardando...' : 'Actualizar Portada'}
            </button>
            <button
              type="button"
              className="btn btn-outline"
              disabled={heroSaving}
              onClick={resetHeroImage}
              title="Restablecer imagen de portada original"
            >
              Restablecer por defecto
            </button>
          </div>
        </form>
      </SettingsCard>
    </>
  )
}
