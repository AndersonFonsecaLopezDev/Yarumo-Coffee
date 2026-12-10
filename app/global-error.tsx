'use client'

import { useEffect } from 'react'
import * as Sentry from '@sentry/nextjs'

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  useEffect(() => {
    Sentry.captureException(error)
  }, [error])

  return (
    <html lang="es">
      <body style={{ background: '#0e1916', color: '#f3f1ec', fontFamily: 'system-ui, sans-serif', padding: '48px 24px', textAlign: 'center' }}>
        <main id="main-content" style={{ maxWidth: 480, margin: '0 auto' }}>
          <h1 style={{ fontSize: '1.5rem', marginBottom: 12 }}>Ocurrió un error inesperado</h1>
          <p style={{ opacity: 0.8, marginBottom: 24 }}>
            Nuestro equipo técnico ha sido notificado. Puedes intentar recargar la página.
          </p>
          {error.digest && (
            <p style={{ fontSize: '0.8rem', opacity: 0.6, marginBottom: 20 }}>
              Código de referencia: {error.digest}
            </p>
          )}
          <button
            type="button"
            onClick={() => reset()}
            style={{
              background: '#d96b27',
              color: '#fff',
              border: 'none',
              borderRadius: 999,
              padding: '12px 24px',
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            Reintentar
          </button>
        </main>
      </body>
    </html>
  )
}
