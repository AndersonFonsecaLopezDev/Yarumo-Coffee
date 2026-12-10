'use server'

import { revalidatePath } from 'next/cache'
import { createClient as createServerClient } from '@/lib/supabase/server'

/**
 * Invalida selectivamente las rutas del menú público tras mutaciones en el panel de staff.
 * Solo puede ser ejecutada por usuarios autenticados con rol de staff.
 */
export async function revalidatePublicContent(
  tags: string[] = ['menu', 'categories', 'promotions', 'settings'],
) {
  try {
    const supabase = await createServerClient()
    const {
      data: { user },
      error: authErr,
    } = await supabase.auth.getUser()
    if (authErr || !user) {
      return { error: 'No autorizado' }
    }

    // Comprobar rol de staff (fail-closed si el RPC falla)
    const { data: isStaff, error: roleErr } = await supabase.rpc('is_staff')
    if (roleErr || !isStaff) {
      return { error: 'Permisos insuficientes' }
    }

    const tagSet = new Set(tags)
    if (tagSet.has('settings')) {
      revalidatePath('/', 'layout')
      revalidatePath('/privacidad')
      revalidatePath('/terminos')
      revalidatePath('/manifest.webmanifest')
    }
    if (tagSet.has('menu') || tagSet.has('categories') || tagSet.has('promotions')) {
      revalidatePath('/')
      revalidatePath('/producto/[id]', 'page')
      revalidatePath('/sitemap.xml')
    }
    if (tagSet.has('recommendations')) {
      revalidatePath('/recomendaciones')
    }
    return { success: true }
  } catch (err) {
    console.error('Error en revalidatePublicContent:', err)
    return { error: 'No se pudo revalidar el contenido público.' }
  }
}
