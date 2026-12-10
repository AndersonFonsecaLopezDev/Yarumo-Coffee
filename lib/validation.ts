export const ALLOWED_IMAGE_MIME_TYPES: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
}

export const MAX_IMAGE_UPLOAD_BYTES = 5 * 1024 * 1024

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

const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/

export function isValidHexColor(raw?: string | null): boolean {
  return typeof raw === 'string' && HEX_COLOR_RE.test(raw.trim())
}
