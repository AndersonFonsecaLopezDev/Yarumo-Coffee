'use client'

import { useEffect, useRef, useState } from 'react'
import Image from 'next/image'
import type { CafeTable } from '../types'
import { SITE_URL as PUBLIC_MENU_URL } from '@/lib/site-url'

type QrTabProps = {
  tables: CafeTable[]
}

export default function QrTab({ tables }: QrTabProps) {
  const [qrCodes, setQrCodes] = useState<Record<string, string>>({})
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const downloadTimersRef = useRef<ReturnType<typeof setTimeout>[]>([])

  useEffect(() => {
    return () => {
      downloadTimersRef.current.forEach(clearTimeout)
      downloadTimersRef.current = []
    }
  }, [])

  async function generateQrs() {
    setLoading(true)
    setError('')
    try {
      const QRCode = (await import('qrcode')).default
      const canonicalMenuUrl = PUBLIC_MENU_URL.replace(/\/$/, '')

      const generated = await Promise.all(
        tables.map(async (table) => {
          const tableUrl = `${canonicalMenuUrl}/?mesa=${encodeURIComponent(table.public_token)}`
          const dataUrl = await QRCode.toDataURL(tableUrl, {
            width: 320,
            margin: 3,
            errorCorrectionLevel: 'M',
            color: { dark: '#18362f', light: '#fffaf2' },
          })
          return [table.id, dataUrl] as const
        }),
      )
      setQrCodes(Object.fromEntries(generated))
    } catch {
      setError('No se pudieron generar los códigos QR. Intenta nuevamente.')
    } finally {
      setLoading(false)
    }
  }

  function downloadQr(table: CafeTable) {
    const dataUrl = qrCodes[table.id]
    if (!dataUrl) return
    const safeLabel = table.label.replace(/[^a-zA-Z0-9_-]/g, '-')
    const link = document.createElement('a')
    link.href = dataUrl
    link.download = `yarumo-coffee-mesa-${safeLabel}.png`
    link.click()
  }

  const downloadableActiveTables = tables.filter((t) => t.active && Boolean(qrCodes[t.id]))

  function downloadAllQrs() {
    downloadTimersRef.current.forEach(clearTimeout)
    downloadTimersRef.current = []
    downloadableActiveTables.forEach((t, index) => {
      const timer = setTimeout(() => downloadQr(t), index * 180)
      downloadTimersRef.current.push(timer)
    })
  }

  return (
    <div className="tab-pane qr-tab-pane">
      <div className="section-header">
        <div>
          <h2>Mesas y Códigos QR</h2>
          <p>Genera y descarga los códigos QR para cada mesa del café.</p>
        </div>
        <div style={{ display: 'flex', gap: 10 }}>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => void generateQrs()}
            disabled={loading || tables.length === 0}
          >
            {loading ? 'Generando...' : 'Generar Códigos QR'}
          </button>
          {downloadableActiveTables.length > 0 && (
            <button type="button" className="btn btn-secondary" onClick={downloadAllQrs}>
              Descargar Todos ↓
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="alert alert-error" role="alert" style={{ marginTop: 14 }}>
          {error}
        </div>
      )}

      <div
        className="qr-grid"
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))',
          gap: 20,
          marginTop: 24,
        }}
      >
        {tables.map((table) => {
          const qrDataUrl = qrCodes[table.id]
          return (
            <div
              key={table.id}
              className="card qr-card"
              style={{
                textAlign: 'center',
                padding: 20,
                background: 'var(--surface-card)',
                borderRadius: 16,
                border: '1px solid var(--border)',
              }}
            >
              <h3 style={{ margin: '0 0 12px' }}>
                Mesa {table.label} {!table.active ? '(Inactiva)' : ''}
              </h3>
              {qrDataUrl ? (
                <div style={{ margin: '0 auto 16px', width: 180, height: 180, position: 'relative' }}>
                  <Image
                    src={qrDataUrl}
                    alt={`Código QR de la mesa ${table.label}`}
                    width={180}
                    height={180}
                    unoptimized
                    style={{ borderRadius: 8 }}
                  />
                </div>
              ) : (
                <div
                  style={{
                    width: 180,
                    height: 180,
                    margin: '0 auto 16px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    background: 'var(--skeleton-base)',
                    borderRadius: 8,
                    color: 'var(--text-muted)',
                    fontSize: '0.85rem',
                  }}
                >
                  Haz clic en Generar Códigos QR
                </div>
              )}
              <div style={{ display: 'flex', justifyContent: 'center', gap: 8 }}>
                {qrDataUrl && (
                  <button
                    type="button"
                    className="btn btn-sm btn-outline"
                    onClick={() => downloadQr(table)}
                  >
                    Descargar PNG ↓
                  </button>
                )}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
