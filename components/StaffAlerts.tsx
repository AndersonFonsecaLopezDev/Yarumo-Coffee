'use client'

import { useEffect, useRef, useState } from 'react'

export type StaffAlert = {
  id: string
  sourceId: string // id of order_requests or service_requests for resolution matching
  type: 'order' | 'waiter' | 'bill'
  tableLabel: string
  title: string
  subtitle: string
  createdAt: number
}

type StaffAlertsProps = {
  alerts: StaffAlert[]
  onDismiss: (id: string) => void
  onAlertClick: (alert: StaffAlert) => void
}

const TOAST_DURATION_MS = 14000
const MAX_VISIBLE_ALERTS = 4

export default function StaffAlerts({ alerts, onDismiss, onAlertClick }: StaffAlertsProps) {
  const [pausedId, setPausedId] = useState<string | null>(null)
  const [isTabVisible, setIsTabVisible] = useState(true)
  const timersRef = useRef<Record<string, { handle: number; startedAt: number; remaining: number }>>({})
  const remainingRef = useRef<Record<string, number>>({})
  const onDismissRef = useRef(onDismiss)

  useEffect(() => {
    onDismissRef.current = onDismiss
  }, [onDismiss])

  // Detect tab visibility to pause auto-dismiss while staff is away
  useEffect(() => {
    function handleVisibilityChange() {
      setIsTabVisible(document.visibilityState === 'visible')
    }
    document.addEventListener('visibilitychange', handleVisibilityChange)
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange)
    }
  }, [])

  // Cleanup all timers on unmount
  useEffect(() => {
    const timers = timersRef.current
    return () => {
      Object.values(timers).forEach((entry) => window.clearTimeout(entry.handle))
      Object.keys(timers).forEach((id) => delete timers[id])
    }
  }, [])

  const visibleAlerts = alerts.slice(0, MAX_VISIBLE_ALERTS)
  const visibleIdsKey = visibleAlerts.map((a) => a.id).join('|')

  // Auto-dismiss timer management only for currently visible alerts
  useEffect(() => {
    const visibleIds = new Set(visibleAlerts.map((a) => a.id))
    const allIds = new Set(alerts.map((a) => a.id))

    // Purge remaining state for alerts that no longer exist
    Object.keys(remainingRef.current).forEach((id) => {
      if (!allIds.has(id)) {
        delete remainingRef.current[id]
      }
    })

    // Pause or clean up timers that shouldn't be running
    Object.keys(timersRef.current).forEach((id) => {
      const shouldRun = isTabVisible && visibleIds.has(id) && pausedId !== id
      if (!shouldRun) {
        const entry = timersRef.current[id]
        window.clearTimeout(entry.handle)
        const elapsed = Date.now() - entry.startedAt
        if (allIds.has(id)) {
          remainingRef.current[id] = Math.max(1000, entry.remaining - elapsed)
        }
        delete timersRef.current[id]
      }
    })

    // Schedule timers for visible, active alerts
    if (isTabVisible) {
      visibleAlerts.forEach((alert) => {
        if (pausedId === alert.id || timersRef.current[alert.id]) return
        const remaining =
          remainingRef.current[alert.id] ??
          Math.max(1000, TOAST_DURATION_MS - (Date.now() - alert.createdAt))
        const startedAt = Date.now()
        const handle = window.setTimeout(() => {
          delete timersRef.current[alert.id]
          delete remainingRef.current[alert.id]
          onDismissRef.current(alert.id)
        }, remaining)
        timersRef.current[alert.id] = { handle, startedAt, remaining }
      })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visibleIdsKey, alerts.length, isTabVisible, pausedId])

  if (!alerts.length) return null

  const overflowCount = alerts.length - MAX_VISIBLE_ALERTS

  return (
    <div className="staff-alerts-container" aria-live="assertive" role="region" aria-label="Alertas en tiempo real">
      {visibleAlerts.map((alert) => (
        <div
          key={alert.id}
          className={`staff-toast-item toast-type-${alert.type}`}
          onClick={() => onAlertClick(alert)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault()
              onAlertClick(alert)
            }
          }}
          onMouseEnter={() => setPausedId(alert.id)}
          onMouseLeave={() => setPausedId((prev) => (prev === alert.id ? null : prev))}
          onFocus={() => setPausedId(alert.id)}
          onBlur={() => setPausedId((prev) => (prev === alert.id ? null : prev))}
          role="button"
          tabIndex={0}
        >
          <div className="toast-icon" aria-hidden="true">
            {alert.type === 'order' ? '🛍️' : alert.type === 'waiter' ? '🛎️' : '🧾'}
          </div>
          <div className="toast-content">
            <strong className="toast-title">{alert.title}</strong>
            <span className="toast-subtitle">{alert.subtitle}</span>
          </div>
          <button
            type="button"
            className="toast-close-btn"
            onClick={(e) => {
              e.stopPropagation()
              onDismiss(alert.id)
            }}
            aria-label="Descartar alerta"
          >
            ×
          </button>
        </div>
      ))}

      {overflowCount > 0 && (
        <div className="staff-toast-overflow">
          +{overflowCount} alerta{overflowCount > 1 ? 's' : ''} más en cola
        </div>
      )}
    </div>
  )
}
