export const ALLOWED_IMAGE_MIME_TYPES: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
}

export const MAX_IMAGE_UPLOAD_BYTES = 5 * 1024 * 1024
export const MAX_MODEL_GLB_UPLOAD_BYTES = 3 * 1024 * 1024
export const MAX_MODEL_USDZ_UPLOAD_BYTES = 5 * 1024 * 1024

export function isSafeHttpUrl(raw?: string | null, allowRelative = false): boolean {
  const value = (raw || '').trim()
  if (!value) return true
  if (allowRelative && value.startsWith('/') && !value.startsWith('//') && !value.includes('\\')) {
    return true
  }
  try {
    const parsed = new URL(value)
    return parsed.protocol === 'https:' || parsed.protocol === 'http:'
  } catch {
    return false
  }
}

export function isSafeNextImageUrl(raw?: string | null): boolean {
  const value = (raw || '').trim()
  if (!value) return true
  if (value.startsWith('/') && !value.startsWith('//') && !value.includes('\\')) {
    return true
  }
  try {
    const parsed = new URL(value)
    return (
      parsed.protocol === 'https:' &&
      parsed.hostname.endsWith('.supabase.co') &&
      parsed.pathname.startsWith('/storage/v1/object/')
    )
  } catch {
    return false
  }
}

export function safeExternalUrl(raw?: string | null, fallback = '#'): string {
  const value = (raw || '').trim()
  if (!value) return fallback
  try {
    const parsed = new URL(value)
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString()
    }
  } catch {}
  return fallback
}

export function validateImageUploadFile(file: File): { ok: true; ext: string } | { ok: false; error: string } {
  const ext = ALLOWED_IMAGE_MIME_TYPES[file.type]
  if (!ext || file.size > MAX_IMAGE_UPLOAD_BYTES) {
    return {
      ok: false,
      error: 'Las imágenes deben ser JPG, PNG o WebP y pesar máximo 5 MB.',
    }
  }
  return { ok: true, ext }
}

export function isSafeModelUrl(raw?: string | null): boolean {
  const value = (raw || '').trim()
  if (!value) return true
  if (value.startsWith('/') && !value.startsWith('//') && !value.includes('\\')) {
    return true
  }
  try {
    const parsed = new URL(value)
    return parsed.protocol === 'https:'
  } catch {
    return false
  }
}

export function validateModelUploadFile(
  file: File,
  kind: 'glb' | 'usdz',
): { ok: true; ext: 'glb' | 'usdz'; contentType: string } | { ok: false; error: string } {
  const nameLower = file.name.toLowerCase()
  if (kind === 'glb') {
    if (!nameLower.endsWith('.glb')) {
      return { ok: false, error: 'El modelo 3D principal debe ser un archivo .glb.' }
    }
    if (file.size > MAX_MODEL_GLB_UPLOAD_BYTES) {
      return { ok: false, error: 'El archivo .glb no puede superar 3 MB (ideal < 1.5 MB).' }
    }
    return { ok: true, ext: 'glb', contentType: 'model/gltf-binary' }
  }

  if (!nameLower.endsWith('.usdz')) {
    return { ok: false, error: 'El modelo para iPhone debe ser un archivo .usdz.' }
  }
  if (file.size > MAX_MODEL_USDZ_UPLOAD_BYTES) {
    return { ok: false, error: 'El archivo .usdz no puede superar 5 MB.' }
  }
  return { ok: true, ext: 'usdz', contentType: 'model/vnd.usdz+zip' }
}

const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/

export function isValidHexColor(raw?: string | null): boolean {
  return typeof raw === 'string' && HEX_COLOR_RE.test(raw.trim())
}
